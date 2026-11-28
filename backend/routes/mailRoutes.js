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
        .select('platform kind from subject date processed result error');
    res.json(list);
});
router.get('/emails/:id', protect, superAdmin, async (req, res) => {
    const e = await OtaEmail.findById(req.params.id);
    if (!e) return res.status(404).json({ message: 'Not found' });
    res.json(req.query.html ? e : { ...e.toObject(), html: undefined });
});

module.exports = router;
