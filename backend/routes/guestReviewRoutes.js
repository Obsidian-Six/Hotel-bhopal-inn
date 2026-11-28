const express = require('express');
const router = express.Router();
const { protect, admin, staffOrIntegration } = require('../middleware/auth');
const GuestReview = require('../models/GuestReview');
const { saveReview } = require('../utils/reviews');

const STEPS = ['Called guest', 'Guest not reachable', 'Issue noted', 'Fixed', 'Replied on OTA', 'Closed', 'Reopened', 'Note'];

// Open negative reviews summary (also readable by the Daily Ops app key)
router.get('/summary', staffOrIntegration, async (req, res) => {
    const open = await GuestReview.find({ negative: true, status: { $ne: 'Closed' } }).sort({ reviewDate: -1 }).limit(20)
        .select('platform guestName rating outOf status dueAt reviewDate flags');
    const now = Date.now();
    res.json({ openNegative: open.length, overdue: open.filter(r => r.dueAt && r.dueAt.getTime() < now).length, items: open });
});

router.get('/', protect, admin, async (req, res) => {
    const q = {};
    if (req.query.filter === 'open') { q.negative = true; q.status = { $ne: 'Closed' }; }
    else if (req.query.filter === 'negative') q.negative = true;
    else if (req.query.filter === 'positive') q.negative = false;
    if (req.query.platform) q.platform = req.query.platform;
    const list = await GuestReview.find(q).sort({ reviewDate: -1 }).limit(Math.min(Number(req.query.limit) || 100, 300))
        .populate({ path: 'booking', select: 'guestDetails checkInDate checkOutDate roomUnit source otaReferenceId', populate: { path: 'roomUnit', select: 'roomNumber' } });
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
    rev.negative = !!req.body.negative;
    if (!rev.negative) rev.status = 'Closed';
    else if (rev.status === 'Closed') { rev.status = 'Open'; rev.dueAt = new Date(Date.now() + 24 * 3600000); }
    rev.actions.push({ step: 'Note', note: rev.negative ? 'Marked as negative' : 'Marked as not negative', by: req.user ? `${req.user.firstName} ${req.user.lastName}`.trim() : '' });
    await rev.save();
    res.json(rev);
});

module.exports = router;
