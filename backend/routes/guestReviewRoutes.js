const express = require('express');
const router = express.Router();
const { protect, admin, superAdmin, staffOrIntegration } = require('../middleware/auth');
const GuestReview = require('../models/GuestReview');
const { saveReview } = require('../utils/reviews');
const Booking = require('../models/Booking');
const { CATS, ROLE_LABEL, traceReview, ymdIST } = require('../utils/reviewBlame');
const STAFF_ONLY = '-responsible -trace -traceNote';   // staff responsibility and penalties: Super Admin only
const isOwner = (req) => req.user && (req.user.role === 'superadmin' || req.user.role === 'integration');
const byName = (req) => (req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() : '') || 'Super Admin';
const ymd = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');

const STEPS = ['Called guest', 'Guest not reachable', 'Issue noted', 'Fixed', 'Replied on OTA', 'Closed', 'Reopened', 'Note'];

// Open negative reviews summary (also readable by the Daily Ops app key)
router.get('/summary', staffOrIntegration, async (req, res) => {
    const open = await GuestReview.find({ negative: true, status: { $ne: 'Closed' } }).sort({ reviewDate: -1 }).limit(20)
        .select('platform guestName rating outOf status dueAt reviewDate flags' + (isOwner(req) ? ' room categories responsible' : '')).lean();
    if (isOwner(req)) open.forEach(r => { r.responsible = (r.responsible || []).filter(x => x.status !== 'Waived' && x.name && x.name !== '?').map(x => ({ name: x.name, roleLabel: ROLE_LABEL[x.role] || x.role, status: x.status })); });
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
        .select(req.user.role === 'superadmin' ? '' : STAFF_ONLY)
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
            reviewDate: reviewDate ? new Date(reviewDate) : new Date(), manual: true, addedBy: by,
            room: String(req.body.room || '').trim().slice(0, 10), stayFrom: ymd(req.body.stayFrom), stayTo: ymd(req.body.stayTo),
            categories: (Array.isArray(req.body.categories) ? req.body.categories : []).filter(c => CATS.includes(c))
        }, req.app.get('socketio'));
        res.status(201).json(req.user.role === 'superadmin' ? rev : { _id: rev._id, platform: rev.platform, negative: rev.negative, status: rev.status });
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

// ---------- Staff responsibility & penalties (Super Admin only) ----------

// Find the stay a review belongs to (guest name and/or a date during the stay)
router.get('/stays', protect, superAdmin, async (req, res) => {
    const q = {};
    const name = String(req.query.name || '').trim().replace(/[^\p{L} ]/gu, '').slice(0, 40);
    if (name.length >= 2) {
        const parts = name.split(/\s+/);
        q.$or = [{ 'guestDetails.firstName': new RegExp('^' + parts[0], 'i') }, { 'guestDetails.lastName': new RegExp('^' + parts[parts.length - 1], 'i') }];
    }
    const d = ymd(req.query.date);
    if (d) { const t = new Date(d + 'T12:00:00+05:30'); q.checkInDate = { $lte: new Date(t.getTime() + 86400000) }; q.checkOutDate = { $gte: new Date(t.getTime() - 86400000) }; }
    if (!q.$or && !d) return res.json([]);
    q.status = { $ne: 'Cancelled' };
    const list = await Booking.find(q).sort({ checkInDate: -1 }).limit(20).populate('roomUnit', 'roomNumber').populate('roomCategory', 'title')
        .select('guestDetails.firstName guestDetails.lastName checkInDate checkOutDate roomUnit roomCategory source otaPlatform otaReferenceId status').lean();
    res.json(list.map(b => ({ _id: b._id, guest: `${b.guestDetails?.firstName || ''} ${b.guestDetails?.lastName || ''}`.trim(), room: b.roomUnit?.roomNumber || '',
        type: b.roomCategory?.title || '', from: ymdIST(b.checkInDate), to: ymdIST(b.checkOutDate), source: b.otaPlatform || b.source || '', ref: b.otaReferenceId || '', status: b.status })));
});

// Penalty list per person (last N days)
router.get('/penalties', protect, superAdmin, async (req, res) => {
    const days = Math.min(Math.max(Number(req.query.days) || 90, 7), 400);
    const since = new Date(Date.now() - days * 86400000);
    const revs = await GuestReview.find({ reviewDate: { $gte: since }, 'responsible.0': { $exists: true } })
        .select('platform guestName rating outOf reviewDate room categories responsible status').sort({ reviewDate: -1 }).lean();
    const people = new Map();
    for (const r of revs) for (const x of r.responsible || []) {
        if (!x.name || x.name === '?') continue;
        const k = x.name.toLowerCase();
        if (!people.has(k)) people.set(k, { name: x.name, roles: new Set(), reviews: 0, warnings: 0, fines: 0, fineTotal: 0, waived: 0, pending: 0, items: [] });
        const p = people.get(k);
        p.roles.add(ROLE_LABEL[x.role] || x.role); p.reviews++;
        if (x.status === 'Waived') p.waived++;
        else if (x.status === 'Proposed') p.pending++;
        else if (x.penalty > 0) { p.fines++; p.fineTotal += x.penalty; } else p.warnings++;
        p.items.push({ reviewId: r._id, date: r.reviewDate, platform: r.platform, guest: r.guestName, room: r.room, categories: r.categories, status: x.status, penalty: x.penalty, why: x.why });
    }
    res.json({ days, people: [...people.values()].map(p => ({ ...p, roles: [...p.roles] })).sort((a, b) => b.fineTotal - a.fineTotal || b.reviews - a.reviews) });
});

// Set the stay / categories and read the Daily Ops papers to propose who is responsible
router.post('/:id/trace', protect, superAdmin, async (req, res) => {
    try {
        const rev = await GuestReview.findById(req.params.id);
        if (!rev) return res.status(404).json({ message: 'Review not found' });
        const b = req.body || {};
        if (b.booking !== undefined) {
            const bk = b.booking ? await Booking.findById(b.booking).populate('roomUnit') : null;
            rev.booking = bk ? bk._id : null;
            if (bk) { rev.room = bk.roomUnit?.roomNumber ? String(bk.roomUnit.roomNumber) : rev.room; rev.stayFrom = ymdIST(bk.checkInDate); rev.stayTo = ymdIST(bk.checkOutDate); }
        }
        if (b.room !== undefined) rev.room = String(b.room || '').trim().slice(0, 10);
        if (b.stayFrom !== undefined) rev.stayFrom = ymd(b.stayFrom);
        if (b.stayTo !== undefined) rev.stayTo = ymd(b.stayTo);
        if (Array.isArray(b.categories)) rev.categories = b.categories.filter(c => CATS.includes(c));
        if (rev.stayTo && rev.stayFrom && rev.stayTo < rev.stayFrom) rev.stayTo = rev.stayFrom;
        await traceReview(rev);
        rev.actions.push({ step: 'Note', note: `Staff check: room ${rev.room || '—'}, ${rev.stayFrom || '—'} → ${rev.stayTo || '—'}, ${rev.categories.join(', ')}`, by: byName(req) });
        await rev.save();
        res.json(rev);
    } catch (e) { res.status(400).json({ message: e.message }); }
});

// Add a person by hand (when the papers are missing or wrong)
router.post('/:id/responsible', protect, superAdmin, async (req, res) => {
    const rev = await GuestReview.findById(req.params.id);
    if (!rev) return res.status(404).json({ message: 'Review not found' });
    const role = ['housekeeping', 'supervisor', 'front_desk'].includes(req.body.role) ? req.body.role : null;
    const name = String(req.body.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!role || name.length < 2) return res.status(400).json({ message: 'Choose the role and write the name' });
    rev.responsible.push({ role, name, why: 'Added by the owner', penalty: Math.max(0, Number(req.body.penalty) || 0), status: 'Proposed' });
    await rev.save();
    res.json(rev);
});

// Decide: apply (warning if ₹0, fine otherwise), waive, change amount / name
router.put('/:id/responsible/:rid', protect, superAdmin, async (req, res) => {
    const rev = await GuestReview.findById(req.params.id);
    if (!rev) return res.status(404).json({ message: 'Review not found' });
    const x = rev.responsible.id(req.params.rid);
    if (!x) return res.status(404).json({ message: 'Not found' });
    const b = req.body || {};
    if (b.remove) { x.deleteOne(); await rev.save(); return res.json(rev); }
    if (b.name !== undefined) { const n = String(b.name).replace(/\s+/g, ' ').trim().slice(0, 60); if (n.length >= 2) x.name = n; }
    if (b.penalty !== undefined) x.penalty = Math.max(0, Math.min(100000, Number(b.penalty) || 0));
    if (b.note !== undefined) x.note = String(b.note).trim().slice(0, 300);
    if (['Proposed', 'Applied', 'Waived'].includes(b.status)) {
        if (b.status !== 'Proposed' && x.name === '?') return res.status(400).json({ message: 'Write the person\'s name first' });
        x.status = b.status; x.decidedBy = byName(req); x.decidedAt = new Date();
        rev.actions.push({ step: 'Note', note: `${b.status === 'Applied' ? (x.penalty > 0 ? `Fine ₹${x.penalty}` : 'Warning') : b.status === 'Waived' ? 'No penalty' : 'Penalty reopened'} for ${x.name} (${ROLE_LABEL[x.role] || x.role})`, by: byName(req) });
    }
    await rev.save();
    res.json(rev);
});

module.exports = router;
