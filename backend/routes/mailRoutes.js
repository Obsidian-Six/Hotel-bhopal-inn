const express = require('express');
const router = express.Router();
const { protect, superAdmin } = require('../middleware/auth');
const MailLink = require('../models/MailLink');
const OtaEmail = require('../models/OtaEmail');
const { encrypt } = require('../utils/crypto');
const { syncNow, testLogin } = require('../utils/mailSync');

// Link status (never returns the password)
router.get('/link', protect, superAdmin, async (req, res) => {
    const link = await MailLink.findOne();
    const counts = await OtaEmail.aggregate([{ $group: { _id: { platform: '$platform', kind: '$kind' }, n: { $sum: 1 } } }]);
    res.json({
        email: link?.email || '', enabled: !!link?.enabled, hasPassword: !!link?.appPassword,
        lastCheckAt: link?.lastCheckAt || null, lastOkAt: link?.lastOkAt || null, lastError: link?.lastError || '',
        counts: counts.map(c => ({ platform: c._id.platform, kind: c._id.kind, n: c.n }))
    });
});

// Save email + App Password after a successful test login
router.put('/link', protect, superAdmin, async (req, res) => {
    try {
        const email = String(req.body.email || '').trim().toLowerCase();
        const pass = String(req.body.appPassword || '').replace(/\s+/g, '');
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ message: 'Enter a valid email address' });
        let link = await MailLink.findOne();
        if (!link) link = new MailLink();
        const usePass = pass || (link.appPassword ? null : '');
        if (usePass === '') return res.status(400).json({ message: 'Enter the 16-letter App Password' });
        if (pass) {
            try { await testLogin(email, pass); }
            catch (e) { return res.status(400).json({ message: 'Gmail refused the login. Check the email, the App Password, and that IMAP is enabled in Gmail settings.', detail: (e.responseText || e.message || '').slice(0, 200) }); }
            link.appPassword = encrypt(pass);
        }
        if (link.email !== email) { link.lastSeenUid = 0; link.backfillDone = false; link.uidValidity = ''; }
        link.email = email;
        link.enabled = req.body.enabled !== false;
        link.lastError = '';
        await link.save();
        syncNow({ io: req.app.get('socketio') }).catch(() => {});
        res.json({ message: 'Email linked. Reading emails now…' });
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.delete('/link', protect, superAdmin, async (req, res) => {
    await MailLink.deleteMany({});
    res.json({ message: 'Email unlinked' });
});

router.post('/sync-now', protect, superAdmin, async (req, res) => {
    const r = await syncNow({ io: req.app.get('socketio'), full: !!req.body.full });
    const link = await MailLink.findOne();
    res.json({ ...r, lastError: link?.lastError || '' });
});

// OTA emails found (for checking formats and troubleshooting)
router.get('/emails', protect, superAdmin, async (req, res) => {
    const q = {};
    if (req.query.platform) q.platform = req.query.platform;
    if (req.query.kind) q.kind = req.query.kind;
    const list = await OtaEmail.find(q).sort({ date: -1 }).limit(Math.min(Number(req.query.limit) || 50, 300))
        .select('platform kind from subject date processed result error').allowDiskUse(true);
    res.json(list);
});
router.get('/emails/:id', protect, superAdmin, async (req, res) => {
    const e = await OtaEmail.findById(req.params.id);
    if (!e) return res.status(404).json({ message: 'Not found' });
    res.json(req.query.html ? e : { ...e.toObject(), html: undefined });
});

// Read saved emails again and import bookings / reviews (all = redo every email)
router.post('/process', protect, superAdmin, async (req, res) => {
    try {
        const { processPending } = require('../utils/otaImport');
        if (req.body.all) await OtaEmail.updateMany({}, { $set: { processed: false } });
        res.json(await processPending(req.app.get('socketio')));
    } catch (err) { res.status(500).json({ message: err.message }); }
});

// OTA room names seen in booking emails and which hotel room type each one goes to
router.get('/room-map', protect, superAdmin, async (req, res) => {
    const Booking = require('../models/Booking');
    const Room = require('../models/Room');
    const { roomFor } = require('../utils/otaImport');
    const seen = await Booking.aggregate([
        { $match: { 'otaImport.roomTypeText': { $nin: ['', null] } } },
        { $group: { _id: { t: { $toLower: '$otaImport.roomTypeText' }, p: '$otaPlatform' }, n: { $sum: 1 }, sample: { $first: '$otaImport.roomTypeText' } } }
    ]);
    const rooms = await Room.find().select('title');
    const out = [];
    for (const s of seen) {
        const r = await roomFor(s._id.t);
        out.push({ text: s._id.t, label: s.sample, platform: s._id.p, bookings: s.n, category: r.id, confirmed: r.mapped });
    }
    res.json({ rooms: rooms.map(r => ({ _id: r._id, name: r.title })), map: out.sort((a, b) => b.bookings - a.bookings) });
});
router.put('/room-map', protect, superAdmin, async (req, res) => {
    try {
        const Booking = require('../models/Booking');
        const text = String(req.body.text || '').trim().toLowerCase();
        const category = req.body.category;
        if (!text || !category) return res.status(400).json({ message: 'Pick a room type' });
        const link = await MailLink.findOne();
        if (!link) return res.status(400).json({ message: 'Link the email first' });
        link.roomMap = (link.roomMap || []).filter(m => m.text !== text).concat([{ text, category }]);
        await link.save();
        // Move upcoming imported bookings with this OTA room name (not yet checked in) to the chosen type
        const r = await Booking.updateMany(
            { 'otaImport.roomTypeText': new RegExp('^' + text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'), status: { $in: ['Pending', 'Confirmed'] }, roomUnit: null },
            { $set: { roomCategory: category, 'otaImport.roomMapped': true } });
        res.json({ message: 'Saved', moved: r.modifiedCount });
    } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
