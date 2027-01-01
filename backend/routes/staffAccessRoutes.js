const express = require('express');
const router = express.Router();
const StaffAccess = require('../models/StaffAccess');
const StaffEdit = require('../models/StaffEdit');
const { decrypt } = require('../utils/crypto');
const { protect, admin, superAdmin } = require('../middleware/auth');
const { activeGrant, istYmd, userName } = require('../utils/staffAccess');

const view = g => (g ? { active: true, fromDay: g.fromDay, toDay: g.toDay, startsAt: g.startsAt, endsAt: g.endsAt } : { active: false });

// Is temporary access open right now? (staff screens use this to show what can be changed)
router.get('/', protect, admin, async (req, res) => {
    try {
        res.json(view(await activeGrant()));
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Owner: everything staff changed while access was open
router.get('/changes', protect, superAdmin, async (req, res) => {
    try {
        const rows = await StaffEdit.find().sort({ at: -1 }).limit(500).lean();
        res.json(rows.map(r => ({ ...r, details: decrypt(r.details) })));
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Owner: open access for a number of hours
router.post('/', protect, superAdmin, async (req, res) => {
    try {
        const { fromDay, toDay } = req.body;
        const hours = Number(req.body.hours);
        const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !isNaN(new Date(d));
        if (!isDay(fromDay) || !isDay(toDay) || fromDay > toDay) return res.status(400).json({ message: 'Choose a correct first and last date.' });
        if (toDay > istYmd(new Date())) return res.status(400).json({ message: 'The last date cannot be in the future.' });
        if (!(hours >= 1 && hours <= 168)) return res.status(400).json({ message: 'Access can be open for 1 hour to 7 days.' });
        const now = new Date();
        await StaffAccess.updateMany({ stoppedAt: null, endsAt: { $gt: now } }, { stoppedAt: now });
        await StaffAccess.create({ fromDay, toDay, startsAt: now, endsAt: new Date(now.getTime() + hours * 3600000), grantedBy: userName(req.user) });
        res.status(201).json(view(await activeGrant()));
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Owner: end access now
router.post('/stop', protect, superAdmin, async (req, res) => {
    try {
        const now = new Date();
        await StaffAccess.updateMany({ stoppedAt: null, endsAt: { $gt: now } }, { stoppedAt: now });
        res.json({ active: false });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;
