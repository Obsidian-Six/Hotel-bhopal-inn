// Paytm cross-check (Super Admin only): Paytm payments vs what the CRM recorded.
const express = require('express');
const multer = require('multer');
const router = express.Router();
const PaytmPayment = require('../models/PaytmPayment');
const { PaytmCheck, PaytmState } = require('../models/PaytmCheck');
const PaytmMail = require('../models/PaytmMail');
const MailLink = require('../models/MailLink');
const { protect, superAdmin } = require('../middleware/auth');
const paytm = require('../utils/paytm');
const { reconcile, istDay } = require('../utils/paytmReconcile');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const who = req => (req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email || 'Super Admin' : 'Super Admin');
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const notify = (req, data) => { const io = req.app.get('socketio'); if (io) io.emit('paytm_updated', data || {}); };

// Paytm calls this when a payment completes (configured on Paytm's side).
router.post('/webhook', express.urlencoded({ extended: false }), async (req, res) => {
    try {
        if (!paytm.isConfigured()) await paytm.loadSavedKeys();
        const r = paytm.fromWebhook(req.body);
        if (!r.ok) return res.status(400).send('rejected');
        if (r.row) {
            const added = await paytm.saveRows([r.row], 'webhook');
            if (added) notify(req, { added });
        }
        res.send('OK');
    } catch (e) {
        console.error('Paytm webhook error:', e.message);
        res.status(500).send('error');
    }
});

router.get('/status', protect, superAdmin, async (req, res) => {
    try {
        await paytm.loadSavedKeys();
        const [state, count, latest, lastMail, link] = await Promise.all([
            PaytmState.findOne({ key: 'sync' }).lean(),
            PaytmPayment.countDocuments(),
            PaytmPayment.findOne().sort({ paidAt: -1 }).select('paidAt').lean(),
            PaytmMail.findOne().sort({ createdAt: -1 }).lean(),
            MailLink.findOne().select('email enabled').lean()
        ]);
        res.json({
            configured: paytm.isConfigured(),
            mid: paytm.maskedMid(),
            keysIn: paytm.isConfigured() ? (paytm.keysFromEnv() ? 'server' : 'admin') : '',
            lastSyncAt: state?.lastSyncAt || null,
            lastSyncOk: state?.lastSyncOk ?? null,
            lastError: state?.lastError || '',
            payments: count,
            latestPayment: latest?.paidAt || null,
            inbox: link && link.enabled ? link.email : '',
            lastEmail: lastMail ? { at: lastMail.date, subject: lastMail.subject, read: lastMail.read, added: lastMail.added, note: lastMail.note } : null
        });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// "Connect Paytm" box: save the MID + Merchant Key (checked with Paytm first), or remove them
router.post('/keys', protect, superAdmin, async (req, res) => {
    try {
        if (paytm.keysFromEnv()) return res.status(400).json({ message: 'Paytm keys are already set on the server.' });
        const r = await paytm.saveKeys(req.body?.mid, req.body?.key, who(req));
        paytm.syncFromApi().then(x => notify(req, x)).catch(() => {});
        res.json({ ok: true, ...r });
    } catch (e) { res.status(400).json({ message: e.message }); }
});
router.delete('/keys', protect, superAdmin, async (req, res) => {
    try { await paytm.removeKeys(); res.json({ ok: true }); }
    catch (e) { res.status(500).json({ message: e.message }); }
});

router.post('/sync', protect, superAdmin, async (req, res) => {
    try {
        const { fromDay, toDay } = req.body || {};
        const opts = {};
        if (isDay(fromDay)) opts.from = new Date(`${fromDay}T00:00:00+05:30`);
        if (isDay(toDay)) opts.to = new Date(Math.min(Date.now(), +new Date(`${toDay}T23:59:59+05:30`)));
        const r = await paytm.syncFromApi(opts);
        notify(req, r);
        res.json(r);
    } catch (e) { res.status(400).json({ message: e.message }); }
});

router.post('/upload', protect, superAdmin, upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: 'Choose the Paytm report file first.' });
        if (!/\.(csv|xlsx)$/i.test(req.file.originalname || '')) return res.status(400).json({ message: 'Please upload the report as CSV or Excel (.xlsx).' });
        const { rows, skipped, columns } = await paytm.rowsFromReport(req.file.buffer, req.file.originalname);
        const added = await paytm.saveRows(rows, 'report');
        notify(req, { added });
        res.json({ read: rows.length, added, alreadyHad: rows.length - added, skipped, columns });
    } catch (e) { res.status(400).json({ message: e.message }); }
});

// Look back through the hotel inbox for Paytm report emails
router.post('/scan-inbox', protect, superAdmin, async (req, res) => {
    try {
        const r = await require('../utils/paytmMail').scanInbox({ days: Number(req.body?.days) || 7 });
        if (r.added) notify(req, { added: r.added });
        res.json(r);
    } catch (e) { res.status(400).json({ message: e.message }); }
});

router.get('/reconcile', protect, superAdmin, async (req, res) => {
    try {
        const today = istDay(new Date());
        let { from, to } = req.query;
        if (!isDay(to)) to = today;
        if (!isDay(from)) from = istDay(new Date(new Date(`${to}T12:00:00+05:30`) - 6 * 86400000));
        if (from > to) [from, to] = [to, from];
        if ((new Date(to) - new Date(from)) / 86400000 > 92) return res.status(400).json({ message: 'Pick at most 3 months at a time.' });
        res.json(await reconcile({ fromDay: from, toDay: to }));
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Mark a red flag as checked (with a note), or open it again
router.post('/checks', protect, superAdmin, async (req, res) => {
    try {
        const { key, note, undo } = req.body || {};
        if (!key || typeof key !== 'string' || key.length > 200) return res.status(400).json({ message: 'Missing flag' });
        if (undo) await PaytmCheck.deleteOne({ key });
        else {
            if (!String(note || '').trim()) return res.status(400).json({ message: 'Write a short note on what you checked.' });
            await PaytmCheck.updateOne({ key }, { note: String(note).trim().slice(0, 500), by: who(req), at: new Date() }, { upsert: true });
        }
        notify(req);
        res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Link a Paytm payment to a CRM entry by hand (ref like "bp:<id>" / "tx:<id>"), or unlink
router.post('/link', protect, superAdmin, async (req, res) => {
    try {
        const { txnId, ref } = req.body || {};
        if (!txnId) return res.status(400).json({ message: 'Missing payment' });
        if (ref && !/^(bp|tx):[a-f0-9]{24}$/.test(ref)) return res.status(400).json({ message: 'Bad CRM entry' });
        if (ref) await PaytmPayment.updateMany({ 'manualLink.ref': ref, txnId: { $ne: txnId } }, { $set: { manualLink: { ref: '', by: '', at: null } } });
        const p = await PaytmPayment.findOneAndUpdate(
            { txnId },
            { $set: { manualLink: ref ? { ref, by: who(req), at: new Date() } : { ref: '', by: '', at: null } } },
            { new: true }
        );
        if (!p) return res.status(404).json({ message: 'Paytm payment not found' });
        notify(req);
        res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

module.exports = router;
