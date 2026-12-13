// Turns parsed OTA emails into front desk bookings, cancellations and guest reviews.
const Booking = require('../models/Booking');
const Room = require('../models/Room');
const MailLink = require('../models/MailLink');
const OtaEmail = require('../models/OtaEmail');
const { parseOtaEmail, kindFromSubject, splitName } = require('./otaParsers');
const { saveReview, reviewAge } = require('./reviews');

const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const istDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const atNoonIST = ymd => new Date(`${ymd}T12:00:00+05:30`);
const addDays = (ymd, n) => new Date(new Date(`${ymd}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const SOURCE = { MakeMyTrip: 'MakeMyTrip', Goibibo: 'Goibibo', 'Booking.com': 'Booking.com', Agoda: 'Agoda', Airbnb: 'Airbnb' };
const SAME_PLATFORM = { MakeMyTrip: ['MakeMyTrip', 'Goibibo', 'OTA'], Goibibo: ['Goibibo', 'MakeMyTrip', 'OTA'], 'Booking.com': ['Booking.com', 'OTA'], Agoda: ['Agoda', 'OTA'], Airbnb: ['Airbnb', 'OTA'] };
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PLACEHOLDER_PHONE = 'Not given';

// OTA room name → hotel room type. Saved choices win; otherwise a sensible default.
async function roomFor(text) {
    const rooms = await Room.find().select('title');
    const byName = n => rooms.find(r => (r.title || '').toLowerCase() === n.toLowerCase());
    const link = await MailLink.findOne().select('roomMap');
    const key = String(text || '').trim().toLowerCase();
    const saved = (link?.roomMap || []).find(m => m.text === key);
    if (saved && rooms.some(r => String(r._id) === String(saved.category))) return { id: saved.category, mapped: true };
    const guess = /balcony/i.test(text) ? byName('Balcony Deluxe Room') : /super\b|super deluxe/i.test(text) ? byName('Super Deluxe Room') : byName('Double Deluxe Room');
    return { id: (guess || rooms[0])?._id, mapped: false };
}

// A booking staff typed in by hand for the same stay (staff often save OTA guests as Walk-in, names spelled differently)
const HAND_SOURCES = p => [...(SAME_PLATFORM[p.platform] || [p.platform]), 'Walk-in', 'Offline', 'Other'];
async function findHandEntered(p, excludeId) {
    if (!p.checkIn) return null;
    const base = { source: { $in: HAND_SOURCES(p) }, otaReferenceId: { $in: ['', null] }, 'otaImport.importedAt': null, status: { $ne: 'Cancelled' },
        checkInDate: { $gte: atNoonIST(addDays(p.checkIn, -1)), $lte: atNoonIST(addDays(p.checkIn, 1)) } };
    if (excludeId) base._id = { $ne: excludeId };
    const first = String(p.guestName || '').split(/\s+/)[0].replace(/[^A-Za-z]/g, '');
    if (first.length >= 3) {
        const byName = await Booking.findOne({ ...base, 'guestDetails.firstName': new RegExp('^\\W*' + esc(first.slice(0, 4)), 'i') });
        if (byName) return byName;
    }
    // Same platform, same check-in and checkout day, and only one such booking
    const co = p.checkOut || addDays(p.checkIn, p.nights || 1);
    const same = await Booking.find({ ...base, source: { $in: SAME_PLATFORM[p.platform] || [p.platform] },
        checkInDate: { $gte: atNoonIST(addDays(p.checkIn, 0)).getTime() - 13 * 3600000, $lte: atNoonIST(p.checkIn).getTime() + 12 * 3600000 } }).limit(3);
    const sameOut = same.filter(b => istDay(b.checkOutDate) === co);
    return sameOut.length === 1 ? sameOut[0] : null;
}
const linkHand = async (hand, p, email) => {
    hand.otaReferenceId = p.otaRef;
    hand.set('otaImport', { email: email._id, prepaid: !!p.prepaid, paymentNote: p.paymentNote || '', guestPaid: p.guestPaid || 0, hotelGets: p.hotelGets || 0, roomTypeText: p.roomType || '', importedAt: new Date(), linked: true });
    await hand.save();
};

async function importBooking(p, email, io) {
    const today = istToday();
    let b = await Booking.findOne({ otaReferenceId: p.otaRef });

    if (p.action === 'cancel') {
        if (!b) return { result: 'cancel: not in front desk' };
        if (['Pending', 'Confirmed'].includes(b.status)) {
            b.status = 'Cancelled';
            b.set('otaImport.cancelledAt', email.date || new Date());
            await b.save();
            if (io) io.emit('booking_updated', { type: 'ota-cancel', bookingId: b._id });
            return { result: 'cancelled', booking: b._id };
        }
        return { result: `cancel ignored: booking is ${b.status}`, booking: b._id };
    }

    if (p.action === 'modify') {
        if (!b) return { result: 'modify: not in front desk' };
        b.otaImport.needsDetails = true;
        b.otaImport.note = 'Booking.com says this booking was changed: check the extranet for new dates/room.';
        await b.save();
        if (io) io.emit('booking_updated', { type: 'ota-modify', bookingId: b._id });
        return { result: 'flagged modified', booking: b._id };
    }

    // New booking
    const lastDay = p.checkOut || p.checkIn;
    if (!lastDay || lastDay < today) return { result: 'past booking, skipped' };
    const untouched = x => x && x.otaImport?.importedAt && !x.otaImport.linked && ['Pending', 'Confirmed'].includes(x.status) && !x.roomUnit && !(x.financials?.paymentHistory || []).length;
    if (b) {
        if (!untouched(b)) return { result: 'already in front desk', booking: b._id };
        // Imported earlier: a hand-entered booking for the same stay wins
        const hand = await findHandEntered(p, b._id);
        if (hand) {
            b.status = 'Cancelled';
            b.otaReferenceId = `${p.otaRef} (dup)`;
            b.set('otaImport.note', `Duplicate: staff already entered this stay (${hand.guestDetails.firstName} ${hand.guestDetails.lastName}). Kept that booking.`);
            await b.save();
            await linkHand(hand, p, email);
            return { result: 'linked to hand-entered booking', booking: hand._id };
        }
        if (p.checkIn < today && b.createdAt && istDay(b.createdAt) >= p.checkIn) {
            b.status = 'Cancelled';
            b.set('otaImport.note', 'Not imported: this stay had already started before the booking email was linked.');
            await b.save();
            return { result: 'started before link, cancelled import', booking: b._id };
        }
        // Refresh details from the email (name, room name, guests)
        if (p.guestName) { const n = splitName(p.guestName); b.guestDetails.firstName = n.firstName; b.guestDetails.lastName = n.lastName; }
        if (p.roomType) b.set('otaImport.roomTypeText', p.roomType);
        if (p.adults) b.guestDetails.adults = p.adults;
        if (p.children) b.guestDetails.children = p.children;
        if (!b.otaImport.roomMapped && p.roomType) { const r = await roomFor(p.roomType); if (r.id) { b.roomCategory = r.id; b.set('otaImport.roomMapped', r.mapped); } }
        await b.save();
        return { result: 'already in front desk', booking: b._id };
    }

    const hand = await findHandEntered(p);
    if (hand) { await linkHand(hand, p, email); return { result: 'linked to hand-entered booking', booking: hand._id }; }
    // Stay already started and nobody entered it: the email reached us late (e.g. first read). Import only if it starts today or later,
    // or the email itself is less than a day old.
    if (p.checkIn < today && (Date.now() - new Date(email.date).getTime()) > 24 * 3600000) return { result: 'stay already started, skipped' };

    const checkOut = p.checkOut || addDays(p.checkIn, p.nights || 1);
    const nights = Math.max(1, Math.round((new Date(checkOut) - new Date(p.checkIn)) / 86400000));
    const room = await roomFor(p.roomType);
    if (!room.id) return { result: 'no room types in the system' };
    const total = Math.round(Number(p.prepaid ? (p.hotelGets || p.guestPaid) : (p.guestPaid || 0)) || 0);
    const name = splitName(p.guestName || `${p.platform} guest`);
    b = await Booking.create({
        guestDetails: { ...name, phone: PLACEHOLDER_PHONE, adults: p.adults || 1, children: p.children || 0,
            specialRequests: [p.meal && p.meal !== 'Room Only' ? `Meal: ${p.meal}` : '', p.hourly ? 'Hourly booking' : ''].filter(Boolean).join(' · ') },
        roomCategory: room.id, roomUnit: null,
        checkInDate: atNoonIST(p.checkIn), checkOutDate: atNoonIST(checkOut),
        status: 'Confirmed', source: SOURCE[p.platform] || 'OTA', otaPlatform: p.platform, otaReferenceId: p.otaRef,
        bookingType: p.checkIn > today ? 'Advance' : 'Immediate', numberOfRooms: p.rooms || 1,
        roomPlan: /breakfast/i.test(p.meal || '') ? 'CP' : 'EP',
        financials: { roomTariff: Math.round(total / nights), totalAmount: total, amountPaid: 0, balance: total, paymentMode: 'Pending' },
        otaImport: {
            email: email._id, prepaid: !!p.prepaid, paymentNote: p.paymentNote || '', guestPaid: p.guestPaid || 0, hotelGets: p.hotelGets || 0,
            roomTypeText: p.roomType || '', roomMapped: room.mapped, needsDetails: !!p.partial, hourly: !!p.hourly,
            note: p.partial ? 'Booking.com email has no guest details: open the extranet for name, nights, room and price.' : '', importedAt: new Date()
        }
    });
    if (io) {
        io.emit('booking_updated', { type: 'ota-import', bookingId: b._id });
        io.emit('ota_booking', { id: b._id, platform: p.platform, guestName: p.guestName, checkIn: p.checkIn });
    }
    return { result: 'imported', booking: b._id };
}

// Booking.com guest message: full name + dates for a booking we only knew by number
async function fillDetails(p, email, io) {
    const b = await Booking.findOne({ otaReferenceId: p.otaRef });
    if (!b) {
        if (!p.checkIn || (p.checkOut || p.checkIn) < istToday()) return { result: 'details: past/unknown booking' };
        return importBooking({ ...p, type: 'booking', action: 'new', prepaid: false, partial: false }, email, io);
    }
    if (!['Pending', 'Confirmed', 'Checked-In'].includes(b.status)) return { result: `details ignored: ${b.status}`, booking: b._id };
    if (b.otaImport?.needsDetails || /guest$/i.test(`${b.guestDetails.firstName} ${b.guestDetails.lastName}`.trim()) || b.guestDetails.lastName === 'Guest') {
        const n = splitName(p.guestName);
        if (p.guestName) { b.guestDetails.firstName = n.firstName; b.guestDetails.lastName = n.lastName; }
        if (p.checkIn) b.checkInDate = atNoonIST(p.checkIn);
        if (p.checkOut) b.checkOutDate = atNoonIST(p.checkOut);
        if (p.adults) b.guestDetails.adults = p.adults;
        if (p.rooms) b.numberOfRooms = p.rooms;
        b.otaImport.needsDetails = false;
        b.otaImport.note = 'Name and dates from Booking.com guest message. Check room type and price in the extranet.';
    }
    if (p.message) b.otaImport.lastMessage = p.message;
    await b.save();
    if (io) io.emit('booking_updated', { type: 'ota-details', bookingId: b._id });
    return { result: 'details filled', booking: b._id };
}

async function processEmail(email, io, { backfill = false, quiet = false } = {}) {
    const p = parseOtaEmail(email);
    let out = { result: 'not a booking or review email' };
    if (p) {
        if (p.type === 'booking') out = await importBooking(p, email, io);
        else if (p.type === 'details') out = await fillDetails(p, email, io);
        else if (p.type === 'cancelRequest') {
            const b = await Booking.findOne({ otaReferenceId: p.otaRef });
            if (b) { b.set('otaImport.cancelRequested', true); b.set('otaImport.note', 'Guest asked Booking.com for a free cancellation: reply in the extranet within 12 hours.'); await b.save(); }
            out = { result: b ? 'cancel request flagged' : 'cancel request: booking not in front desk' };
        } else if (p.type === 'review') {
            const age = reviewAge(p.reviewDate || email.date);
            const rev = await saveReview({
                platform: p.platform, otaRef: p.otaRef || '', guestName: p.guestName || '', rating: p.rating, outOf: p.outOf,
                title: p.title || '', text: p.text || '', reviewDate: p.reviewDate || email.date, sourceEmail: String(email._id),
                complaint: !!p.complaint, stayDates: p.stayDates || '', needsCheck: !!p.needsCheck
            }, io, { quiet: age.quiet || quiet, oldNote: age.oldNote || '' });
            out = { result: rev.negative ? 'negative review saved' : rev.needsCheck ? 'review to check saved' : 'review saved', review: rev._id };
        } else out = { result: p.type };
    }
    email.kind = kindFromSubject(email.platform, email.subject);
    email.processed = true;
    email.result = out;
    email.error = '';
    await email.save();
    return out;
}

// Go through saved emails not yet processed, oldest first (new booking before its cancellation)
let busy = false;
async function processPending(io, { backfill = false, all = false } = {}) {
    if (busy) return { skipped: 'busy' };
    busy = true;
    const tally = {};
    try {
        const q = all ? {} : { processed: { $ne: true } };
        const ids = await OtaEmail.find(q).select('_id date').sort({ date: 1 }).allowDiskUse(true).lean();
        for (const { _id } of ids) {
            const e = await OtaEmail.findById(_id);
            try { const r = await processEmail(e, io, { backfill }); tally[r.result] = (tally[r.result] || 0) + 1; }
            catch (err) { e.error = err.message.slice(0, 300); e.processed = true; await e.save(); tally.error = (tally.error || 0) + 1; }
        }
    } finally { busy = false; }
    return tally;
}

// Emails already read before review notices from every platform were understood: read the recent ones again,
// review notices only. Quiet: they show in Guest Reviews without one alarm email each.
const MISSED = ['not a booking or review email', 'review', 'other'];
async function reprocessMissedReviews(io, { days = 45 } = {}) {
    const since = new Date(Date.now() - Math.min(Number(days) || 45, 90) * 86400000);
    const list = await OtaEmail.find({ date: { $gte: since }, processed: true, 'result.result': { $in: MISSED } }).sort({ date: 1 }).allowDiskUse(true);
    const tally = { checked: 0, reviews: 0, negative: 0, toCheck: 0 };
    for (const e of list) {
        // Only emails whose subject talks about a review, rating, feedback or a stay complaint
        if (!/review|rating|rated|feedback|stay issues/i.test(e.subject || '')) continue;
        tally.checked++;
        try {
            const r = await processEmail(e, io, { quiet: true });
            if (r.review) { tally.reviews++; if (r.result === 'negative review saved') tally.negative++; if (r.result === 'review to check saved') tally.toCheck++; }
        } catch (err) { e.error = err.message.slice(0, 300); await e.save(); }
    }
    return tally;
}

module.exports = { reprocessMissedReviews, processEmail, processPending, importBooking, roomFor, PLACEHOLDER_PHONE };
