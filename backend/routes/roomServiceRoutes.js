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
const last4 = (s) => digits(s).slice(-4);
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
        const phone4 = last4(req.body.phoneLast4);
        if (!roomNumber) return res.status(400).json({ message: 'Please choose your room number.' });
        if (phone4.length !== 4) return res.status(400).json({ message: 'Please type the last 4 digits of the mobile number you gave at check-in.' });

        const unit = await RoomUnit.findOne({ roomNumber }).lean();
        const booking = unit && await Booking.findOne({ roomUnit: unit._id, status: 'Checked-In' }).sort({ actualCheckInTime: -1 });

        // The room number + last 4 phone digits must match a guest who is checked in right now.
        let phoneOk = false;
        if (booking) {
            phoneOk = last4(booking.guestDetails?.phone) === phone4;
            if (!phoneOk && booking.groupId) {
                const leader = await Booking.findOne({ groupId: booking.groupId, groupLeader: true }).select('guestDetails.phone').lean();
                phoneOk = !!leader && last4(leader.guestDetails?.phone) === phone4;
            }
        }
        if (!booking || !phoneOk) {
            // Guessing the 4 digits is cut off quickly for each room.
            if (tooMany(`room:${roomNumber}`, 5, 30 * 60 * 1000)) {
                return res.status(429).json({ message: 'Too many tries for this room. Please call reception to order.' });
            }
            return res.status(400).json({ message: 'We could not match this room with that mobile number. Check the room number and the last 4 digits of the number you gave at check-in, or call reception.' });
        }

        const open = await RoomServiceOrder.countDocuments({ booking: booking._id, status: 'New' });
        if (open >= 3) return res.status(400).json({ message: 'You already have orders waiting for the kitchen. Please wait for them to be confirmed, or call reception.' });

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
            booking: booking._id,
            roomUnit: unit._id,
            roomNumber,
            guestName: `${booking.guestDetails?.firstName || ''} ${booking.guestDetails?.lastName || ''}`.trim(),
            items,
            amount,
            notes: String(req.body.notes || '').trim().slice(0, 200),
            via: req.body.via === 'Room QR' ? 'Room QR' : 'Website',
            trackToken: crypto.randomBytes(18).toString('hex')
        });
        notify(req);
        res.status(201).json({ ...guestView(order), token: order.trackToken, guestFirstName: booking.guestDetails?.firstName || '' });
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

// GET: orders for the inbox. ?view=open (default: New) | today (all of today) | recent (last 3 days)
router.get('/admin/orders', protect, admin, async (req, res) => {
    try {
        const view = req.query.view || 'open';
        const q = {};
        if (view === 'open') q.status = 'New';
        else {
            const since = new Date();
            since.setHours(0, 0, 0, 0);
            if (view === 'recent') since.setDate(since.getDate() - 2);
            q.createdAt = { $gte: since };
        }
        const orders = await RoomServiceOrder.find(q).select('-trackToken').sort({ createdAt: -1 }).limit(200).lean();
        const newCount = view === 'open' ? orders.length : await RoomServiceOrder.countDocuments({ status: 'New' });
        res.json({ orders, newCount });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// POST: accept → goes on the room bill as a Food Bill with a KOT number
router.post('/admin/orders/:id/accept', protect, admin, async (req, res) => {
    const staffName = req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'FrontDesk' : 'FrontDesk';
    let claimed = null;
    try {
        // Claim it first so two staff pressing Accept at once can't bill it twice.
        claimed = await RoomServiceOrder.findOneAndUpdate(
            { _id: req.params.id, status: 'New' },
            { $set: { status: 'Accepted', handledBy: staffName, handledAt: new Date() } },
            { new: true }
        );
        if (!claimed) return res.status(409).json({ message: 'This order was already handled.' });

        const booking = await Booking.findById(claimed.booking);
        if (!booking || booking.status === 'Checked-Out' || booking.status === 'Cancelled') {
            const e = new Error('This guest has already checked out. Reject the order, or add it from Food Bill.');
            e.status = 400;
            throw e;
        }
        const paidNowMode = req.body.paidNow && PAY_MODES.includes(req.body.paidNow.mode) ? req.body.paidNow.mode : '';
        const extra = claimed.notes ? `${claimed.notes} · ` : '';
        const { kotNo, amount } = await addFoodOrderToBooking(booking, {
            items: claimed.items.map(i => ({ name: i.name, qty: i.qty, rate: i.rate })),
            notes: `${extra}Ordered by guest (${claimed.via})`,
            paidNowMode,
            staffName,
            io: req.app.get('socketio')
        });
        claimed.kotNo = kotNo;
        claimed.amount = amount;
        await claimed.save();
        notify(req);
        const updated = await Booking.findById(booking._id).populate('roomCategory').populate('roomUnit');
        res.json({ order: { ...claimed.toObject(), trackToken: undefined }, booking: updated, kotNo, amount });
    } catch (err) {
        if (claimed) {
            await RoomServiceOrder.updateOne({ _id: claimed._id }, { $set: { status: 'New', handledBy: '', kotNo: '' }, $unset: { handledAt: 1 } }).catch(() => {});
        }
        console.error('Room service accept error:', err);
        res.status(err.status || 500).json({ message: err.message });
    }
});

// POST: reject (out of stock, kitchen closed, guest called to cancel...)
router.post('/admin/orders/:id/reject', protect, admin, async (req, res) => {
    try {
        const staffName = req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'FrontDesk' : 'FrontDesk';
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
