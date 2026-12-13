// No-shows: a guest who never checked in. Staff close the booking with the No-show button: it becomes
// Cancelled with a "No-show" mark. Nothing is deleted: the booking stays in Past bookings for records and
// Booking.com reconciliation. (No automatic rule, by the owner's choice.)
const TZ = 'Asia/Kolkata';
const NOT_ARRIVED = ['Pending', 'Confirmed'];

const isBookingCom = b => b && (b.source === 'Booking.com' || /booking\.com/i.test(b.otaPlatform || ''));

const markNoShow = (b, { by = 'System', auto = false, now = new Date() } = {}) => {
    const previousStatus = b.status;
    b.status = 'Cancelled';
    b.noShow = { marked: true, auto, by, at: now, previousStatus };
    const note = `No-show: guest did not arrive. ${auto ? 'Closed automatically' : `Marked by ${by}`} on ${now.toLocaleString('en-IN', { timeZone: TZ })}.`;
    b.editLog = b.editLog || [];
    b.editLog.push({ by, role: auto ? 'System' : 'Staff', at: now, changes: note });
    return b;
};

module.exports = { isBookingCom, markNoShow, NOT_ARRIVED };
