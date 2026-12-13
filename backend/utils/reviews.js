// Decide if a review is negative, save it, link it to the booking, and raise the alarm.
// Age rule (see reviewAge): under 7 days old → alarm email; 7 to 45 days → open in the tab, no email; older → saved closed.
const nodemailer = require('nodemailer');
const GuestReview = require('../models/GuestReview');
const Booking = require('../models/Booking');
const MailLink = require('../models/MailLink');

const BAD_WORDS = ['dirty', 'unclean', 'not clean', 'smell', 'stink', 'cockroach', 'bed bug', 'bedbug', 'insect', 'rude', 'worst', 'pathetic',
    'horrible', 'terrible', 'disgusting', 'filthy', 'no hot water', 'no water', 'leak', 'broken', 'not working', 'noisy', 'unsafe',
    'cheat', 'fraud', 'overcharg', 'refund', 'misbehav', 'stain', 'hair on', 'never again', 'not recommend', "don't recommend", 'do not recommend',
    'waste of money', 'bad experience', 'poor service', 'very bad', 'gandi', 'ganda', 'bekar', 'bakwas'];

const judge = ({ rating, outOf, text, title, complaint }) => {
    const flags = [];
    if (complaint) flags.push('OTA complaint from guest');
    const r = Number(rating), o = Number(outOf) || 5;
    if (r > 0 && o > 0) {
        if (o === 10 ? r <= 6 : (r / o) <= 0.6) flags.push(`Low score ${r}/${o}`);
    }
    const s = `${title || ''} ${text || ''}`.toLowerCase();
    BAD_WORDS.forEach(w => { if (s.includes(w)) flags.push(`"${w}"`); });
    return { negative: flags.length > 0, flags: flags.slice(0, 8) };
};

const findBooking = async ({ otaRef, guestName, reviewDate }) => {
    if (otaRef) {
        const b = await Booking.findOne({ otaReferenceId: new RegExp(String(otaRef).replace(/[^A-Za-z0-9]/g, ''), 'i') }).sort({ checkInDate: -1 });
        if (b) return b;
    }
    if (guestName && guestName.trim().length >= 3) {
        const first = guestName.trim().split(/\s+/)[0].replace(/[^A-Za-z]/g, '');
        if (first.length >= 3) {
            const since = new Date((reviewDate ? new Date(reviewDate) : new Date()).getTime() - 60 * 86400000);
            return Booking.findOne({ 'guestDetails.firstName': new RegExp('^' + first, 'i'), checkOutDate: { $gte: since } }).sort({ checkOutDate: -1 });
        }
    }
    return null;
};

let transporter = null;
const mailer = () => {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) return null;
    if (!transporter) transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS } });
    return transporter;
};

// MakeMyTrip / Goibibo reviews can only be changed within 1 day of being posted, so their clock starts at the review time
const URGENT = ['MakeMyTrip', 'Goibibo'];
const isUrgent = platform => URGENT.includes(platform);
const dueFor = (platform, reviewDate) => {
    const from = isUrgent(platform) && reviewDate ? Math.min(new Date(reviewDate).getTime() || Date.now(), Date.now()) : Date.now();
    return new Date(from + 24 * 3600000);
};

const hoursLeftText = d => { const h = Math.max(0, Math.round((new Date(d) - Date.now()) / 3600000)); return h <= 1 ? 'the next hour' : `${h} hours`; };

const alertNegative = async (rev, io) => {
    if (io) io.emit('review_alert', { id: rev._id, platform: rev.platform, rating: rev.rating, outOf: rev.outOf, guestName: rev.guestName });
    try {
        const t = mailer();
        const link = await MailLink.findOne();
        const to = [process.env.REVIEW_ALERT_TO, link?.email].filter(Boolean).join(',');
        if (!t || !to) return;
        const b = rev.booking ? await Booking.findById(rev.booking).populate('roomUnit') : null;
        await t.sendMail({
            from: process.env.EMAIL_USER, to,
            subject: rev.needsCheck && !rev.negative
                ? `🟠 New ${rev.platform} review — open ${rev.platform} now and read it (can't be changed after ${hoursLeftText(rev.dueAt)})`
                : `🔴 Negative ${rev.platform} review${rev.rating ? ` (${rev.rating}/${rev.outOf})` : ''} — ${rev.guestName || 'guest'}: act within ${isUrgent(rev.platform) ? hoursLeftText(rev.dueAt) : '24 hours'}`,
            text: [
                `Platform: ${rev.platform}`, `Guest: ${rev.guestName || '—'}`, rev.rating ? `Score: ${rev.rating}/${rev.outOf}` : '',
                b ? `Booking: room ${b.roomUnit?.roomNumber || '—'}, ${new Date(b.checkInDate).toDateString()} → ${new Date(b.checkOutDate).toDateString()}, phone ${b.guestDetails?.phone || '—'}` : 'Booking: not matched',
                isUrgent(rev.platform) ? `MakeMyTrip reviews can only be changed within 1 day. Deadline: ${new Date(rev.dueAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })} IST.` : '',
                rev.flags.length ? `Why flagged: ${rev.flags.join(', ')}` : 'MakeMyTrip did not put the score or text in the email: log in to InGo-MMT (or the MMT app) and read it now.', '', rev.title || '', rev.text || '(no review text in the email)', '',
                'Open Hotel Bhopal Inn admin → Guest Reviews to call the guest and record what was done.'
            ].filter(x => x !== null).join('\n')
        });
    } catch (e) { console.error('[reviews] alert email failed', e.message); }
};

// data: { platform, otaRef, guestName, rating, outOf, title, text, reviewDate, sourceEmail, manual, addedBy }
// opts.quiet: save without alarm (old emails). opts.oldNote: close it with this note.
const saveReview = async (data, io, opts = {}) => {
    // Same review twice (e.g. two emails) → keep one
    const dupQ = { platform: data.platform, guestName: data.guestName || '', rating: data.rating ?? null };
    if (data.otaRef) dupQ.otaRef = data.otaRef;
    if (data.sourceEmail) { const byEmail = await GuestReview.findOne({ sourceEmail: data.sourceEmail }); if (byEmail) return byEmail; }
    const existing = await GuestReview.findOne({ ...dupQ, text: data.text || '' });
    if (existing) return existing;
    const { negative, flags } = judge(data);
    const needsCheck = !negative && !!data.needsCheck;
    const booking = await findBooking(data);
    const rev = await GuestReview.create({
        ...data, negative, needsCheck, flags, booking: booking ? booking._id : null,
        status: (negative || needsCheck) && !opts.oldNote ? 'Open' : 'Closed',
        actions: negative && opts.oldNote ? [{ step: 'Closed', note: opts.oldNote, by: 'System' }] : [],
        dueAt: dueFor(data.platform, data.reviewDate)
    });
    // MMT review notices with no score are alarmed too: there is only 1 day to act and we can't tell if it is bad
    const alarm = negative || (needsCheck && isUrgent(data.platform));
    // Even on a quiet catch-up, an MMT review still inside its 1-day window raises the alarm
    const stillChangeable = isUrgent(rev.platform) && rev.dueAt.getTime() > Date.now();
    if (alarm && rev.status === 'Open' && (!opts.quiet || stillChangeable)) await alertNegative(rev, io);
    else if (alarm && rev.status === 'Open' && io) io.emit('review_alert', { id: rev._id, platform: rev.platform, rating: rev.rating, outOf: rev.outOf, guestName: rev.guestName });
    else if (io) io.emit('review_new', { id: rev._id });
    return rev;
};

// How to treat a review by its age when the software first sees it
const reviewAge = (date) => {
    const days = (Date.now() - new Date(date || Date.now()).getTime()) / 86400000;
    if (days > 45) return { quiet: true, oldNote: 'Older than 45 days when the software first read it.' };
    if (days > 7) return { quiet: true };
    return {};
};

module.exports = { isUrgent, dueFor, reviewAge, judge, saveReview, findBooking, BAD_WORDS };
