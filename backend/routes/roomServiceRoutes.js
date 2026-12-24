const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const router = express.Router();
const { protect, admin } = require('../middleware/auth');
const Booking = require('../models/Booking');
const RoomUnit = require('../models/RoomUnit');
const MenuItem = require('../models/MenuItem');
const Special = require('../models/Special');
const RoomServiceOrder = require('../models/RoomServiceOrder');
const { addFoodOrderToBooking, PAY_MODES } = require('../utils/foodOrder');

// Room service: a guest staying at the hotel orders food from the website menu
// (or by scanning the QR code in their room). The order lands in the front desk
// "Room service" inbox; accepting it puts it on the room bill with a KOT number.

const digits = (s) => String(s || '').replace(/\D/g, '');
const last10 = (s) => digits(s).slice(-10);
const nameOf = (b) => `${b.guestDetails?.firstName || ''} ${b.guestDetails?.lastName || ''}`.trim();

// Who is checked in to this room right now, and is it their mobile (or their group leader's)?
// check: 'match' | 'mismatch' | 'none' (nobody entered as checked in yet)
const matchGuest = async (roomUnit, phone) => {
    const booking = roomUnit && await Booking.findOne({ roomUnit, status: 'Checked-In' }).sort({ actualCheckInTime: -1 });
    if (!booking) return { booking: null, check: 'none' };
    const same = (p) => phone.length === 10 && last10(p) === phone;
    let ok = same(booking.guestDetails?.phone);
    if (!ok && booking.groupId) {
        const leader = await Booking.findOne({ groupId: booking.groupId, groupLeader: true }).select('guestDetails.phone').lean();
        ok = !!leader && same(leader.guestDetails?.phone);
    }
    return { booking, check: ok ? 'match' : 'mismatch' };
};

// The booking an order belongs to: the one it was matched to, or whoever is in the room now.
const guestFor = async (o) => {
    if (o.booking) return { booking: await Booking.findById(o.booking), check: 'match' };
    return matchGuest(o.roomUnit, o.phone || '');
};
const notify = (req) => { const io = req.app.get('socketio'); if (io) io.emit('room_service_updated', {}); };

// Small in-memory limiter: at most `max` hits per key in `windowMs`.
const hits = new Map();
const tooMany = (key, max, windowMs) => {
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.resetAt < now) { hits.set(key, { n: 1, resetAt: now + windowMs }); return false; }
    h.n += 1;
    return h.n > max;
};
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.resetAt < now) hits.delete(k); }, 10 * 60 * 1000).unref();
const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || 'unknown';

const guestView = (o) => ({
    id: o._id,
    status: o.status,
    kotNo: o.kotNo,
    rejectReason: o.rejectReason,
    roomNumber: o.roomNumber,
    items: (o.items || []).map(i => ({ name: i.name, qty: i.qty, rate: i.rate })),
    amount: o.amount,
    notes: o.notes,
    createdAt: o.createdAt,
    handledAt: o.handledAt
});

// GET: room numbers for the website order form
router.get('/rooms', async (req, res) => {
    try {
        const units = await RoomUnit.find().select('roomNumber').lean();
        // Guests never see test units (room numbers starting with TEST).
        const rooms = units.map(u => u.roomNumber).filter(n => n && !/^test/i.test(String(n)))
            .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
        res.json({ rooms });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// POST: a guest places a room service order from the website
router.post('/orders', async (req, res) => {
    try {
        if (tooMany(`ip:${clientIp(req)}`, 12, 15 * 60 * 1000)) {
            return res.status(429).json({ message: 'Too many orders from this device. Please call reception to order.' });
        }
        const roomNumber = String(req.body.roomNumber || '').trim().slice(0, 12);
        const guestName = String(req.body.guestName || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        const phone = last10(req.body.phone);
        if (!roomNumber) return res.status(400).json({ message: 'Please choose your room number.' });
        if (guestName.length < 2) return res.status(400).json({ message: 'Please type the guest name.' });
        if (!/^[6-9]\d{9}$/.test(phone)) return res.status(400).json({ message: 'Please type your full 10-digit mobile number.' });

        const unit = await RoomUnit.findOne({ roomNumber }).lean();
        if (!unit) return res.status(400).json({ message: 'We could not find this room number. Please check it, or call reception.' });

        // The order goes through even if the check-in is not entered yet or the mobile is different.
        // The front desk sees which it is and confirms with the guest before accepting.
        const { booking, check } = await matchGuest(unit._id, phone);

        const waiting = await RoomServiceOrder.find({ roomUnit: unit._id, status: 'New' }).select('phone').lean();
        if (waiting.filter(o => o.phone === phone).length >= 3 || waiting.length >= 6) {
            return res.status(400).json({ message: 'This room already has orders waiting for the kitchen. Please wait for them to be confirmed, or call reception.' });
        }

        // Prices always come from the menu, never from the browser.
        const raw = (Array.isArray(req.body.items) ? req.body.items : []).slice(0, 40);
        const wanted = raw.map(i => ({ ref: String(i.ref || ''), qty: Math.min(20, Math.max(0, Math.round(Number(i.qty) || 0))) })).filter(i => i.ref && i.qty > 0);
        if (!wanted.length) return res.status(400).json({ message: 'Your order is empty.' });

        const menuIds = wanted.map(w => w.ref).filter(r => mongoose.isValidObjectId(r));
        const specialIds = wanted.filter(w => w.ref.startsWith('special:')).map(w => w.ref.split(':')[1]).filter(id => mongoose.isValidObjectId(id));
        const [menuItems, specials] = await Promise.all([
            MenuItem.find({ _id: { $in: menuIds }, hidden: { $ne: true } }).lean(),
            specialIds.length ? Special.find({ _id: { $in: specialIds } }).lean() : []
        ]);
        const items = [];
        for (const w of wanted) {
            let found = null;
            if (w.ref.startsWith('special:')) {
                const [, sid, iid] = w.ref.split(':');
                const sp = specials.find(s => String(s._id) === sid);
                const it = sp && (sp.items || []).find(x => String(x._id) === iid);
                if (it) found = { name: it.name, rate: Number(it.price), isVeg: it.isVeg !== false };
            } else {
                const m = menuItems.find(x => String(x._id) === w.ref);
                if (m) found = { name: m.name, rate: Number(m.cost), isVeg: m.isVeg !== false };
            }
            if (!found || !(found.rate > 0)) {
                return res.status(400).json({ message: 'Some dishes in your order are no longer on the menu. Please refresh the page and try again.' });
            }
            const same = items.find(i => i.ref === w.ref);
            if (same) same.qty = Math.min(20, same.qty + w.qty);
            else items.push({ ref: w.ref, name: found.name.slice(0, 80), qty: w.qty, rate: Math.round(found.rate * 100) / 100, isVeg: found.isVeg });
        }
        const amount = Math.round(items.reduce((s, i) => s + i.qty * i.rate, 0) * 100) / 100;

        const order = await RoomServiceOrder.create({
            booking: check === 'match' ? booking._id : null,
            roomUnit: unit._id,
            roomNumber,
            guestName,
            phone,
            items,
            amount,
            notes: String(req.body.notes || '').trim().slice(0, 200),
            via: req.body.via === 'Room QR' ? 'Room QR' : 'Website',
            trackToken: crypto.randomBytes(18).toString('hex')
        });
        notify(req);
        res.status(201).json({ ...guestView(order), token: order.trackToken });
    } catch (err) {
        console.error('Room service order error:', err);
        res.status(500).json({ message: 'Could not place the order. Please call reception.' });
    }
});

// GET: the guest checks their order status (token from when they placed it)
router.get('/orders/:id', async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Order not found' });
        const o = await RoomServiceOrder.findById(req.params.id).lean();
        const token = String(req.query.token || '');
        if (!o || token.length !== o.trackToken.length || !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(o.trackToken))) {
            return res.status(404).json({ message: 'Order not found' });
        }
        res.json(guestView(o));
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// ---------- Front desk ----------

// GET: orders for the inbox. ?view=open (default: New, and accepted ones not on a bill yet) | today (all of today) | recent (last 3 days)
router.get('/admin/orders', protect, admin, async (req, res) => {
    try {
        const view = req.query.view || 'open';
        const q = {};
        if (view === 'open') q.$or = [{ status: 'New' }, { status: 'Accepted', billed: false }];
        else {
            const since = new Date();
            since.setHours(0, 0, 0, 0);
            if (view === 'recent') since.setDate(since.getDate() - 2);
            q.createdAt = { $gte: since };
        }
        const orders = await RoomServiceOrder.find(q).select('-trackToken').sort({ createdAt: -1 }).limit(200).lean();
        for (const o of orders) {
            if (o.status !== 'New' && o.billed !== false) continue;
            const { booking, check } = await guestFor(o);
            o.check = check;
            if (check === 'mismatch') o.inRoom = nameOf(booking) || 'Guest';
        }
        const [newCount, unbilledCount] = await Promise.all([
            RoomServiceOrder.countDocuments({ status: 'New' }),
            RoomServiceOrder.countDocuments({ status: 'Accepted', billed: false })
        ]);
        res.json({ orders, newCount, unbilledCount });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

const staffOf = (req) => (req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'FrontDesk' : 'FrontDesk');
const fail = (status, message, code) => Object.assign(new Error(message), { status, code });

// Puts an order on the guest's room bill as a Food Bill line with a KOT number.
// Staff must confirm (req.body.confirm) when the mobile is not the checked-in guest's.
const billOrder = async (req, o, { booking, check }, staffName) => {
    if (!booking || booking.status === 'Checked-Out' || booking.status === 'Cancelled') {
        throw fail(400, 'This guest has already checked out. Reject the order, or add it from Food Bill.');
    }
    if (check === 'mismatch' && !req.body.confirm) {
        throw fail(409, `The mobile number is not the one saved for ${nameOf(booking) || 'the guest'} in Room ${o.roomNumber}. Please confirm with the guest first.`, 'CONFIRM');
    }
    const paidNowMode = req.body.paidNow && PAY_MODES.includes(req.body.paidNow.mode) ? req.body.paidNow.mode : '';
    const extra = o.notes ? `${o.notes} · ` : '';
    const { kotNo, amount } = await addFoodOrderToBooking(booking, {
        items: o.items.map(i => ({ name: i.name, qty: i.qty, rate: i.rate })),
        notes: `${extra}Ordered by ${o.guestName || 'guest'} (${o.via})`,
        paidNowMode,
        staffName,
        io: req.app.get('socketio')
    });
    o.booking = booking._id;
    o.billed = true;
    o.kotNo = kotNo;
    o.amount = amount;
    await o.save();
    const updated = await Booking.findById(booking._id).populate('roomCategory').populate('roomUnit');
    return { booking: updated, kotNo, amount };
};
const orderOut = (o) => ({ ...o.toObject(), trackToken: undefined });

// POST: accept → goes on the room bill. If nobody is entered as checked in to the room yet,
// the kitchen can still start: the order stays in the inbox until it is added to a bill.
router.post('/admin/orders/:id/accept', protect, admin, async (req, res) => {
    const staffName = staffOf(req);
    let claimed = null;
    try {
        // Claim it first so two staff pressing Accept at once can't bill it twice.
        claimed = await RoomServiceOrder.findOneAndUpdate(
            { _id: req.params.id, status: 'New' },
            { $set: { status: 'Accepted', handledBy: staffName, handledAt: new Date() } },
            { new: true }
        );
        if (!claimed) return res.status(409).json({ message: 'This order was already handled.' });

        const guest = await guestFor(claimed);
        if (guest.check === 'none') {
            claimed.billed = false;
            await claimed.save();
            notify(req);
            return res.json({ order: orderOut(claimed), booking: null, kotNo: '', amount: claimed.amount });
        }
        const done = await billOrder(req, claimed, guest, staffName);
        notify(req);
        res.json({ order: orderOut(claimed), ...done });
    } catch (err) {
        if (claimed) {
            await RoomServiceOrder.updateOne({ _id: claimed._id }, { $set: { status: 'New', handledBy: '', kotNo: '' }, $unset: { handledAt: 1 } }).catch(() => {});
        }
        if (!err.status) console.error('Room service accept error:', err);
        res.status(err.status || 500).json({ message: err.message, code: err.code });
    }
});

// POST: add an already accepted order to the room bill, once the check-in is entered
router.post('/admin/orders/:id/bill', protect, admin, async (req, res) => {
    let claimed = null;
    try {
        claimed = await RoomServiceOrder.findOneAndUpdate(
            { _id: req.params.id, status: 'Accepted', billed: false },
            { $set: { billed: true } },
            { new: true }
        );
        if (!claimed) return res.status(409).json({ message: 'This order is already on a bill.' });
        const guest = await guestFor(claimed);
        if (guest.check === 'none') throw fail(400, `Nobody is checked in to Room ${claimed.roomNumber} yet. Enter the check-in first, then add this order to the bill.`);
        const done = await billOrder(req, claimed, guest, staffOf(req));
        notify(req);
        res.json({ order: orderOut(claimed), ...done });
    } catch (err) {
        if (claimed) await RoomServiceOrder.updateOne({ _id: claimed._id }, { $set: { billed: false, kotNo: '' } }).catch(() => {});
        if (!err.status) console.error('Room service bill error:', err);
        res.status(err.status || 500).json({ message: err.message, code: err.code });
    }
});

// POST: reject (out of stock, kitchen closed, guest called to cancel...)
router.post('/admin/orders/:id/reject', protect, admin, async (req, res) => {
    try {
        const staffName = staffOf(req);
        const o = await RoomServiceOrder.findOneAndUpdate(
            { _id: req.params.id, status: 'New' },
            { $set: { status: 'Rejected', rejectReason: String(req.body.reason || '').trim().slice(0, 160), handledBy: staffName, handledAt: new Date() } },
            { new: true }
        ).select('-trackToken');
        if (!o) return res.status(409).json({ message: 'This order was already handled.' });
        notify(req);
        res.json({ order: o });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;
