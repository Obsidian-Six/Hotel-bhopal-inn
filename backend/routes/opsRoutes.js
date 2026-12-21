// Write access for the Daily Ops app (ops.hotelbhopalinn.com).
// Every call must carry the secret X-Integration-Key header (DAILY_OPS_KEY in .env).
// Daily Ops itself decides who may use these (owner for bookings, staff for food bills)
// and sends that person's name, which is saved on the booking / bill.
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const Room = require('../models/Room');
const RoomUnit = require('../models/RoomUnit');
const Booking = require('../models/Booking');
const { createGroupBooking } = require('./bookingRoutes');
const { addFoodOrderToBooking } = require('../utils/foodOrder');

const opsKey = (req, res, next) => {
    const key = process.env.DAILY_OPS_KEY || '';
    const sent = req.headers['x-integration-key'];
    if (key.length >= 24 && typeof sent === 'string' && sent.length === key.length
        && crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(key))) {
        const by = String((req.body && req.body.by) || req.query.by || '').replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 40);
        req.user = { _id: null, role: 'integration', firstName: by || 'Daily Ops', lastName: '(Daily Ops)' };
        return next();
    }
    return res.status(403).json({ message: 'Not allowed' });
};
router.use(opsKey);

// Room types with today's starting price, for the advance booking form
router.get('/room-types', async (req, res) => {
    try {
        const rooms = await Room.find({ isActive: true }).lean();
        const out = [];
        for (const r of rooms) {
            const units = await RoomUnit.countDocuments({ category: r._id, roomNumber: { $not: /^test/i } });
            if (!units) continue;
            out.push({ id: String(r._id), name: r.title || r.category, price: Number(r.details?.startingPrice || r.price || 0) || 0, units });
        }
        res.json({ types: out.sort((a, b) => a.price - b.price) });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Advance booking: the same as Front Desk → Advance Booking (one booking per room, money on the first one)
const SOURCES = ['Walk-in', 'Direct', 'Phone', 'WhatsApp', 'Website', 'Agent / B2B', 'Corporate'];
const MODES = ['Cash', 'UPI', 'Card', 'Bank Transfer'];
router.post('/advance-booking', (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    const parts = name.split(' ');
    req.body = {
        groupName: '',
        guestDetails: {
            firstName: parts[0] || '', lastName: parts.slice(1).join(' ') || '-',
            phone: String(b.phone || '').replace(/[^\d+]/g, '').slice(0, 15),
            email: String(b.email || '').trim().slice(0, 80),
            adults: Math.max(1, Math.min(60, parseInt(b.adults, 10) || 2)),
            specialRequests: [SOURCES.includes(b.source) ? `Booked via ${b.source} (Daily Ops, ${req.user.firstName})` : '', String(b.note || '').trim()].filter(Boolean).join(' · ').slice(0, 600)
        },
        checkInDate: b.checkIn, checkOutDate: b.checkOut,
        rooms: (Array.isArray(b.rooms) ? b.rooms : []).slice(0, 10).map(r => ({ roomCategory: String(r.type || ''), count: r.count, rate: r.rate })),
        source: b.source === 'Walk-in' ? 'Walk-in' : b.source === 'Website' ? 'Website' : 'Offline',
        otaPlatform: '', otaReferenceId: '',
        roomPlan: ['EP', 'CP', 'MAP', 'AP'].includes(b.plan) ? b.plan : 'EP',
        paymentMode: MODES.includes(b.mode) ? b.mode : 'Cash',
        amountPaid: Math.max(0, Number(b.paid) || 0),
        force: !!b.force
    };
    if (req.body.guestDetails.phone.replace(/\D/g, '').length < 10) return res.status(400).json({ message: 'Write a 10-digit phone number' });
    return createGroupBooking(req, res);
});

// Food bill for a guest staying in a room: put it on that guest's room bill (same as Guest Journey → Food bill)
router.post('/food-bill', async (req, res) => {
    try {
        const b = req.body || {};
        const unit = await RoomUnit.findOne({ roomNumber: String(b.room || '') });
        if (!unit) return res.status(400).json({ message: 'Unknown room' });
        const booking = await Booking.findOne({ roomUnit: unit._id, status: 'Checked-In' }).sort({ actualCheckInTime: -1 });
        if (!booking) return res.json({ ok: true, noBooking: true });
        const mode = { Cash: 'Cash', UPI: 'UPI', Card: 'Card' }[b.paidNow] || '';
        const r = await addFoodOrderToBooking(booking, {
            items: b.items, notes: String(b.notes || '').slice(0, 200), paidNowMode: mode,
            staffName: `${req.user.firstName} (Daily Ops)`, io: req.app.get('socketio')
        });
        res.json({ ok: true, kotNo: r.kotNo, amount: r.amount, guest: `${booking.guestDetails?.firstName || ''} ${booking.guestDetails?.lastName || ''}`.trim() });
    } catch (e) { res.status(400).json({ message: e.message }); }
});

module.exports = router;
