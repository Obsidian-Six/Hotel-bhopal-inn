const express = require('express');
const router = express.Router();
const { protect, admin, staffOrIntegration } = require('../middleware/auth');
const GuestReview = require('../models/GuestReview');
const { saveReview } = require('../utils/reviews');

const STEPS = ['Called guest', 'Guest not reachable', 'Issue noted', 'Fixed', 'Replied on OTA', 'Closed', 'Reopened', 'Note'];

// Open negative reviews summary (also readable by the Daily Ops app key)
router.get('/summary', staffOrIntegration, async (req, res) => {
    const q = { negative: true, status: { $ne: 'Closed' } };
    const [count, open, toCheck] = await Promise.all([
        GuestReview.countDocuments(q),
        GuestReview.find(q).sort({ dueAt: 1 }).limit(20).select('platform guestName rating outOf status dueAt reviewDate flags'),
        GuestReview.countDocuments({ needsCheck: true, negative: false, status: { $ne: 'Closed' } })
    ]);
    const overdue = await GuestReview.countDocuments({ ...q, dueAt: { $lt: new Date() } });
    // MakeMyTrip/Goibibo reviews still inside their 1-day window (bad or not yet read)
    const mmt = await GuestReview.find({ platform: { $in: ['MakeMyTrip', 'Goibibo'] }, status: { $ne: 'Closed' }, $or: [{ negative: true }, { needsCheck: true }], dueAt: { $gt: new Date() } })
        .sort({ dueAt: 1 }).limit(10).select('platform guestName rating outOf dueAt needsCheck');
    res.json({ openNegative: count, overdue, toCheck, mmtUrgent: mmt.length, mmtItems: mmt, items: open });
});

// Where reviews come from and whether each source is working (shown at the top of Guest Reviews)
router.get('/sources', protect, admin, async (req, res) => {
    const MailLink = require('../models/MailLink');
    const OtaEmail = require('../models/OtaEmail');
    const { googleState } = require('../utils/googleReviews');
    const link = await MailLink.findOne().select('email enabled lastCheckAt lastOkAt lastError');
    const since = new Date(Date.now() - 30 * 86400000);
    const byPlatform = await GuestReview.aggregate([
        { $match: { reviewDate: { $gte: since } } },
        { $group: { _id: '$platform', total: { $sum: 1 }, negative: { $sum: { $cond: ['$negative', 1, 0] } }, last: { $max: '$reviewDate' } } }
    ]);
    const reviewEmails = await OtaEmail.countDocuments({ date: { $gte: since }, kind: 'review' });
    res.json({
        inbox: link ? { email: link.email, enabled: link.enabled, lastCheckAt: link.lastCheckAt, lastOkAt: link.lastOkAt, lastError: link.lastError } : null,
        google: { ...googleState, configured: !!(process.env.GOOGLE_PLACES_API_KEY && process.env.GOOGLE_PLACE_ID) },
        last30Days: byPlatform, reviewEmails
    });
});

// "Check now": Google + look back through the inbox for review notices, then read them
router.post('/rescan', protect, admin, async (req, res) => {
    const io = req.app.get('socketio');
    const days = Math.min(Math.max(Number(req.body?.days) || 30, 1), 60);
    const out = { google: null, inbox: null, read: null, errors: [] };
    try { out.google = await require('../utils/googleReviews').syncGoogleReviews(io, { quiet: true }); }
    catch (e) { out.errors.push(`Google: ${e.message}`); }
    try { out.inbox = await require('../utils/mailSync').scanReviewEmails({ days }); }
    catch (e) { out.errors.push(`Inbox: ${e.responseText || e.message}`); }
    try {
        const { processPending, reprocessMissedReviews } = require('../utils/otaImport');
        await processPending(io);
        out.read = await reprocessMissedReviews(io, { days });
    } catch (e) { out.errors.push(`Reading emails: ${e.message}`); }
    res.json(out);
});

router.get('/', protect, admin, async (req, res) => {
    const q = {};
    if (req.query.filter === 'open') { q.status = { $ne: 'Closed' }; q.$or = [{ negative: true }, { needsCheck: true }]; }
    else if (req.query.filter === 'negative') q.negative = true;
    else if (req.query.filter === 'positive') q.negative = false;
    if (req.query.platform) q.platform = req.query.platform;
    // Needs action: MakeMyTrip/Goibibo first (1-day limit), then the closest deadline
    let list = await GuestReview.find(q).sort(req.query.filter === 'open' ? { dueAt: 1 } : { reviewDate: -1 }).limit(Math.min(Number(req.query.limit) || 100, 300))
        .populate({ path: 'booking', select: 'guestDetails checkInDate checkOutDate roomUnit source otaReferenceId', populate: { path: 'roomUnit', select: 'roomNumber' } });
    if (req.query.filter === 'open') {
        const { isUrgent } = require('../utils/reviews');
        const live = r => isUrgent(r.platform) && r.dueAt && r.dueAt.getTime() > Date.now();
        list = [...list.filter(live), ...list.filter(r => !live(r))];
    }
    res.json(list);
});

// Staff add a review by hand (platforms that don't email reviews, Google, phone complaints)
router.post('/', protect, admin, async (req, res) => {
    try {
        const { platform, guestName, rating, outOf, text, title, otaRef, reviewDate } = req.body;
        if (!platform) return res.status(400).json({ message: 'Choose the platform' });
        if (!String(text || '').trim() && !(Number(rating) > 0)) return res.status(400).json({ message: 'Add the review text or the score' });
        const by = req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : '';
        const rev = await saveReview({
            platform, guestName: String(guestName || '').trim(), rating: Number(rating) > 0 ? Number(rating) : null, outOf: Number(outOf) || 5,
            text: String(text || '').trim().slice(0, 5000), title: String(title || '').trim().slice(0, 200), otaRef: String(otaRef || '').trim(),
            reviewDate: reviewDate ? new Date(reviewDate) : new Date(), manual: true, addedBy: by
        }, req.app.get('socketio'));
        res.status(201).json(rev);
    } catch (err) { res.status(400).json({ message: err.message }); }
});

// Record an action (called guest, fixed, replied…). Status follows the step.
router.post('/:id/action', protect, admin, async (req, res) => {
    try {
        const rev = await GuestReview.findById(req.params.id);
        if (!rev) return res.status(404).json({ message: 'Review not found' });
        const step = String(req.body.step || '');
        const note = String(req.body.note || '').trim().slice(0, 1000);
        if (!STEPS.includes(step)) return res.status(400).json({ message: 'Unknown step' });
        if (['Called guest', 'Issue noted', 'Fixed', 'Closed'].includes(step) && note.length < 3) return res.status(400).json({ message: 'Write what happened' });
        const by = req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : '';
        rev.actions.push({ step, note, by, at: new Date() });
        const map = { 'Called guest': 'Called', 'Guest not reachable': rev.status === 'Open' ? 'Open' : rev.status, 'Issue noted': 'Fixing', 'Fixed': 'Fixing', 'Replied on OTA': 'Replied', 'Closed': 'Closed', 'Reopened': 'Open' };
        if (map[step]) rev.status = map[step];
        if (step === 'Reopened') rev.dueAt = new Date(Date.now() + 24 * 3600000);
        await rev.save();
        const io = req.app.get('socketio');
        if (io) io.emit('review_updated', { id: rev._id });
        res.json(rev);
    } catch (err) { res.status(400).json({ message: err.message }); }
});

// Mark a flagged review as not negative / negative (staff correction)
router.put('/:id/negative', protect, admin, async (req, res) => {
    const rev = await GuestReview.findById(req.params.id);
    if (!rev) return res.status(404).json({ message: 'Review not found' });
    const wasToCheck = rev.needsCheck;
    rev.negative = !!req.body.negative;
    rev.needsCheck = false;
    if (!rev.negative) rev.status = 'Closed';
    else if (wasToCheck) { rev.status = 'Open'; if (!require('../utils/reviews').isUrgent(rev.platform)) rev.dueAt = new Date(Date.now() + 24 * 3600000); }
    else if (rev.status === 'Closed') { rev.status = 'Open'; rev.dueAt = new Date(Date.now() + 24 * 3600000); }
    rev.actions.push({ step: 'Note', note: rev.negative ? 'Marked as negative' : 'Marked as not negative', by: req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : '' });
    await rev.save();
    res.json(rev);
});

module.exports = router;
