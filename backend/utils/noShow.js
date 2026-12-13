// Booking.com no-shows: a Booking.com booking whose guest never checked in.
// The front desk highlights them once the check-in day has started. When the automatic rule is on
// (NO_SHOW_AUTO=on), a booking still not checked in NO_SHOW_HOURS hours (default 40) after the start of
// its check-in day (midnight, India time) is closed as Cancelled with a "No-show" mark. Nothing is deleted:
// the booking stays in Past bookings for records and Booking.com reconciliation.
const Booking = require('../models/Booking');

const TZ = 'Asia/Kolkata';
const istDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD
const NOT_ARRIVED = ['Pending', 'Confirmed'];

const isBookingCom = b => b && (b.source === 'Booking.com' || /booking\.com/i.test(b.otaPlatform || ''));

const noShowHours = () => {
    const h = Number(process.env.NO_SHOW_HOURS);
    return Number.isFinite(h) && h > 0 ? h : 40;
};

// When the automatic rule would close this booking: start of check-in day (IST) + hours
const noShowDueAt = (b, hours = noShowHours()) => {
    if (!b || !b.checkInDate) return null;
    const start = new Date(`${istDay(b.checkInDate)}T00:00:00+05:30`);
    return new Date(start.getTime() + hours * 3600000);
};

const markNoShow = (b, { by = 'System', auto = false, now = new Date() } = {}) => {
    const previousStatus = b.status;
    b.status = 'Cancelled';
    b.noShow = { marked: true, auto, by, at: now, previousStatus };
    const note = `No-show: guest did not arrive. ${auto ? 'Closed automatically' : `Marked by ${by}`} on ${now.toLocaleString('en-IN', { timeZone: TZ })}.`;
    b.editLog = b.editLog || [];
    b.editLog.push({ by, role: auto ? 'System' : 'Staff', at: now, changes: note });
    return b;
};

const runAutoNoShow = async (io, now = new Date()) => {
    const hours = noShowHours();
    // Only bookings whose check-in was at least `hours` ago can be due; look back 30 days at most.
    const candidates = await Booking.find({
        status: { $in: NOT_ARRIVED },
        $or: [{ source: 'Booking.com' }, { otaPlatform: /booking\.com/i }],
        checkInDate: { $gte: new Date(now.getTime() - 30 * 86400000), $lte: now }
    });
    const closed = [];
    for (const b of candidates) {
        if (!isBookingCom(b) || !NOT_ARRIVED.includes(b.status) || b.actualCheckInTime) continue;
        const due = noShowDueAt(b, hours);
        if (!due || now < due) continue;
        markNoShow(b, { by: 'System', auto: true, now });
        await b.save();
        if (io) io.emit('booking_updated', { type: 'no-show', bookingId: b._id, auto: true });
        closed.push(String(b._id));
    }
    return { closed };
};

const startAutoNoShow = (app) => {
    const tick = async () => {
        try {
            const r = await runAutoNoShow(app.get('socketio'));
            if (r.closed.length) console.log(`[auto-no-show] closed ${r.closed.length} Booking.com no-show(s)`);
        } catch (e) { console.error('[auto-no-show] error', e.message); }
    };
    setTimeout(tick, 60 * 1000);
    setInterval(tick, 15 * 60 * 1000);
};

module.exports = { isBookingCom, noShowDueAt, noShowHours, markNoShow, runAutoNoShow, startAutoNoShow, NOT_ARRIVED };
