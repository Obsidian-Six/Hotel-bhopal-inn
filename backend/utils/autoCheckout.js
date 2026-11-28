// Auto checkout for in-house guests whose checkout time has passed.
// Checkout time (India time): 10:00 AM on the checkout date; 9:00 PM when check-in and checkout are the same day.
// Guests with money still due are NOT checked out; they are flagged as "checkout overdue" for the desk.
const Booking = require('../models/Booking');
const RoomUnit = require('../models/RoomUnit');

const TZ = 'Asia/Kolkata';
const istDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD

const checkoutDueAt = (booking) => {
    if (!booking.checkInDate || !booking.checkOutDate) return null;
    const cin = istDay(booking.checkInDate);
    const cout = istDay(booking.checkOutDate);
    const hour = cin === cout ? '21' : '10';
    return new Date(`${cout}T${hour}:00:00+05:30`);
};

const runAutoCheckout = async (io, now = new Date()) => {
    const result = { checkedOut: [], overdue: [], cleared: 0 };
    const inHouse = await Booking.find({ status: 'Checked-In' });
    for (const b of inHouse) {
        const due = checkoutDueAt(b);
        if (!due) continue;
        if (now < due) {
            if (b.checkoutOverdue) { b.checkoutOverdue = false; await b.save(); result.cleared++; }
            continue;
        }
        const balance = Number(b.financials?.balance) || 0;
        if (balance > 0.5) {
            if (!b.checkoutOverdue) {
                b.checkoutOverdue = true;
                await b.save();
                if (io) io.emit('booking_updated', { type: 'checkout-overdue', bookingId: b._id });
            }
            result.overdue.push(String(b._id));
            continue;
        }
        b.status = 'Checked-Out';
        b.actualCheckOutTime = now;
        b.autoCheckedOut = true;
        b.checkoutOverdue = false;
        b.roomInspection = { ...(b.roomInspection ? b.roomInspection.toObject() : {}), inspected: false, pending: true };
        await b.save();
        if (b.roomUnit) {
            // Only mark dirty if no other in-house guest is in that room now
            const other = await Booking.findOne({ _id: { $ne: b._id }, roomUnit: b.roomUnit, status: 'Checked-In' });
            if (!other) await RoomUnit.findByIdAndUpdate(b.roomUnit, { status: 'Dirty' });
        }
        if (io) {
            io.emit('booking_updated', { type: 'check-out', bookingId: b._id, auto: true });
            if (b.roomUnit) io.emit('room_updated', { roomUnit: b.roomUnit, status: 'Dirty' });
        }
        result.checkedOut.push(String(b._id));
    }
    return result;
};

const startAutoCheckout = (app) => {
    const tick = async () => {
        try {
            const r = await runAutoCheckout(app.get('socketio'));
            if (r.checkedOut.length || r.overdue.length) console.log(`[auto-checkout] checked out ${r.checkedOut.length}, overdue with balance ${r.overdue.length}`);
        } catch (e) { console.error('[auto-checkout] error', e.message); }
    };
    setTimeout(tick, 30 * 1000);
    setInterval(tick, 5 * 60 * 1000);
};

module.exports = { runAutoCheckout, startAutoCheckout, checkoutDueAt, istDay };
