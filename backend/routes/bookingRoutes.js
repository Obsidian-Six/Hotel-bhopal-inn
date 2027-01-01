const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Booking = require('../models/Booking');
const Amendment = require('../models/Amendment');
const Room = require('../models/Room');
const RoomUnit = require('../models/RoomUnit');
const DailyInventory = require('../models/DailyInventory');
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { protect, admin, superAdmin, staffOrIntegration } = require('../middleware/auth');
// Staff admin may enter / edit stays from the last 2 days (India time), or from the days the owner
// has opened for a limited time (utils/staffAccess). Super admin: any date.
const { STAFF_BACK_DAYS, istYmd, staffEarliestDay, activeGrant, staffDayOk, isStaff, userName, logStaffEdit, describeChange } = require('../utils/staffAccess');
const Transaction = require('../models/Transaction');
const { markNoShow, NOT_ARRIVED } = require('../utils/noShow');
const { quoteStay } = require('../utils/bookingEngine');
const { encrypt, decrypt } = require('../utils/crypto');
const { addFoodOrderToBooking } = require('../utils/foodOrder');
const axios = require('axios');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

const guestName = b => `${b.guestDetails?.firstName || ''} ${b.guestDetails?.lastName || ''}`.trim();
// The booking's main facts, to record what an edit changed
const bookingFacts = async (b) => {
    const [room, unit] = await Promise.all([Room.findById(b.roomCategory).select('title').lean(), b.roomUnit ? RoomUnit.findById(b.roomUnit).select('roomNumber').lean() : null]);
    const g = b.guestDetails || {}, f = b.financials || {};
    return {
        guest: guestName(b), phone: g.phone, email: g.email, 'ID proof': g.idProof, adults: g.adults, children: g.children,
        'check-in': istYmd(b.checkInDate), 'check-out': istYmd(b.checkOutDate), 'room type': room?.title, room: unit?.roomNumber, plan: b.roomPlan,
        status: b.status, source: b.source, 'OTA platform': b.otaPlatform, 'OTA ref': b.otaReferenceId, rate: f.roomTariff, total: f.totalAmount, paid: f.amountPaid
    };
};
// Another guest is staying in this room now: a correction to some other booking must not change the room's status
const heldByOther = (unitId, bookingId) => Booking.exists({ _id: { $ne: bookingId }, roomUnit: unitId, status: 'Checked-In' });

// Email Transporter
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

const { StandardCheckoutClient, Env, StandardCheckoutPayRequest } = require('@phonepe-pg/pg-sdk-node');

// PhonePe Credentials
// Only from .env (no built-in fallback keys). Without them, online payment is switched off.
const clientId = process.env.PHONEPE_CLIENT_ID;
const clientSecret = process.env.PHONEPE_CLIENT_SECRET;
const clientVersion = Number(process.env.PHONEPE_CLIENT_VERSION) || 1;
const env = process.env.PHONEPE_ENV === 'PRODUCTION' ? Env.PRODUCTION : Env.SANDBOX;

let phonepeClient = null;
if (clientId && clientSecret) {
    try {
        phonepeClient = StandardCheckoutClient.getInstance(clientId, clientSecret, clientVersion, env);
        console.log(`PhonePe SDK client initialized successfully in ${process.env.PHONEPE_ENV === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX'} mode`);
    } catch (sdkError) {
        console.error("Error initializing PhonePe SDK client:", sdkError);
    }
} else {
    console.log('PhonePe not configured (PHONEPE_CLIENT_ID / PHONEPE_CLIENT_SECRET missing): online payment disabled');
}

// GET: Today's Summary Stats for Front Desk
router.get('/front-desk/stats', staffOrIntegration, async (req, res) => {
    try {
        // Today in India time, whatever the server's own time zone is
        const today = new Date(`${istYmd(new Date())}T00:00:00+05:30`);
        const tomorrow = new Date(today.getTime() + 86400000);

        const checkIns = await Booking.countDocuments({
            checkInDate: { $gte: today, $lt: tomorrow },
            status: { $ne: 'Cancelled' }
        });

        const checkOuts = await Booking.countDocuments({
            checkOutDate: { $gte: today, $lt: tomorrow },
            status: { $ne: 'Cancelled' }
        });

        const inHouse = await Booking.countDocuments({
            status: 'Checked-In'
        });

        const totalRooms = await RoomUnit.countDocuments();
        const available = totalRooms - inHouse - (await RoomUnit.countDocuments({ status: 'Maintenance' }));

        res.json({
            checkIns,
            checkOuts,
            inHouse,
            available
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET: Room inventory for the Daily Ops app (read-only key). Room-by-room status today and
// free rooms per room type for the next few nights. No guest names or phone numbers.
router.get('/front-desk/ops-inventory', staffOrIntegration, async (req, res) => {
    try {
        const days = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), 31);
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const until = new Date(today); until.setDate(until.getDate() + days);
        const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
        const dayStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

        const units = await RoomUnit.find().populate('category').lean();
        const bookings = await Booking.find({
            status: { $nin: ['Cancelled', 'Checked-Out'] },
            checkInDate: { $lt: until },
            checkOutDate: { $gt: today }
        }).select('status checkInDate checkOutDate roomUnit roomCategory numberOfRooms').lean();

        const typeName = c => (c && (c.title || c.category)) || 'Other';
        const types = {};
        units.forEach(u => {
            if (/test/i.test(u.roomNumber)) return;
            const id = String(u.category?._id || u.category || 'other');
            types[id] = types[id] || { id, name: typeName(u.category), total: 0 };
            types[id].total++;
        });

        // Room-by-room today
        const inHouseByUnit = {};
        bookings.filter(b => b.status === 'Checked-In' && b.roomUnit).forEach(b => { inHouseByUnit[String(b.roomUnit)] = b; });
        const todayKey = dayKey(today);
        const rooms = units.filter(u => !/test/i.test(u.roomNumber)).map(u => {
            const b = inHouseByUnit[String(u._id)];
            return {
                room: u.roomNumber,
                type: typeName(u.category),
                status: b ? 'Occupied' : (u.status === 'Occupied' ? 'Available' : u.status),
                checkOut: b ? dayKey(b.checkOutDate) : null,
                leavingToday: b ? dayKey(b.checkOutDate) <= todayKey : false
            };
        }).sort((a, b) => String(a.room).localeCompare(String(b.room), undefined, { numeric: true }));

        // Free rooms per type per night
        const nights = [];
        for (let i = 0; i < days; i++) {
            const d = new Date(today); d.setDate(d.getDate() + i);
            const key = dayKey(d);
            const row = { date: key, byType: {} };
            Object.values(types).forEach(t => { row.byType[t.id] = { booked: 0, total: t.total }; });
            bookings.forEach(b => {
                const cin = dayStart(b.checkInDate), cout = dayStart(b.checkOutDate);
                if (!(cin <= d && d < cout)) return;
                const tid = String(b.roomCategory || 'other');
                if (!row.byType[tid]) return;
                row.byType[tid].booked += Math.max(1, Number(b.numberOfRooms) || 1);
            });
            nights.push(row);
        }
        const arrivalsToday = bookings.filter(b => b.status !== 'Checked-In' && dayKey(b.checkInDate) === todayKey)
            .reduce((n, b) => n + Math.max(1, Number(b.numberOfRooms) || 1), 0);
        const departuresToday = rooms.filter(r => r.leavingToday).length;

        res.json({ today: todayKey, types: Object.values(types), rooms, nights, arrivalsToday, departuresToday });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// POST: Create New Booking (Website)
// Public route. The server works out the price and checks live availability itself;
// amounts sent by the browser are ignored, and nobody can mark their own booking as paid.
// Money is only recorded by staff, or by a PhonePe payment the server has verified.
router.post('/', async (req, res) => {
    try {
        const { guestDetails: gd = {}, roomCategory, checkInDate, checkOutDate } = req.body || {};
        const plan = String(req.body?.plan || gd.plan || 'EP');
        const occ = gd.occupancy || {};
        const payOnline = !(req.body?.paymentMethod === 'Pay at Hotel' || req.body?.financials?.paymentMode === 'Pay at Hotel');

        const clean = (v, max = 80) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);
        const firstName = clean(gd.firstName, 60);
        const lastName = clean(gd.lastName, 60) || '-';
        const phone = clean(gd.phone, 20).replace(/[^\d+\- ]/g, '');
        const email = clean(gd.email, 120);
        if (!firstName) return res.status(400).json({ message: 'Please enter your name.' });
        if (phone.replace(/\D/g, '').length < 10) return res.status(400).json({ message: 'Please enter a valid mobile number.' });
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
        if (!mongoose.Types.ObjectId.isValid(String(roomCategory || ''))) return res.status(400).json({ message: 'Please choose a room.' });

        const q = await quoteStay({
            roomCategory: String(roomCategory),
            checkIn: String(checkInDate || '').slice(0, 10),
            checkOut: String(checkOutDate || '').slice(0, 10),
            plan,
            adults: occ.adults ?? gd.adults,
            children: occ.children ?? gd.children,
        });
        if (q.error) return res.status(400).json({ message: q.error });
        if (!q.available) {
            return res.status(409).json({ soldOut: true, message: `Sorry, ${q.room.title} just sold out for these dates. Please pick another room or date.` });
        }

        if (!payOnline && !q.payAtHotel) {
            return res.status(409).json({ payAtHotelClosed: true, message: `These dates are in high demand, so ${q.room.title} needs online payment to confirm. Please choose Pay now.` });
        }

        // Only a signed-in guest's own account can be linked to the booking.
        let userId = null;
        const auth = req.headers.authorization || '';
        if (auth.startsWith('Bearer ')) {
            try {
                const decoded = jwt.verify(auth.slice(7), process.env.JWT_SECRET);
                if (decoded?.id && mongoose.Types.ObjectId.isValid(String(decoded.id))) userId = decoded.id;
            } catch (e) { /* not signed in: guest booking */ }
        }

        const extraCharges = [];
        if (q.extraPersons > 0) {
            const parts = [];
            if (q.extraAdults) parts.push(`${q.extraAdults} extra adult`);
            if (q.children) parts.push(`${q.children} child`);
            extraCharges.push({ description: `Extra persons (${parts.join(', ')}) x ${q.nights} night${q.nights > 1 ? 's' : ''}`, amount: q.extraPersons, source: 'Booking' });
        }
        const occupancyNote = `${q.adults} adult${q.adults > 1 ? 's' : ''}${q.children ? `, ${q.children} child` : ''}${q.infants ? `, ${q.infants} infant` : ''}`;
        const requests = clean(gd.specialRequests, 500);

        const booking = new Booking({
            user: userId,
            guestDetails: {
                title: clean(gd.title, 10),
                firstName, lastName, phone, email,
                adults: q.adults,
                children: q.children,
                specialRequests: [requests, `Website: ${q.planLabel}, ${occupancyNote}`].filter(Boolean).join(' | '),
            },
            roomCategory: q.room._id,
            checkInDate: new Date(`${q.nightly[0].date}T00:00:00.000Z`),
            checkOutDate: new Date(`${String(checkOutDate).slice(0, 10)}T00:00:00.000Z`),
            roomPlan: q.plan,
            bookingType: 'Online',
            numberOfRooms: 1,
            financials: {
                roomTariff: q.roomTotal,
                extraCharges,
                totalAmount: q.total,
                amountPaid: 0,
                balance: q.total,
                paymentHistory: [],
                paymentMode: payOnline ? 'Pending' : 'Pay at Hotel'
            },
            source: 'Website',
            status: 'Confirmed',
            publicToken: crypto.randomBytes(18).toString('hex')
        });

        await booking.save();

        // Kept for the older Inventory Calendar counters.
        for (const n of q.nightly) {
            await DailyInventory.findOneAndUpdate(
                { roomCategory: q.room._id, date: new Date(`${n.date}T00:00:00.000Z`) },
                { $inc: { bookingsCount: 1 } },
                { upsert: true }
            );
        }

        const io = req.app.get('socketio');
        if (io) io.emit('booking_updated', { type: 'website', bookingId: booking._id });

        const out = booking.toObject();
        res.status(201).json(out);
    } catch (err) {
        console.error('Website booking error:', err.message);
        res.status(400).json({ message: 'Could not save the booking. Please try again or call us.' });
    }
});

// GET: Website booking confirmation (public, needs the booking's own key from the confirmation link)
router.get('/public/:id', async (req, res) => {
    try {
        const id = String(req.params.id || '');
        const t = String(req.query.t || '');
        if (!mongoose.Types.ObjectId.isValid(id) || t.length < 20) return res.status(404).json({ message: 'Booking not found' });
        const b = await Booking.findById(id).select('+publicToken').populate('roomCategory', 'title images').lean();
        const a = Buffer.from(String(b?.publicToken || ''));
        const bb = Buffer.from(t);
        if (!b || a.length !== bb.length || !crypto.timingSafeEqual(a, bb)) return res.status(404).json({ message: 'Booking not found' });
        const f = b.financials || {};
        const lastOrder = (f.phonepeOrders || []).slice(-1)[0];
        res.set('Cache-Control', 'no-store');
        res.json({
            ref: String(b._id).slice(-8).toUpperCase(),
            status: b.status,
            guest: `${b.guestDetails?.firstName || ''} ${b.guestDetails?.lastName && b.guestDetails.lastName !== '-' ? b.guestDetails.lastName : ''}`.trim(),
            room: b.roomCategory?.title || '',
            image: b.roomCategory?.images?.[0] || '',
            checkIn: new Date(b.checkInDate).toISOString().slice(0, 10),
            checkOut: new Date(b.checkOutDate).toISOString().slice(0, 10),
            plan: b.roomPlan,
            adults: b.guestDetails?.adults,
            children: b.guestDetails?.children,
            total: Number(f.totalAmount) || 0,
            paid: Number(f.amountPaid) || 0,
            balance: Number(f.balance) || 0,
            paymentMode: f.paymentMode || '',
            onlineState: lastOrder ? lastOrder.state : null,
        });
    } catch (err) {
        res.status(404).json({ message: 'Booking not found' });
    }
});

// POST: Walk-in / OTA Registration (Creates + Optional immediate check-in / historical entries)
router.post('/walk-in', protect, admin, async (req, res) => {
    try {
        const { 
            guestDetails, 
            roomCategory, 
            roomUnit, 
            checkInDate, 
            checkOutDate, 
            financials, 
            immediateCheckIn, 
            source, 
            otaPlatform, 
            roomPlan, 
            paymentMode,
            status: customStatus,
            paymentDate,
            bookingDate,
            bookingType,
            numberOfRooms,
            voucherUrl
        } = req.body;
        
        const todayStr = new Date().toISOString().split('T')[0];
        const isPastEntry = (checkInDate && checkInDate < todayStr) || customStatus === 'Checked-Out' || req.body.isHistorical;

        if (isPastEntry && req.user.role !== 'superadmin') {
            const earliest = staffEarliestDay();
            const ciDay = checkInDate ? String(checkInDate).slice(0, 10) : todayStr;
            const payDay = paymentDate ? String(paymentDate).slice(0, 10) : ciDay;
            const grant = await activeGrant();
            if (!staffDayOk(grant, ciDay) || !staffDayOk(grant, payDay)) {
                return res.status(403).json({ message: `Staff can enter past check-ins only from the last ${STAFF_BACK_DAYS} days (from ${earliest}). Ask the owner for older entries.` });
            }
        }

        let initialStatus = customStatus;
        if (!initialStatus) {
            initialStatus = immediateCheckIn ? 'Checked-In' : 'Confirmed';
        }

        // OTA booking already imported from the hotel email? Don't make a second copy.
        const OTA_SET = ['MakeMyTrip', 'Goibibo', 'Booking.com', 'Agoda', 'Airbnb', 'OTA'];
        if (!req.body.force && OTA_SET.includes(source) && guestDetails?.firstName && checkInDate) {
            const first = String(guestDetails.firstName).trim().split(/\s+/)[0].replace(/[^A-Za-z]/g, '');
            if (first.length >= 3) {
                const day = String(checkInDate).slice(0, 10);
                const lo = new Date(new Date(`${day}T12:00:00+05:30`).getTime() - 36 * 3600000), hi = new Date(lo.getTime() + 72 * 3600000);
                const dup = await Booking.findOne({ 'otaImport.importedAt': { $ne: null }, status: { $in: ['Pending', 'Confirmed'] },
                    source: { $in: OTA_SET }, 'guestDetails.firstName': new RegExp('^' + first, 'i'), checkInDate: { $gte: lo, $lte: hi } });
                if (dup) return res.status(409).json({ otaDuplicate: true, existingId: dup._id,
                    message: `${dup.guestDetails.firstName} ${dup.guestDetails.lastName}'s ${dup.otaPlatform || dup.source} booking (${dup.otaReferenceId}) is already in the system from the booking email. Check in that booking from Arrivals instead of making a new one.` });
            }
        }

        const totalAmt = financials ? Number(financials.totalAmount || financials.roomTariff || 0) : 0;
        const paidAmt = financials ? Number(financials.amountPaid || 0) : 0;
        const balAmt = Math.max(0, totalAmt - paidAmt);

        const booking = new Booking({
            guestDetails,
            roomCategory,
            roomUnit: roomUnit || null,
            checkInDate,
            checkOutDate,
            financials: {
                ...financials,
                totalAmount: totalAmt,
                amountPaid: paidAmt,
                balance: balAmt,
                paymentMode: paymentMode || (financials && financials.paymentMode) || 'Pending'
            },
            source: source || 'Walk-in',
            otaPlatform: otaPlatform || '',
            roomPlan: roomPlan || 'EP',
            status: initialStatus,
            bookingType: bookingType || (immediateCheckIn ? 'Immediate' : 'Walk-in'),
            numberOfRooms: numberOfRooms ? Number(numberOfRooms) : 1,
            voucherUrl: voucherUrl || ''
        });

        if (bookingDate) {
            booking.createdAt = new Date(bookingDate);
        }

        if (paidAmt > 0) {
            const effectiveMode = paymentMode || 'Cash';
            const staffName = req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : 'FrontDesk';

            // Money is credited to the day it is actually received (today unless a payment date is given)
            let effectiveDate;
            if (paymentDate) {
                effectiveDate = new Date(typeof paymentDate === 'string' && !paymentDate.includes('T') ? paymentDate + 'T12:00:00' : paymentDate);
            } else {
                effectiveDate = new Date();
            }

            booking.financials.paymentHistory.push({
                amount: paidAmt,
                mode: effectiveMode,
                staff: staffName,
                note: bookingType === 'Advance' ? 'Advance deposit for upcoming booking' : 'Advance payment at registration',
                timestamp: effectiveDate
            });
            const advPayment = booking.financials.paymentHistory[booking.financials.paymentHistory.length - 1];

            // Single source of truth for transaction creation
            const isOta = effectiveMode === 'OTA';
            const bookingTypeLabel = bookingType === 'Advance' ? 'Advance Booking' : 'Walk-in';
            const desc = isOta 
                ? `OTA Advance (${otaPlatform || source || 'OTA'}) - ${guestDetails.firstName} ${guestDetails.lastName} - Ref #${booking._id.toString().slice(-8)}`
                : `${bookingTypeLabel} Advance (${source || 'Walk-in'}) - ${guestDetails.firstName} ${guestDetails.lastName} - Ref #${booking._id.toString().slice(-8)}`;

            const advanceTx = new Transaction({
                type: 'Income',
                category: 'Room Rent',
                amount: encrypt(paidAmt.toString()),
                description: encrypt(desc),
                paymentMode: effectiveMode,
                recordedBy: staffName,
                approved: !isOta,
                date: effectiveDate,
                booking: booking._id,
                paymentId: advPayment._id
            });
            await advanceTx.save();
        }

        if (initialStatus === 'Checked-In') {
            booking.actualCheckInTime = checkInDate ? new Date(checkInDate) : new Date();
            if (roomUnit) {
                await RoomUnit.findByIdAndUpdate(roomUnit, { status: 'Occupied' });
            }
        } else if (initialStatus === 'Checked-Out') {
            booking.actualCheckInTime = checkInDate ? new Date(checkInDate) : new Date();
            booking.actualCheckOutTime = checkOutDate ? new Date(checkOutDate) : new Date();
        }

        await booking.save();

        if (isPastEntry && isStaff(req.user) && await activeGrant()) {
            await logStaffEdit(req.user, { action: 'Past booking added', subject: guestName(booking), day: istYmd(booking.checkInDate), booking: booking._id,
                details: `${booking.status}, total: ${totalAmt}, paid: ${paidAmt}${paidAmt > 0 ? ` (${paymentMode || 'Cash'})` : ''}` });
        }

        // Update Inventory Count (UTC midnight normalization)
        const roomsToBook = numberOfRooms ? Math.max(1, Number(numberOfRooms)) : 1;
        const start = new Date(checkInDate);
        const end = new Date(checkOutDate);
        let curr = new Date(start);
        while (curr < end) {
            const dateStr = curr.toISOString().split('T')[0];
            const utcDate = new Date(dateStr);
            utcDate.setUTCHours(0, 0, 0, 0);
            
            await DailyInventory.findOneAndUpdate(
                { roomCategory, date: utcDate },
                { $inc: { bookingsCount: roomsToBook } },
                { upsert: true }
            );
            curr.setDate(curr.getDate() + 1);
        }

        const io = req.app.get('socketio');
        if (io) {
            io.emit('inventory_updated', { roomCategory });
            io.emit('booking_updated', booking);
            if (paidAmt > 0) {
                io.emit('finance_updated');
            }
        }

        res.status(201).json(booking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// POST: Group / multi-room advance booking (no room numbers until check-in)
// Creates one booking per room. The whole bill and any advance payment go on
// the first (leader) booking; the other rooms carry no balance of their own.
const createGroupBooking = async (req, res) => {
    try {
        const {
            groupName, guestDetails, checkInDate, checkOutDate, rooms,
            source, otaPlatform, otaReferenceId, roomPlan, paymentMode,
            amountPaid, paymentDate, voucherUrl, force
        } = req.body;

        if (!guestDetails || !guestDetails.firstName || !guestDetails.phone) {
            return res.status(400).json({ message: 'Guest / party contact name and phone are required' });
        }
        const ymd = (v) => (v ? String(v).slice(0, 10) : '');
        const todayStr = new Date().toISOString().split('T')[0];
        // Each room-type line may carry its own dates; blank dates fall back to the group dates
        const lines = (Array.isArray(rooms) ? rooms : [])
            .map(r => ({
                roomCategory: r.roomCategory,
                count: Math.max(0, parseInt(r.count, 10) || 0),
                rate: Math.max(0, Number(r.rate) || 0),
                checkInDate: ymd(r.checkInDate) || ymd(checkInDate),
                checkOutDate: ymd(r.checkOutDate) || ymd(checkOutDate)
            }))
            .filter(r => r.roomCategory && r.count > 0);
        const totalRooms = lines.reduce((a, r) => a + r.count, 0);
        if (!lines.length || totalRooms < 1) return res.status(400).json({ message: 'Add at least one room' });
        if (totalRooms > 60) return res.status(400).json({ message: 'Too many rooms in one group' });
        for (const line of lines) {
            if (!line.checkInDate || !line.checkOutDate || line.checkOutDate <= line.checkInDate) {
                return res.status(400).json({ message: 'Choose a valid check-in and check-out date for every room line' });
            }
            if (line.checkInDate < todayStr) {
                return res.status(400).json({ message: 'Group bookings must start today or later' });
            }
            line.nights = Math.max(1, Math.round((new Date(line.checkOutDate) - new Date(line.checkInDate)) / 86400000));
        }

        // Availability check per room type and night (warn, staff can still force)
        const shortages = [];
        for (const line of lines) {
            const cat = await Room.findById(line.roomCategory);
            if (!cat) return res.status(400).json({ message: 'Unknown room type' });
            const unitsTotal = await RoomUnit.countDocuments({ category: line.roomCategory, roomNumber: { $not: /^test/i } });
            const curr = new Date(line.checkInDate);
            const end = new Date(line.checkOutDate);
            while (curr < end) {
                const dateStr = curr.toISOString().split('T')[0];
                const overlapping = await Booking.countDocuments({
                    roomCategory: line.roomCategory,
                    status: { $in: ['Pending', 'Confirmed', 'Checked-In'] },
                    checkInDate: { $lte: new Date(dateStr + 'T23:59:59.999Z') },
                    checkOutDate: { $gt: new Date(dateStr + 'T00:00:00.000Z') }
                });
                // rooms of the same type already asked for earlier in this request on this night
                const alsoAsked = lines.filter(l => l !== line && String(l.roomCategory) === String(line.roomCategory)
                    && lines.indexOf(l) < lines.indexOf(line) && l.checkInDate <= dateStr && l.checkOutDate > dateStr)
                    .reduce((a, l) => a + l.count, 0);
                const free = unitsTotal - overlapping - alsoAsked;
                if (line.count > free) shortages.push(`${cat.title || cat.category}: ${Math.max(0, free)} free on ${dateStr}, asked ${line.count}`);
                curr.setDate(curr.getDate() + 1);
            }
        }
        if (shortages.length && !force) {
            return res.status(409).json({ message: 'Not enough free rooms', shortages, requiresForce: true });
        }

        const groupId = new mongoose.Types.ObjectId().toString();
        const grandTotal = lines.reduce((a, r) => a + r.count * r.rate * r.nights, 0);
        const paidAmt = Math.max(0, Number(amountPaid) || 0);
        const label = (groupName || `${guestDetails.firstName} ${guestDetails.lastName || ''}`).trim();
        const staffName = req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'FrontDesk' : 'FrontDesk';
        const created = [];
        let index = 0;

        for (const line of lines) {
            for (let i = 0; i < line.count; i++) {
                const isLeader = index === 0;
                const booking = new Booking({
                    guestDetails: { ...guestDetails, lastName: guestDetails.lastName || '-' },
                    roomCategory: line.roomCategory,
                    roomUnit: null,
                    checkInDate: line.checkInDate,
                    checkOutDate: line.checkOutDate,
                    financials: isLeader ? {
                        roomTariff: line.rate,
                        totalAmount: grandTotal,
                        amountPaid: paidAmt,
                        balance: Math.max(0, grandTotal - paidAmt),
                        paymentMode: paidAmt > 0 ? (paymentMode || 'Cash') : 'Pending'
                    } : {
                        roomTariff: line.rate,
                        totalAmount: 0,
                        amountPaid: 0,
                        balance: 0,
                        paymentMode: 'Billed on group'
                    },
                    source: source || 'Walk-in',
                    otaPlatform: otaPlatform || '',
                    otaReferenceId: otaReferenceId || '',
                    roomPlan: roomPlan || 'EP',
                    status: 'Confirmed',
                    bookingType: 'Advance',
                    numberOfRooms: 1,
                    voucherUrl: voucherUrl || '',
                    groupId,
                    groupName: label,
                    groupLeader: isLeader,
                    groupSize: totalRooms
                });

                if (isLeader && paidAmt > 0) {
                    const effectiveMode = paymentMode || 'Cash';
                    // Credited to the day the money is received (today unless a payment date is given)
                    const effectiveDate = paymentDate
                        ? new Date(String(paymentDate).includes('T') ? paymentDate : paymentDate + 'T12:00:00')
                        : new Date();
                    booking.financials.paymentHistory.push({
                        amount: paidAmt, mode: effectiveMode, staff: staffName,
                        note: `Group advance for ${totalRooms} rooms`, timestamp: effectiveDate
                    });
                    const grpPayment = booking.financials.paymentHistory[booking.financials.paymentHistory.length - 1];
                    const isOta = effectiveMode === 'OTA';
                    await new Transaction({
                        type: 'Income',
                        category: 'Room Rent',
                        amount: encrypt(paidAmt.toString()),
                        description: encrypt(`Group Advance (${totalRooms} rooms) - ${label} - Ref #${booking._id.toString().slice(-8)}`),
                        paymentMode: effectiveMode,
                        recordedBy: staffName,
                        approved: !isOta,
                        date: effectiveDate,
                        booking: booking._id,
                        paymentId: grpPayment._id
                    }).save();
                }

                await booking.save();
                created.push(booking);
                index++;
            }

            // Inventory count per night for this room type
            const curr = new Date(line.checkInDate);
            const end = new Date(line.checkOutDate);
            while (curr < end) {
                const utcDate = new Date(curr.toISOString().split('T')[0]);
                utcDate.setUTCHours(0, 0, 0, 0);
                await DailyInventory.findOneAndUpdate(
                    { roomCategory: line.roomCategory, date: utcDate },
                    { $inc: { bookingsCount: line.count } },
                    { upsert: true }
                );
                curr.setDate(curr.getDate() + 1);
            }
        }

        const io = req.app.get('socketio');
        if (io) {
            io.emit('inventory_updated', {});
            io.emit('booking_updated', { type: 'group', groupId });
            if (paidAmt > 0) io.emit('finance_updated');
        }
        res.status(201).json({ groupId, groupName: label, rooms: created.length, total: grandTotal, bookings: created });
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
};
router.post('/group', protect, admin, createGroupBooking);

// POST: Check-In Guest
// No-show: the guest never arrived. The booking is closed as Cancelled with a No-show mark and kept
// (never deleted) so it still shows in Past bookings and can be matched with Booking.com.
router.post('/:id/no-show', protect, admin, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        if (!NOT_ARRIVED.includes(booking.status)) return res.status(400).json({ message: `This booking is ${booking.status}. Only bookings not yet checked in can be marked no-show.` });
        if (istYmd(booking.checkInDate) > istYmd(new Date())) return res.status(400).json({ message: 'The check-in day has not started yet.' });
        const by = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email || 'Staff';
        markNoShow(booking, { by, auto: false });
        await booking.save();
        await booking.populate('roomCategory roomUnit');
        const io = req.app.get('socketio');
        if (io) io.emit('booking_updated', { type: 'no-show', bookingId: booking._id });
        res.json(booking);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Undo a no-show (owner only): puts the booking back to the status it had before.
router.post('/:id/undo-no-show', protect, superAdmin, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        if (!booking.noShow?.marked) return res.status(400).json({ message: 'This booking is not marked as a no-show.' });
        const by = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email || 'Owner';
        booking.status = NOT_ARRIVED.includes(booking.noShow.previousStatus) ? booking.noShow.previousStatus : 'Confirmed';
        booking.noShow = { marked: false, auto: false, by: '', at: undefined, previousStatus: '' };
        booking.editLog = booking.editLog || [];
        booking.editLog.push({ by, role: req.user.role, at: new Date(), changes: 'No-show undone' });
        await booking.save();
        await booking.populate('roomCategory roomUnit');
        const io = req.app.get('socketio');
        if (io) io.emit('booking_updated', { type: 'no-show-undone', bookingId: booking._id });
        res.json(booking);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.post('/:id/check-in', protect, admin, async (req, res) => {
    try {
        const { roomUnit, idProof } = req.body;
        const booking = await Booking.findById(req.params.id);
        
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        if (!roomUnit) return res.status(400).json({ message: 'Room unit assignment required for check-in' });

        const phone = String(req.body.phone || '').trim();
        if (phone) booking.guestDetails.phone = phone;
        else if (booking.guestDetails.phone === 'Not given') return res.status(400).json({ message: "Enter the guest's mobile number (the OTA did not share it)" });
        booking.status = 'Checked-In';
        booking.roomUnit = roomUnit;
        booking.guestDetails.idProof = idProof;
        booking.actualCheckInTime = new Date();

        await booking.save();
        await RoomUnit.findByIdAndUpdate(roomUnit, { status: 'Occupied' });

        const io = req.app.get('socketio');
        if (io) {
            io.emit('inventory_updated', { roomCategory: booking.roomCategory });
            io.emit('booking_updated', { type: 'check-in', bookingId: booking._id });
        }
        res.json(booking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// POST: Extend Stay for Guest
router.post('/:id/extend-stay', protect, admin, async (req, res) => {
    try {
        const { newCheckOutDate, additionalTariff } = req.body;
        const booking = await Booking.findById(req.params.id);
        
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        if (!newCheckOutDate) return res.status(400).json({ message: 'New checkout date required' });

        const oldCheckOut = new Date(booking.checkOutDate);
        const newCheckOut = new Date(newCheckOutDate);

        if (newCheckOut <= oldCheckOut) {
            return res.status(400).json({ message: 'New checkout date must be after current checkout date' });
        }

        // Update inventory count for extra nights
        let curr = new Date(oldCheckOut);
        while (curr < newCheckOut) {
            const dateStr = curr.toISOString().split('T')[0];
            const utcDate = new Date(dateStr);
            utcDate.setUTCHours(0, 0, 0, 0);
            
            await DailyInventory.findOneAndUpdate(
                { roomCategory: booking.roomCategory, date: utcDate },
                { $inc: { bookingsCount: 1 } },
                { upsert: true }
            );
            curr.setDate(curr.getDate() + 1);
        }

        // Calculate stay Extension Tariff
        const checkIn = new Date(booking.checkInDate);
        const prevNights = Math.max(1, Math.ceil((oldCheckOut - checkIn) / (1000 * 60 * 60 * 24)));
        const extraNights = Math.max(1, Math.ceil((newCheckOut - oldCheckOut) / (1000 * 60 * 60 * 24)));

        let addChargeAmount = 0;
        if (additionalTariff !== undefined && additionalTariff !== null && additionalTariff !== '') {
            addChargeAmount = Number(additionalTariff);
        } else {
            const nightRate = (booking.financials?.roomTariff || 0) / prevNights;
            addChargeAmount = Math.round(nightRate * extraNights);
        }

        booking.checkOutDate = newCheckOut;
        booking.checkoutOverdue = false;
        booking.financials.roomTariff = (booking.financials?.roomTariff || 0) + addChargeAmount;
        
        const extraChargesTotal = (booking.financials?.extraCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0);
        booking.financials.totalAmount = booking.financials.roomTariff + extraChargesTotal;
        booking.financials.balance = booking.financials.totalAmount - (booking.financials?.amountPaid || 0);

        booking.financials.extraCharges.push({
            description: `Stay Extension (+${extraNights} Night${extraNights > 1 ? 's' : ''} up to ${newCheckOut.toLocaleDateString('en-GB')})`,
            amount: addChargeAmount,
            date: new Date(),
            source: 'Stay Extension'
        });

        await booking.save();

        const io = req.app.get('socketio');
        if (io) {
            io.emit('inventory_updated', { roomCategory: booking.roomCategory });
            io.emit('booking_updated', booking);
        }

        res.json(booking);
    } catch (err) {
        console.error('Extend stay error:', err);
        res.status(400).json({ message: err.message });
    }
});

// POST: Collect Payment (Audit Log)
router.post('/:id/collect-payment', protect, admin, async (req, res) => {
    try {
        const { amount, mode, staff } = req.body;
        const booking = await Booking.findById(req.params.id);
        
        if (!booking) return res.status(404).json({ message: 'Booking not found' });

        booking.financials.paymentHistory.push({
            amount: Number(amount),
            mode,
            staff: staff || 'FrontDesk',
            timestamp: new Date()
        });
        const collected = booking.financials.paymentHistory[booking.financials.paymentHistory.length - 1];

        booking.financials.amountPaid += Number(amount);
        booking.financials.balance = booking.financials.totalAmount - booking.financials.amountPaid;

        if (booking.financials.balance <= 0) {
            booking.financials.paymentMode = mode;
            if (booking.status === 'Pending') {
                booking.status = 'Confirmed';
            }
        }

        await booking.save();

        // USER REQUIREMENT: "once pending amount is collected add them into sales amount"
        const numAmount = Number(amount);
        const encryptedAmount = encrypt(numAmount.toString());
        const desc = `Pending Balance Settlement (${mode}) - ${booking.guestDetails.firstName} ${booking.guestDetails.lastName} - Ref #${booking._id.toString().slice(-8)}`;
        const encryptedDesc = encrypt(desc);

        const isOtaMode = mode === 'OTA';
        const newTx = new Transaction({
            type: 'Income',
            category: 'Room Rent',
            amount: encryptedAmount,
            description: encryptedDesc,
            paymentMode: mode,
            recordedBy: staff || 'FrontDesk',
            approved: !isOtaMode, // OTA requires approval
            date: collected.timestamp,
            booking: booking._id,
            paymentId: collected._id
        });
        await newTx.save();

        const io = req.app.get('socketio');
        if (io) {
            io.emit('booking_updated', { type: 'payment', bookingId: booking._id });
            io.emit('finance_updated', newTx);
        }

        res.json(booking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// POST: Add Service Charge (F&B / Other)
router.post('/:id/add-charge', protect, admin, async (req, res) => {
    try {
        const { description, amount, source } = req.body;
        const booking = await Booking.findById(req.params.id);
        
        if (!booking) return res.status(404).json({ message: 'Booking not found' });

        booking.financials.extraCharges.push({
            description,
            amount: Number(amount),
            source: source || 'Other',
            date: new Date()
        });

        booking.financials.totalAmount += Number(amount);
        booking.financials.balance = booking.financials.totalAmount - booking.financials.amountPaid;

        await booking.save();
        req.app.get('socketio').emit('booking_updated', { type: 'charge', bookingId: booking._id });
        res.json(booking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// POST: Food order for a guest (Food Bill). Adds an itemised F&B line to the room bill with a KOT number.
// If paidNow is given, the guest paid on the spot: a payment entry + F&B income is recorded too.
router.post('/:id/food-order', protect, admin, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        const staffName = req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : 'FrontDesk';
        const { kotNo, amount } = await addFoodOrderToBooking(booking, {
            items: req.body.items,
            notes: req.body.notes,
            paidNowMode: req.body.paidNow && req.body.paidNow.mode,
            staffName,
            io: req.app.get('socketio')
        });
        const updated = await Booking.findById(booking._id).populate('roomCategory').populate('roomUnit');
        res.json({ booking: updated, kotNo, amount });
    } catch (err) {
        console.error('Food order error:', err);
        res.status(400).json({ message: err.message });
    }
});

// POST: Check-Out Guest (With Mandatory Room Inspection & Clearance)
router.post('/:id/check-out', protect, admin, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });

        const { override, inspection, addDamageCharge } = req.body;

        // Process Room Inspection if provided
        if (inspection) {
            const hasIssue = inspection.issueFound === true || inspection.issueFound === 'Yes' || inspection.issueFound === 'true';
            const damageCharge = hasIssue && inspection.damageCharge ? Number(inspection.damageCharge) : 0;

            booking.roomInspection = {
                inspected: inspection.inspected === true || inspection.inspected === 'Yes' || inspection.inspected === 'true',
                inspectedBy: inspection.inspectedBy || '',
                issueFound: hasIssue,
                issueDescription: hasIssue ? (inspection.issueDescription || '') : '',
                damageCharge: damageCharge,
                remarks: inspection.remarks || '',
                inspectedAt: new Date()
            };

            // If damage charge applies and should be added to bill
            if (damageCharge > 0 && (addDamageCharge !== false)) {
                // Avoid duplicating the damage charge if already added
                const alreadyAdded = (booking.financials.extraCharges || []).some(
                    c => c.source === 'Damage Charges' && c.amount === damageCharge
                );
                if (!alreadyAdded) {
                    booking.financials.extraCharges.push({
                        description: `Room Damage / Missing Items: ${inspection.issueDescription || 'Damaged Items'}`,
                        amount: damageCharge,
                        source: 'Damage Charges',
                        date: new Date()
                    });
                    booking.financials.totalAmount = (booking.financials.totalAmount || 0) + damageCharge;
                    booking.financials.balance = booking.financials.totalAmount - (booking.financials.amountPaid || 0);
                }
            }
        }

        // Strict Balance Check
        if (booking.financials.balance > 0 && !override) {
            // Save inspection state so far, but don't finalize checkout yet
            await booking.save();
            return res.status(400).json({ 
                message: 'BALANCE DUE', 
                balance: booking.financials.balance,
                requiresOverride: true 
            });
        }

        booking.status = 'Checked-Out';
        booking.actualCheckOutTime = new Date();
        booking.checkoutOverdue = false;
        if (booking.roomInspection) booking.roomInspection.pending = false;
        await booking.save();

        // Room is NOT made available immediately: it is marked as 'Dirty' for housekeeping inspection and cleaning
        if (booking.roomUnit) {
            await RoomUnit.findByIdAndUpdate(booking.roomUnit, { status: 'Dirty' });
        }

        const io = req.app.get('socketio');
        if (io) {
            io.emit('booking_updated', { type: 'check-out', bookingId: booking._id });
            io.emit('room_updated', { roomUnit: booking.roomUnit, status: 'Dirty' });
        }
        res.json(booking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// POST: Fill the room inspection later (for guests checked out automatically).
router.post('/:id/inspection', protect, admin, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        if (booking.status !== 'Checked-Out') return res.status(400).json({ message: 'Use Checkout for guests who are still in-house' });
        const { inspection, addDamageCharge } = req.body;
        if (!inspection || !String(inspection.inspectedBy || '').trim()) return res.status(400).json({ message: 'Write who inspected the room' });
        const hasIssue = inspection.issueFound === true || inspection.issueFound === 'Yes' || inspection.issueFound === 'true';
        if (hasIssue && !String(inspection.issueDescription || '').trim()) return res.status(400).json({ message: 'Describe the damage or missing items' });
        const damageCharge = hasIssue && inspection.damageCharge ? Math.max(0, Number(inspection.damageCharge) || 0) : 0;
        booking.roomInspection = {
            inspected: true,
            inspectedBy: String(inspection.inspectedBy).trim().slice(0, 80),
            issueFound: hasIssue,
            issueDescription: hasIssue ? String(inspection.issueDescription).trim().slice(0, 500) : '',
            damageCharge,
            remarks: String(inspection.remarks || '').trim().slice(0, 500),
            inspectedAt: new Date(),
            pending: false
        };
        if (damageCharge > 0 && addDamageCharge !== false) {
            booking.financials.extraCharges.push({ description: `Room Damage / Missing Items: ${inspection.issueDescription}`, amount: damageCharge, source: 'Damage Charges', date: new Date() });
            booking.financials.totalAmount = (booking.financials.totalAmount || 0) + damageCharge;
            booking.financials.balance = booking.financials.totalAmount - (booking.financials.amountPaid || 0);
        }
        await booking.save();
        const io = req.app.get('socketio');
        if (io) io.emit('booking_updated', { type: 'inspection', bookingId: booking._id });
        const updated = await Booking.findById(booking._id).populate('roomCategory').populate('roomUnit');
        res.json(updated);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// POST: Move an in-house guest to another room, with the reason. Optional rate change from today.
router.post('/:id/change-room', protect, admin, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id).populate('roomCategory').populate('roomUnit');
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        if (!['Checked-In', 'Confirmed', 'Pending'].includes(booking.status)) return res.status(400).json({ message: 'Room can only be changed for upcoming or in-house guests' });
        const { roomUnitId, reason, details, rateMode, newRate, oldRoomStatus } = req.body;
        const reasonText = String(reason || '').trim().slice(0, 60);
        const detailText = String(details || '').trim().slice(0, 500);
        if (!reasonText) return res.status(400).json({ message: 'Choose the reason for the room change' });
        if (detailText.length < 3) return res.status(400).json({ message: 'Write what the issue was' });

        const target = await RoomUnit.findById(roomUnitId).populate('category');
        if (!target) return res.status(404).json({ message: 'New room not found' });
        if (booking.roomUnit && String(booking.roomUnit._id) === String(target._id)) return res.status(400).json({ message: 'Guest is already in this room' });
        const busy = await Booking.findOne({ _id: { $ne: booking._id }, roomUnit: target._id, status: 'Checked-In' });
        if (busy || target.status === 'Occupied') return res.status(400).json({ message: `Room ${target.roomNumber} is occupied` });
        if (booking.status === 'Checked-In' && target.status !== 'Available') return res.status(400).json({ message: `Room ${target.roomNumber} is ${target.status}. Pick an Available (clean) room.` });

        const staffName = req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : 'FrontDesk';
        const oldUnit = booking.roomUnit;
        const oldRate = Number(booking.financials.roomTariff) || 0;
        let rateDiff = 0, rate = oldRate;
        const mode = rateMode === 'new' ? 'new' : 'same';
        if (mode === 'new') {
            rate = Number(newRate);
            if (!(rate > 0)) return res.status(400).json({ message: 'Enter the new room rate per night' });
            // Nights left from today (or check-in, if later) to checkout, India time
            const dayKey = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
            const from = new Date(Math.max(new Date(dayKey(new Date()) + 'T00:00:00Z'), new Date(dayKey(booking.checkInDate) + 'T00:00:00Z')));
            const to = new Date(dayKey(booking.checkOutDate) + 'T00:00:00Z');
            const nights = Math.max(0, Math.round((to - from) / 86400000));
            const rooms = Math.max(1, Number(booking.numberOfRooms) || 1);
            rateDiff = Math.round((rate - oldRate) * nights * rooms * 100) / 100;
            if (rateDiff !== 0) {
                booking.financials.extraCharges.push({
                    description: `Room change ${oldUnit?.roomNumber || ''} → ${target.roomNumber}: rate ₹${oldRate} → ₹${rate} × ${nights} night(s)`,
                    amount: rateDiff, source: 'Room Change', date: new Date(), staff: staffName
                });
                booking.financials.totalAmount = (booking.financials.totalAmount || 0) + rateDiff;
                booking.financials.balance = booking.financials.totalAmount - (booking.financials.amountPaid || 0);
            }
            booking.financials.roomTariff = rate;
        }

        const leftStatus = oldRoomStatus === 'Maintenance' ? 'Maintenance' : 'Dirty';
        booking.roomMoves.push({
            fromUnit: oldUnit?._id, fromRoom: oldUnit?.roomNumber || '', fromType: booking.roomCategory?.title || '',
            toUnit: target._id, toRoom: target.roomNumber, toType: target.category?.title || '',
            reason: reasonText, details: detailText, oldRoomStatus: booking.status === 'Checked-In' ? leftStatus : '',
            rateMode: mode, oldRate, newRate: rate, rateDiff, by: staffName, at: new Date()
        });
        booking.roomUnit = target._id;
        if (target.category) booking.roomCategory = target.category._id;
        await booking.save();

        if (booking.status === 'Checked-In') {
            if (oldUnit) await RoomUnit.findByIdAndUpdate(oldUnit._id, { status: leftStatus });
            await RoomUnit.findByIdAndUpdate(target._id, { status: 'Occupied' });
        }
        const io = req.app.get('socketio');
        if (io) {
            io.emit('booking_updated', { type: 'room-change', bookingId: booking._id });
            if (oldUnit) io.emit('room_updated', { roomUnit: oldUnit._id, status: leftStatus });
            io.emit('room_updated', { roomUnit: target._id, status: 'Occupied' });
        }
        const updated = await Booking.findById(booking._id).populate('roomCategory').populate('roomUnit');
        res.json(updated);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// PUT: Edit Existing Booking (super admin: any; staff admin: recent ones, or the days opened by the owner)
router.put('/:id', protect, admin, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        const isSuper = req.user.role === 'superadmin';
        const grant = isSuper ? null : await activeGrant();
        const factsBefore = grant ? await bookingFacts(booking) : null;
        if (!isSuper) {
            // Staff admin: only bookings checked in within the last 2 days (or later), and no payment edits
            const earliest = staffEarliestDay();
            if (!staffDayOk(grant, istYmd(booking.checkInDate))) return res.status(403).json({ message: `Staff can edit only bookings from the last ${STAFF_BACK_DAYS} days. Ask the owner to change older ones.` });
            if (req.body.checkInDate && !staffDayOk(grant, String(req.body.checkInDate).slice(0, 10))) return res.status(403).json({ message: grant ? `Check-in date must be from ${grant.fromDay} to ${grant.toDay}, or from ${earliest} onwards.` : `Check-in date can't be earlier than ${earliest}.` });
            if (req.body.financials) delete req.body.financials.amountPaid;   // payments only through Collect or Manage payments
        }
        booking.editLog = booking.editLog || [];
        booking.editLog.push({ by: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email, role: req.user.role, at: new Date(),
            changes: Object.keys(req.body).join(', ') });

        const {
            guestDetails,
            checkInDate,
            checkOutDate,
            roomCategory,
            roomUnit,
            roomPlan,
            status,
            financials,
            source,
            otaPlatform,
            otaReferenceId
        } = req.body;

        // Update guest details
        if (guestDetails) {
            booking.guestDetails = {
                ...booking.guestDetails.toObject(),
                ...guestDetails
            };
        }

        if (checkInDate) booking.checkInDate = new Date(checkInDate);
        if (checkOutDate) booking.checkOutDate = new Date(checkOutDate);
        if (roomCategory) booking.roomCategory = roomCategory;
        if (roomPlan) booking.roomPlan = roomPlan;
        if (source) booking.source = source;
        if (otaPlatform !== undefined) booking.otaPlatform = otaPlatform;
        if (otaReferenceId !== undefined) booking.otaReferenceId = otaReferenceId;

        // Handle room unit change
        const oldUnit = booking.roomUnit ? booking.roomUnit.toString() : null;
        const newUnit = roomUnit ? roomUnit.toString() : null;

        if (oldUnit && oldUnit !== newUnit && !(await heldByOther(oldUnit, booking._id))) {
            // Free the old room unit
            await RoomUnit.findByIdAndUpdate(oldUnit, { status: 'Available' });
        }

        if (newUnit) {
            booking.roomUnit = newUnit;
            if (status === 'Checked-In' || (!status && booking.status === 'Checked-In')) {
                await RoomUnit.findByIdAndUpdate(newUnit, { status: 'Occupied' });
            }
        } else if (roomUnit === null) {
            booking.roomUnit = null;
        }

        // Handle status update
        if (status && status !== booking.status) {
            booking.status = status;
            if (status === 'Checked-In') {
                if (!booking.actualCheckInTime) booking.actualCheckInTime = new Date();
                if (booking.roomUnit) await RoomUnit.findByIdAndUpdate(booking.roomUnit, { status: 'Occupied' });
            } else if (status === 'Checked-Out' || status === 'Cancelled') {
                if (status === 'Checked-Out' && !booking.actualCheckOutTime) booking.actualCheckOutTime = new Date();
                if (booking.roomUnit && !(await heldByOther(booking.roomUnit, booking._id))) {
                    const targetRoomStatus = status === 'Checked-Out' ? 'Dirty' : 'Available';
                    await RoomUnit.findByIdAndUpdate(booking.roomUnit, { status: targetRoomStatus });
                }
            }
        }

        // Handle financial updates
        if (financials) {
            const curFinancials = booking.financials ? booking.financials.toObject() : {};
            const totalAmt = financials.totalAmount !== undefined ? Number(financials.totalAmount) : (curFinancials.totalAmount || 0);
            const paidAmt = financials.amountPaid !== undefined ? Number(financials.amountPaid) : (curFinancials.amountPaid || 0);
            const balAmt = Math.max(0, totalAmt - paidAmt);

            booking.financials = {
                ...curFinancials,
                ...financials,
                totalAmount: totalAmt,
                amountPaid: paidAmt,
                balance: balAmt,
                paymentHistory: curFinancials.paymentHistory || []
            };
        }

        await booking.save();

        if (grant) {
            const details = describeChange(factsBefore, await bookingFacts(booking));
            if (details) await logStaffEdit(req.user, { action: 'Booking changed', subject: guestName(booking), day: istYmd(booking.checkInDate), booking: booking._id, details });
        }

        const updatedBooking = await Booking.findById(booking._id)
            .populate('roomCategory')
            .populate('roomUnit');

        const io = req.app.get('socketio');
        if (io) {
            io.emit('booking_updated', updatedBooking);
            io.emit('room_updated', { roomUnit: booking.roomUnit });
        }

        res.json(updatedBooking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// DELETE: Delete Booking (Super Admin Only - for duplicates & cleanup)
router.delete('/:id', protect, superAdmin, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });

        // If roomUnit was occupied by this booking, reset it to Available
        if (booking.roomUnit) {
            await RoomUnit.findByIdAndUpdate(booking.roomUnit, { status: 'Available', currentBooking: null });
        }

        // Release daily inventory if booked
        if (booking.roomCategory && booking.checkInDate && booking.checkOutDate) {
            try {
                const checkIn = new Date(booking.checkInDate);
                const checkOut = new Date(booking.checkOutDate);
                const cur = new Date(checkIn);
                while (cur < checkOut) {
                    const dateStr = cur.toISOString().split('T')[0];
                    await DailyInventory.updateOne(
                        { roomCategory: booking.roomCategory, date: new Date(dateStr) },
                        { $inc: { bookedUnits: -1 } }
                    );
                    cur.setDate(cur.getDate() + 1);
                }
            } catch (invErr) {
                console.error('Error reverting daily inventory:', invErr);
            }
        }

        // Clean up linked transactions (cash, online, ota, room rent) so they don't linger in sales/audit
        const bookingRef = `#${booking._id.toString().slice(-8)}`;
        const linkedTxs = await Transaction.find({
            $or: [
                { booking: booking._id },
                { isVoided: false, category: 'Room Rent', type: 'Income' },
                { isVoided: false, paymentMode: 'OTA' }
            ]
        });

        let totalDeducted = 0;
        const txIdsToDelete = [];
        for (const tx of linkedTxs) {
            const isMatchBooking = tx.booking && tx.booking.toString() === booking._id.toString();
            if (isMatchBooking) {
                const amt = Number(decrypt(tx.amount)) || 0;
                totalDeducted += amt;
                txIdsToDelete.push(tx._id);
            } else if (bookingRef) {
                const dDesc = decrypt(tx.description) || '';
                if (dDesc.includes(bookingRef)) {
                    const amt = Number(decrypt(tx.amount)) || 0;
                    totalDeducted += amt;
                    txIdsToDelete.push(tx._id);
                }
            }
        }

        if (txIdsToDelete.length > 0) {
            await Transaction.deleteMany({ _id: { $in: txIdsToDelete } });
        }

        // Clean up any amendments for this booking
        await Amendment.deleteMany({ booking: req.params.id });

        await Booking.findByIdAndDelete(req.params.id);

        const io = req.app.get('socketio');
        if (io) {
            io.emit('booking_deleted', { id: req.params.id, bookingId: req.params.id });
            io.emit('booking_updated', { type: 'delete', bookingId: req.params.id });
            if (booking.roomUnit) {
                io.emit('room_unit_updated', { roomUnit: booking.roomUnit, status: 'Available' });
                io.emit('room_updated', { roomUnit: booking.roomUnit, status: 'Available' });
            }
            io.emit('amendment_deleted', { bookingId: req.params.id });
            io.emit('finance_updated', { voided: true, deducted: totalDeducted });
        }

        res.json({ 
            message: 'Booking record and all associated data permanently deleted.', 
            bookingId: req.params.id, 
            deductedAmount: totalDeducted 
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Payment entries on a booking: super admin always; staff admin only while the owner has opened access,
// and only when the booking and the payment dates are in the opened days. Sets req.staffGrant for staff.
const canManagePayments = (req, res, next) => {
    if (!isStaff(req.user)) return superAdmin(req, res, next);
    activeGrant().then(grant => {
        if (!grant) return res.status(403).json({ message: 'Only the Super Admin can change payment entries.' });
        req.staffGrant = grant;
        next();
    }).catch(err => res.status(500).json({ message: err.message }));
};
const paymentDaysProblem = (grant, booking, dates) => {
    if (!grant) return null;
    const days = [istYmd(booking.checkInDate), ...dates.filter(Boolean).map(istYmd)];
    if (days.some(d => !staffDayOk(grant, d))) return `Staff can change payments only for ${grant.fromDay} to ${grant.toDay}. Ask the owner for other dates.`;
    if (days.slice(1).some(d => d > istYmd(new Date()))) return 'Payment date cannot be in the future.';
    return null;
};
const TX_MODES = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Online', 'OTA'];
const payText = p => `₹${p.amount} ${p.mode} on ${istYmd(p.timestamp)}`;

// POST: Add Payment Entry to Booking (Cash, Online, UPI, Card)
router.post('/:id/payment', protect, canManagePayments, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });

        const { amount, mode, note, date } = req.body;
        const staff = req.staffGrant ? userName(req.user) : req.body.staff; // staff can't enter a payment in someone else's name
        const problem = paymentDaysProblem(req.staffGrant, booking, [date || new Date()]);
        if (problem) return res.status(403).json({ message: problem });
        const paymentAmount = Number(amount);
        if (isNaN(paymentAmount) || paymentAmount <= 0) {
            return res.status(400).json({ message: 'Valid payment amount is required' });
        }

        const newPayment = {
            amount: paymentAmount,
            mode: mode || 'Cash',
            staff: staff || (req.user ? `${req.user.firstName} ${req.user.lastName}` : 'FrontDesk'),
            note: note || '',
            timestamp: date ? new Date(date) : new Date()
        };

        if (!booking.financials) {
            booking.financials = { totalAmount: 0, amountPaid: 0, balance: 0, paymentHistory: [] };
        }
        if (!booking.financials.paymentHistory) {
            booking.financials.paymentHistory = [];
        }

        booking.financials.paymentHistory.push(newPayment);
        const addedPayment = booking.financials.paymentHistory[booking.financials.paymentHistory.length - 1];

        // Recalculate amountPaid and balance
        const totalPaid = booking.financials.paymentHistory.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        booking.financials.amountPaid = totalPaid;
        booking.financials.balance = Math.max(0, (booking.financials.totalAmount || 0) - totalPaid);
        if (mode) booking.financials.paymentMode = mode;

        await booking.save();

        const isOtaMode = (mode || 'Cash') === 'OTA';
        const staffName = staff || (req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : 'SuperAdmin');
        const paymentTx = new Transaction({
            type: 'Income',
            category: 'Room Rent',
            amount: encrypt(paymentAmount.toString()),
            description: encrypt(`Payment Added (${mode || 'Cash'}) - ${booking.guestDetails?.firstName || ''} ${booking.guestDetails?.lastName || ''} - Ref #${booking._id.toString().slice(-8)}`.trim()),
            paymentMode: TX_MODES.includes(mode || 'Cash') ? (mode || 'Cash') : 'Online',
            recordedBy: staffName,
            approved: !isOtaMode,
            date: addedPayment.timestamp,
            booking: booking._id,
            paymentId: addedPayment._id
        });
        await paymentTx.save();
        if (req.staffGrant) await logStaffEdit(req.user, { action: 'Payment added', subject: guestName(booking), day: istYmd(addedPayment.timestamp), booking: booking._id, details: payText(addedPayment) });

        const updatedBooking = await Booking.findById(booking._id)
            .populate('roomCategory')
            .populate('roomUnit');

        const io = req.app.get('socketio');
        if (io) {
            io.emit('booking_updated', updatedBooking);
            io.emit('finance_updated', paymentTx);
        }

        res.json(updatedBooking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// ---- Keep Finance in step with a booking's payment entries ----
const sameDay = (a, b) => {
    const x = new Date(a), y = new Date(b);
    return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
};
// Finds the finance transaction that mirrors one paymentHistory entry.
// New entries are linked by paymentId; older ones are matched by booking + amount (same day first).
const findTxForPayment = async (booking, entry) => {
    const linked = await Transaction.findOne({ paymentId: entry._id, isVoided: false });
    if (linked) return linked;
    const amt = Number(entry.amount) || 0;
    const cands = (await Transaction.find({ booking: booking._id, type: 'Income', isVoided: false, paymentId: null }))
        .filter(t => Math.abs((Number(decrypt(t.amount)) || 0) - amt) < 0.01);
    if (!cands.length) return null;
    const sd = cands.find(t => sameDay(t.date, entry.timestamp));
    if (sd) return sd;
    // A same-amount entry on another day: only take it if no other payment entry already accounts for it
    const others = (booking.financials.paymentHistory || []).filter(p => String(p._id) !== String(entry._id));
    const free = cands.filter(t => !others.some(p => Math.abs((Number(p.amount) || 0) - amt) < 0.01 && sameDay(p.timestamp, t.date)));
    if (!free.length) return null;
    free.sort((a, b) => Math.abs(new Date(a.date) - new Date(entry.timestamp)) - Math.abs(new Date(b.date) - new Date(entry.timestamp)));
    return free[0];
};

// PUT: Edit Specific Payment Entry
router.put('/:id/payment/:paymentIndex', protect, canManagePayments, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });

        const idx = parseInt(req.params.paymentIndex, 10);
        if (isNaN(idx) || !booking.financials.paymentHistory[idx]) {
            return res.status(404).json({ message: 'Payment record not found' });
        }

        const { amount, mode, note, date } = req.body;
        if (amount !== undefined && !(Number(amount) > 0)) return res.status(400).json({ message: 'Valid payment amount is required' });
        const oldPay = booking.financials.paymentHistory[idx];
        const problem = paymentDaysProblem(req.staffGrant, booking, [oldPay.timestamp, date]);
        if (problem) return res.status(403).json({ message: problem });
        const oldText = payText(oldPay);
        // Find the matching finance entry BEFORE the change (it is matched on the old amount/date)
        const linkedTx = await findTxForPayment(booking, booking.financials.paymentHistory[idx]);
        if (amount !== undefined) booking.financials.paymentHistory[idx].amount = Number(amount);
        if (mode) booking.financials.paymentHistory[idx].mode = mode;
        if (note !== undefined) booking.financials.paymentHistory[idx].note = note;
        if (date) booking.financials.paymentHistory[idx].timestamp = new Date(date);

        // Recalculate
        const totalPaid = booking.financials.paymentHistory.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        booking.financials.amountPaid = totalPaid;
        booking.financials.balance = Math.max(0, (booking.financials.totalAmount || 0) - totalPaid);

        await booking.save();

        // Move the finance entry with the payment so it is never counted on two days
        const p = booking.financials.paymentHistory[idx];
        if (req.staffGrant) await logStaffEdit(req.user, { action: 'Payment changed', subject: guestName(booking), day: istYmd(p.timestamp), booking: booking._id, details: `${oldText} → ${payText(p)}` });
        const pMode = TX_MODES.includes(p.mode) ? p.mode : 'Online';
        if (linkedTx) {
            linkedTx.amount = encrypt(String(Number(p.amount) || 0));
            linkedTx.paymentMode = pMode;
            linkedTx.date = p.timestamp;
            linkedTx.paymentId = p._id;
            if (pMode === 'OTA' && mode) linkedTx.approved = false;
            if (pMode !== 'OTA') linkedTx.approved = true;
            await linkedTx.save();
        } else if ((Number(p.amount) || 0) > 0) {
            await new Transaction({
                type: 'Income',
                category: 'Room Rent',
                amount: encrypt(String(Number(p.amount))),
                description: encrypt(`Payment (${pMode}) - ${booking.guestDetails?.firstName || ''} ${booking.guestDetails?.lastName || ''} - Ref #${booking._id.toString().slice(-8)}`.trim()),
                paymentMode: pMode,
                recordedBy: req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : 'SuperAdmin',
                approved: pMode !== 'OTA',
                date: p.timestamp,
                booking: booking._id,
                paymentId: p._id
            }).save();
        }

        const updatedBooking = await Booking.findById(booking._id)
            .populate('roomCategory')
            .populate('roomUnit');

        const io = req.app.get('socketio');
        if (io) { io.emit('booking_updated', updatedBooking); io.emit('finance_updated', { bookingId: booking._id }); }

        res.json(updatedBooking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// DELETE: Remove Payment Entry
router.delete('/:id/payment/:paymentIndex', protect, canManagePayments, async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });

        const idx = parseInt(req.params.paymentIndex, 10);
        if (isNaN(idx) || !booking.financials.paymentHistory[idx]) {
            return res.status(404).json({ message: 'Payment record not found' });
        }

        const oldPay = booking.financials.paymentHistory[idx];
        const problem = paymentDaysProblem(req.staffGrant, booking, [oldPay.timestamp]);
        if (problem) return res.status(403).json({ message: problem });
        const oldText = payText(oldPay);

        // Void the matching finance entry too, otherwise the money stays in Finance Audit
        const removedTx = await findTxForPayment(booking, booking.financials.paymentHistory[idx]);
        booking.financials.paymentHistory.splice(idx, 1);
        if (removedTx) {
            removedTx.isVoided = true;
            removedTx.voidReason = 'Payment entry deleted from booking';
            await removedTx.save();
        }

        // Recalculate
        const totalPaid = booking.financials.paymentHistory.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        booking.financials.amountPaid = totalPaid;
        booking.financials.balance = Math.max(0, (booking.financials.totalAmount || 0) - totalPaid);

        await booking.save();
        if (req.staffGrant) await logStaffEdit(req.user, { action: 'Payment deleted', subject: guestName(booking), day: istYmd(oldPay.timestamp), booking: booking._id, details: oldText });

        const updatedBooking = await Booking.findById(booking._id)
            .populate('roomCategory')
            .populate('roomUnit');

        const io = req.app.get('socketio');
        if (io) io.emit('booking_updated', updatedBooking);

        res.json(updatedBooking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// Get all bookings (Admin)
router.get('/', protect, admin, async (req, res) => {
    try {
        const bookings = await Booking.find().populate('roomCategory').populate('roomUnit').sort({ createdAt: -1 });
        res.json(bookings);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Get user's bookings (Mobile/Web)
router.get('/my-bookings', protect, async (req, res) => {
    try {
        const bookings = await Booking.find({ user: req.user._id })
            .populate('roomCategory')
            .populate('roomUnit')
            .sort({ createdAt: -1 });
        res.json(bookings);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// PHONEPE SDK: Create Payment Link
// The amount is always the booking's balance, worked out on the server. Whatever amount
// the browser sends is ignored, so a guest cannot start a ₹1 payment for a ₹5,000 stay.
router.post('/phonepe-pay', async (req, res) => {
    try {
        const { bookingId } = req.body;
        if (!mongoose.Types.ObjectId.isValid(String(bookingId || ''))) {
            return res.status(400).json({ message: "Invalid booking" });
        }
        if (!phonepeClient) {
            return res.status(503).json({ success: false, message: "Online payment is not available right now. Please pay at the hotel." });
        }
        const booking = await Booking.findById(bookingId);
        if (!booking) {
            return res.status(404).json({ message: "Booking not found" });
        }
        if (booking.status === 'Cancelled') {
            return res.status(400).json({ message: "This booking is cancelled" });
        }

        const amount = Math.round((Number(booking.financials.balance) || 0) * 100) / 100;
        if (amount <= 0) {
            return res.status(400).json({ message: "Nothing to pay on this booking" });
        }

        const merchantOrderId = `OMO_${bookingId}_${Date.now()}`;
        const amountInPaise = Math.round(amount * 100);
        const redirectUrl = `${process.env.BACKEND_URL || 'http://localhost:8000'}/api/bookings/phonepe-redirect?bookingId=${bookingId}&merchantOrderId=${merchantOrderId}`;

        const request = StandardCheckoutPayRequest.builder()
            .merchantOrderId(merchantOrderId)
            .amount(amountInPaise)
            .redirectUrl(redirectUrl)
            .build();

        console.log(`Initiating PhonePe payment for booking ${bookingId}, order ID: ${merchantOrderId}, amount: ₹${amount}`);

        const response = await phonepeClient.pay(request);

        if (response && response.redirectUrl) {
            booking.financials.phonepeOrders.push({ merchantOrderId, amount, state: 'PENDING' });
            booking.financials.paymentMode = 'Online (PhonePe - Pending)';
            await booking.save();

            res.json({
                success: true,
                redirectUrl: response.redirectUrl
            });
        } else {
            console.error("PhonePe payment initiation failed - no redirect URL");
            res.status(400).json({
                success: false,
                message: "Failed to obtain redirect URL from PhonePe SDK"
            });
        }
    } catch (err) {
        console.error("PhonePe Pay SDK Error:", err.message);
        res.status(500).json({
            success: false,
            message: "Failed to start the PhonePe payment"
        });
    }
});

// PHONEPE SDK: Verify and Redirect
// Credits the booking only when PhonePe itself says this booking's own order is COMPLETED
// for the full amount fixed at the start. Each order is credited once, even if the page
// is opened again.
const handlePhonePeRedirect = async (req, res) => {
    const front = process.env.FRONTEND_URL || 'http://localhost:5173';
    try {
        const bookingId = String(req.query.bookingId || '');
        const merchantOrderId = String(req.query.merchantOrderId || '');

        if (!mongoose.Types.ObjectId.isValid(bookingId)) {
            return res.redirect(`${front}/my-bookings?payment=notfound`);
        }
        const booking = await Booking.findById(bookingId).select('+publicToken');
        if (!booking) {
            return res.redirect(`${front}/my-bookings?payment=notfound`);
        }
        // Website bookings go back to their own confirmation page (works without signing in).
        const done = st => booking.publicToken
            ? `${front}/booking/confirmed?id=${booking._id}&t=${booking.publicToken}&paymentStatus=${st}`
            : `${front}/my-bookings?paymentStatus=${st}`;

        const order = (booking.financials.phonepeOrders || []).find(o => o.merchantOrderId === merchantOrderId);
        if (!order || !phonepeClient) {
            return res.redirect(done('failed'));
        }
        if (order.credited) {
            return res.redirect(done('success'));
        }

        const response = await phonepeClient.getOrderStatus(merchantOrderId);
        const state = response && response.state;
        const paidPaise = Number(response && response.amount) || 0;
        const expectedPaise = Math.round(order.amount * 100);
        console.log(`PhonePe order ${merchantOrderId} state: ${state}, amount: ${paidPaise} paise (expected ${expectedPaise})`);

        if (state === 'COMPLETED' && paidPaise === expectedPaise) {
            // Mark the order credited in the same step that checks it, so two
            // redirects arriving together cannot both credit it.
            const claimed = await Booking.findOneAndUpdate(
                { _id: booking._id, 'financials.phonepeOrders': { $elemMatch: { merchantOrderId, credited: false } } },
                { $set: { 'financials.phonepeOrders.$.credited': true, 'financials.phonepeOrders.$.state': 'COMPLETED' } },
                { new: true }
            );
            if (!claimed) {
                return res.redirect(done('success'));
            }

            const amountPaid = paidPaise / 100;
            claimed.financials.paymentHistory.push({
                amount: amountPaid,
                mode: 'Online',
                staff: 'System',
                note: `PhonePe order ${merchantOrderId}`,
                timestamp: new Date()
            });
            const added = claimed.financials.paymentHistory[claimed.financials.paymentHistory.length - 1];
            const totalPaid = claimed.financials.paymentHistory.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
            claimed.financials.amountPaid = totalPaid;
            claimed.financials.balance = Math.max(0, (claimed.financials.totalAmount || 0) - totalPaid);
            claimed.financials.paymentMode = 'Online (PhonePe)';
            if (claimed.status === 'Pending') claimed.status = 'Confirmed';
            await claimed.save();

            // Same Finance entry as a staff-added online payment, linked to the payment line.
            const guest = `${claimed.guestDetails?.firstName || ''} ${claimed.guestDetails?.lastName || ''}`.trim();
            await new Transaction({
                type: 'Income',
                category: 'Room Rent',
                amount: encrypt(amountPaid.toString()),
                description: encrypt(`Website Payment (PhonePe) - ${guest} - Ref #${claimed._id.toString().slice(-8)}`),
                paymentMode: 'Online',
                recordedBy: 'System',
                approved: true,
                date: added.timestamp,
                booking: claimed._id,
                paymentId: added._id
            }).save();

            try {
                await sendBookingNotification(claimed._id);
            } catch (nErr) {
                console.warn('Notification failed during PhonePe SDK redirect', nErr.message);
            }

            return res.redirect(done('success'));
        }

        if (state === 'FAILED' || (state === 'COMPLETED' && paidPaise !== expectedPaise)) {
            await Booking.updateOne(
                { _id: booking._id, 'financials.phonepeOrders.merchantOrderId': merchantOrderId },
                { $set: { 'financials.phonepeOrders.$.state': 'FAILED', 'financials.paymentMode': 'Online (PhonePe - Failed)' } }
            );
            return res.redirect(done('failed'));
        }

        // Still PENDING at PhonePe: nothing is credited yet.
        return res.redirect(done('pending'));
    } catch (err) {
        console.error("PhonePe SDK Redirect Handler Error:", err.message);
        return res.redirect(`${front}/my-bookings?paymentStatus=error`);
    }
};

router.get('/phonepe-redirect', handlePhonePeRedirect);
router.post('/phonepe-redirect', handlePhonePeRedirect);

const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Sends the "New Booking Alert" email to the hotel once per booking.
async function sendBookingNotification(bookingId) {
    // Claim first, so the same booking never sends the alert twice.
    const booking = await Booking.findOneAndUpdate(
        { _id: bookingId, adminNotifiedAt: null },
        { $set: { adminNotifiedAt: new Date() } },
        { new: true }
    ).populate('roomCategory');
    if (!booking) return false;

    const { guestDetails, checkInDate, checkOutDate, financials } = booking;
    const guestName = escapeHtml(`${guestDetails?.firstName || ''} ${guestDetails?.lastName || ''}`.trim());

    await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: process.env.ADMIN_EMAIL,
        subject: `New Booking Alert: ${guestName}`,
        html: `
            <div style="font-family: sans-serif; max-width: 600px; border: 1px solid #eee; padding: 20px;">
                <h2 style="color: #0A192F;">New Reservation Received</h2>
                <p><strong>Guest:</strong> ${guestName}</p>
                <p><strong>Room:</strong> ${escapeHtml(booking.roomCategory?.title)}</p>
                <p><strong>Dates:</strong> ${new Date(checkInDate).toLocaleDateString()} to ${new Date(checkOutDate).toLocaleDateString()}</p>
                <p><strong>Total Amount:</strong> ₹${Number(financials?.totalAmount) || 0}</p>
                <p><strong>Paid online:</strong> ₹${Number(financials?.amountPaid) || 0}</p>
                <p><strong>Source:</strong> Website</p>
                <hr/>
                <p style="font-size: 12px; color: #888;">Manage this booking in your Admin Dashboard.</p>
            </div>
        `
    });
    return true;
}

// POST: Notify Admin (called by the website after a "pay at hotel" booking).
// Public, so it only works for a website booking made in the last hour, and only once.
router.post('/:id/notify', async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
            return res.status(404).json({ message: 'Booking not found' });
        }
        const booking = await Booking.findById(req.params.id).select('source createdAt adminNotifiedAt');
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        const recent = booking.createdAt && (Date.now() - new Date(booking.createdAt).getTime()) < 60 * 60 * 1000;
        if (booking.source !== 'Website' || !recent) {
            return res.status(400).json({ message: 'Notification not allowed for this booking' });
        }
        if (booking.adminNotifiedAt) {
            return res.json({ success: true, message: 'Already notified' });
        }

        await sendBookingNotification(booking._id);
        res.json({ success: true, message: 'Notifications sent' });
    } catch (err) {
        console.error('Notification Error:', err);
        res.status(500).json({ message: 'Failed to send notifications' });
    }
});

// POST: Extend Booking
router.post('/:id/extend', protect, async (req, res) => {
    try {
        const { newCheckOutDate, additionalAmount } = req.body;
        const booking = await Booking.findById(req.params.id);
        
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        const isStaff = ['admin', 'superadmin'].includes(req.user.role);
        if (!isStaff && String(booking.user) !== String(req.user._id)) {
            return res.status(403).json({ message: 'You can only extend your own booking' });
        }

        // Update booking details
        booking.checkOutDate = new Date(newCheckOutDate);
        booking.checkoutOverdue = false;
        booking.financials.totalAmount += Number(additionalAmount);
        booking.financials.balance = booking.financials.totalAmount - booking.financials.amountPaid;

        await booking.save();
        
        req.app.get('socketio').emit('booking_updated', { type: 'extension', bookingId: booking._id });
        res.json(booking);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// POST: move a booking that has no room number yet to another room type (fixes overbooked nights)
router.post('/:id/change-type', protect, admin, async (req, res) => {
    try {
        const { roomCategory, force } = req.body;
        const booking = await Booking.findById(req.params.id);
        if (!booking) return res.status(404).json({ message: 'Booking not found' });
        if (!['Pending', 'Confirmed'].includes(booking.status) || booking.roomUnit) {
            return res.status(400).json({ message: 'Only bookings not checked in yet (no room number) can change room type. For a guest in house, use Move room.' });
        }
        const target = await Room.findById(roomCategory);
        if (!target || target.isActive === false) return res.status(400).json({ message: 'Choose a valid room type' });
        const fromId = String(booking.roomCategory);
        if (fromId === String(target._id)) return res.status(400).json({ message: 'Booking is already in this room type' });
        const from = await Room.findById(fromId);

        const ymd = d => new Date(d).toISOString().slice(0, 10);
        const nights = [];
        for (let t = Date.parse(ymd(booking.checkInDate) + 'T00:00:00Z'); t < Date.parse(ymd(booking.checkOutDate) + 'T00:00:00Z'); t += 86400000) nights.push(new Date(t).toISOString().slice(0, 10));
        const units = await RoomUnit.countDocuments({ category: target._id, roomNumber: { $not: /^test/i } });
        const full = [];
        for (const n of nights) {
            const used = await Booking.countDocuments({
                roomCategory: target._id, status: { $in: ['Pending', 'Confirmed', 'Checked-In'] },
                checkInDate: { $lte: new Date(n + 'T23:59:59.999Z') }, checkOutDate: { $gt: new Date(n + 'T00:00:00.000Z') }
            });
            const di = await DailyInventory.findOne({ roomCategory: target._id, date: new Date(n + 'T00:00:00.000Z') }).select('blockedCount').lean();
            if (used + (di?.blockedCount || 0) >= units) full.push(n);
        }
        if (full.length && !force) return res.status(409).json({ message: `${target.title} is full on ${full.join(', ')}`, requiresForce: true });

        booking.roomCategory = target._id;
        booking.editLog = booking.editLog || [];
        booking.editLog.push({ by: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email, role: req.user.role, at: new Date(),
            changes: `Room type: ${from ? from.title : 'old type'} → ${target.title}` });
        await booking.save();

        // keep the Inventory Calendar's manual counts in step
        for (const n of nights) {
            const day = new Date(n + 'T00:00:00.000Z');
            await DailyInventory.updateOne({ roomCategory: fromId, date: day, bookingsCount: { $gt: 0 } }, { $inc: { bookingsCount: -1 } });
            await DailyInventory.updateOne({ roomCategory: target._id, date: day, bookingsCount: { $gt: 0 } }, { $inc: { bookingsCount: 1 } });
        }
        const io = req.app.get('socketio');
        if (io) { io.emit('inventory_updated', {}); io.emit('booking_updated', { type: 'change-type', id: booking._id }); }
        res.json({ message: `Moved to ${target.title}`, booking });
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

module.exports = router;
module.exports.createGroupBooking = createGroupBooking;

