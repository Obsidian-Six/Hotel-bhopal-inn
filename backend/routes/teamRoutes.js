// Staff team updates (one shared staff link, by section) + the owner's Team page in Super Admin.
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const sharp = require('sharp');
const TeamUpdate = require('../models/TeamUpdate');
const TeamIssue = require('../models/TeamIssue');
const TeamSetting = require('../models/TeamSetting');
const RoomUnit = require('../models/RoomUnit');
const MenuItem = require('../models/MenuItem');
const Booking = require('../models/Booking');
const { protect, admin, superAdmin } = require('../middleware/auth');
const { addFoodOrderToBooking } = require('../utils/foodOrder');
const T = require('../utils/teamConfig');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 6 } });
const PHOTO_DIR = path.join(__dirname, '..', 'uploads', 'team');

const istToday = (offsetDays = 0) => new Date(Date.now() + 330 * 60000 + offsetDays * 86400000).toISOString().slice(0, 10);
const validDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
const cleanName = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 40);
const bad = (res, msg, code = 400) => res.status(code).json({ message: msg });

async function linkKey() {
    let s = await TeamSetting.findOne({ name: 'team' });
    if (!s) s = await TeamSetting.create({ name: 'team', linkKey: crypto.randomBytes(12).toString('hex') });
    return s.linkKey;
}
const keyOk = async (sent) => {
    if (typeof sent !== 'string' || sent.length < 20) return false;
    const k = await linkKey();
    return sent.length === k.length && crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(k));
};
// Staff link (X-Team-Key header) or a logged-in staff/owner. A wrong key gets 403, never 401,
// so the admin pages' "session expired" redirect is not triggered.
const teamOrAdmin = async (req, res, next) => {
    try {
        if (req.headers['x-team-key']) {
            if (await keyOk(req.headers['x-team-key'])) { req.team = true; return next(); }
            return bad(res, 'This staff link is old or wrong. Ask the owner for the new link.', 403);
        }
    } catch (e) { return bad(res, 'Server error', 500); }
    return protect(req, res, () => admin(req, res, next));
};
const teamOnly = async (req, res, next) => {
    if (await keyOk(req.headers['x-team-key']).catch(() => false)) { req.team = true; return next(); }
    return bad(res, 'Open the staff link to send updates.', 403);
};

async function savePhotos(files, date) {
    if (!files || !files.length) return [];
    fs.mkdirSync(PHOTO_DIR, { recursive: true });
    const out = [];
    for (const f of files) {
        try {
            const name = `${date}_${crypto.randomBytes(10).toString('hex')}.jpg`;
            await sharp(f.buffer).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78 }).toFile(path.join(PHOTO_DIR, name));
            out.push(`/uploads/team/${name}`);
        } catch (e) { /* not an image: skip */ }
    }
    return out;
}
const filledAt = v => { const t = Date.parse(v); return (t && t <= Date.now() + 5 * 60000 && t >= Date.now() - 8 * 86400000) ? new Date(t) : new Date(); };
const roomNumbers = async () => (await RoomUnit.find().select('roomNumber').lean()).map(u => String(u.roomNumber)).filter(n => n && !/^test/i.test(n))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
const outU = u => ({ id: String(u._id), client_id: u.clientId, category: u.category, kind: u.kind, date: u.date, by_name: u.byName, data: u.data || {}, photos: u.photos || [],
    created_at: (u.filledAt || u.createdAt).toISOString(), received_at: (u.createdAt || u.filledAt).toISOString(), kot_no: u.kotNo || '' });
const outI = i => ({ id: String(i._id), category: i.category, date: i.date, by_name: i.byName, type: i.type, room: i.room || '', place: i.place || '', details: i.details || '',
    urgent: i.urgent ? 1 : 0, photos: i.photos || [], created_at: (i.filledAt || i.createdAt).toISOString(), status: i.status,
    fixed_at: i.fixedAt ? i.fixedAt.toISOString() : null, fixed_by: i.fixedBy || null, fix_note: i.fixNote || '', fix_photos: i.fixPhotos || [] });

// Settings for the staff link and the owner page (no secrets)
router.get('/config', async (req, res) => {
    try {
        res.json({ config: { hotel_name: process.env.DEMO_MODE === 'on' ? 'Demo Hotel' : 'Hotel Bhopal Inn', rooms: await roomNumbers(), team_schedule: T.SCHEDULE, team_sheet_due: T.SHEET_DUE, team_grace_min: T.GRACE_MIN,
            team_people: T.PEOPLE, issue_types: T.ISSUE_TYPES, money_tolerance: T.MONEY_TOLERANCE } });
    } catch (e) { bad(res, e.message, 500); }
});

router.post('/check', async (req, res) => {
    if (await keyOk(req.body && req.body.key).catch(() => false)) return res.json({ ok: true });
    setTimeout(() => bad(res, 'This staff link is old or wrong. Ask the owner for the new link.', 403), 500);
});

router.get('/link', protect, superAdmin, async (req, res) => res.json({ key: await linkKey() }));
router.post('/link/new', protect, superAdmin, async (req, res) => {
    const k = crypto.randomBytes(12).toString('hex');
    await TeamSetting.findOneAndUpdate({ name: 'team' }, { linkKey: k }, { upsert: true });
    res.json({ key: k });
});

router.get('/menu', teamOrAdmin, async (req, res) => {
    try {
        const items = await MenuItem.find({ cost: { $gt: 0 }, hidden: { $ne: true } }).select('name cost').lean();
        res.json({ items: items.map(i => ({ n: String(i.name).slice(0, 60), r: i.cost })).sort((a, b) => a.n.localeCompare(b.n)) });
    } catch (e) { bad(res, e.message, 500); }
});

router.get('/day', teamOrAdmin, async (req, res) => {
    try {
        const date = validDate(req.query.date) ? req.query.date : istToday();
        const ups = await TeamUpdate.find({ date }).sort({ filledAt: 1 }).lean();
        const dayStart = new Date(date + 'T00:00:00+05:30'), dayEnd = new Date(dayStart.getTime() + 86400000);
        const issues = await TeamIssue.find({ $or: [{ status: 'open' }, { date }, { fixedAt: { $gte: dayStart, $lt: dayEnd } }] }).sort({ filledAt: -1 }).limit(200).lean();
        const out = { date, updates: ups.map(outU), issues: issues.map(outI) };
        if (!req.team) out.live = { inHouse: await Booking.countDocuments({ status: 'Checked-In' }) };
        res.json(out);
    } catch (e) { bad(res, e.message, 500); }
});

router.get('/range', protect, admin, async (req, res) => {
    try {
        const { from, to } = req.query;
        if (!validDate(from) || !validDate(to) || from > to || Date.parse(to) - Date.parse(from) > 62 * 86400000) return bad(res, 'Bad range');
        const ups = await TeamUpdate.find({ date: { $gte: from, $lte: to } }).sort({ filledAt: 1 }).lean();
        const a = new Date(from + 'T00:00:00+05:30'), b = new Date(new Date(to + 'T00:00:00+05:30').getTime() + 86400000);
        const issues = await TeamIssue.find({ $or: [{ date: { $gte: from, $lte: to } }, { fixedAt: { $gte: a, $lt: b } }] }).sort({ filledAt: 1 }).lean();
        res.json({ updates: ups.map(outU), issues: issues.map(outI) });
    } catch (e) { bad(res, e.message, 500); }
});

// Send an update or report a problem (multipart: payload = JSON, photos = images)
router.post('/updates', teamOnly, upload.array('photos', 6), async (req, res) => {
    try {
        let b;
        try { b = JSON.parse(req.body.payload || '{}'); } catch (e) { return bad(res, 'Bad form'); }
        const clientId = String(b.client_id || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 60);
        if (!clientId) return bad(res, 'Missing form id');
        const kind = String(b.kind || '');
        const Model = kind === 'issue' ? TeamIssue : TeamUpdate;
        const dup = await Model.findOne({ clientId }).select('_id').lean();
        if (dup) return res.json({ ok: true, id: String(dup._id), duplicate: true });
        const category = String(b.category || '');
        if (!T.CATS.includes(category)) return bad(res, 'Pick a section');
        const date = String(b.date || '');
        if (!validDate(date) || date > istToday(1) || date < istToday(-3)) return bad(res, 'Date must be within the last 3 days');
        const byName = cleanName(b.by_name);
        if (byName.length < 2) return bad(res, 'Write your name');
        const d = (b.data && typeof b.data === 'object' && !Array.isArray(b.data)) ? b.data : {};
        const rooms = await roomNumbers();

        if (kind === 'issue') {
            if (!T.ISSUE_TYPES.includes(d.type)) return bad(res, 'Pick the kind of problem');
            const details = String(d.details || '').trim().slice(0, 1000);
            if (!details) return bad(res, 'Write what the problem is');
            const photos = await savePhotos(req.files, date);
            const i = await TeamIssue.create({ clientId, category, date, byName, type: d.type, room: rooms.includes(String(d.room)) ? String(d.room) : '',
                place: String(d.place || '').trim().slice(0, 80), details, urgent: d.urgent === 'yes', photos, filledAt: filledAt(b.created_at) });
            req.app.get('socketio')?.emit('team_updated', { date });
            return res.json({ ok: true, id: String(i._id) });
        }

        if (!T.KINDS.includes(kind)) return bad(res, 'Unknown update type');
        if (JSON.stringify(d).length > 100000) return bad(res, 'Form is too large');
        if (kind === 'food_bill') {
            const items = (Array.isArray(d.items) ? d.items : []).slice(0, 40).map(i => ({ n: String(i.n || '').trim().slice(0, 60), q: Number(i.q) || 0, r: Number(i.r) || 0 }))
                .filter(i => i.n && i.q > 0 && i.q <= 999 && i.r >= 0 && i.r <= 100000);
            if (!items.length) return bad(res, 'Add at least one item with quantity');
            d.items = items;
            d.total = Math.round(items.reduce((s, i) => s + i.q * i.r, 0) * 100) / 100;
            if (d.for === 'Room guest' && !rooms.includes(String(d.room))) return bad(res, 'Pick a room');
        }
        if (kind === 'rooms' && d.rooms && typeof d.rooms === 'object') {
            for (const k of Object.keys(d.rooms)) if (!rooms.includes(k) || !['clean', 'occupied', 'dirty', 'blocked'].includes(d.rooms[k])) delete d.rooms[k];
        }
        if (T.PHOTO_REQUIRED[kind] && !(req.files && req.files.length)) return bad(res, T.PHOTO_REQUIRED[kind]);
        const photos = await savePhotos(req.files, date);
        if (T.PHOTO_REQUIRED[kind] && !photos.length) return bad(res, 'The photo could not be read. Take it again.');

        const doc = new TeamUpdate({ clientId, category, kind, date, byName, data: d, photos, filledAt: filledAt(b.created_at) });
        // Room guest food bill: put it straight on the guest's room bill (same as Guest Journey → Food bill)
        if (kind === 'food_bill' && d.for === 'Room guest') {
            const unit = await RoomUnit.findOne({ roomNumber: String(d.room) });
            const booking = unit && await Booking.findOne({ roomUnit: unit._id, status: 'Checked-In' }).sort({ actualCheckInTime: -1 });
            if (booking) {
                const paidMode = { Cash: 'Cash', UPI: 'UPI', Card: 'Card' }[d.payment] || '';
                if (d.payment === 'Added to room bill' || d.payment === 'Not paid yet' || paidMode) {
                    const r = await addFoodOrderToBooking(booking, { items: d.items.map(i => ({ name: i.n, qty: i.q, rate: i.r })), notes: d.bill_no ? `Paper bill ${d.bill_no}` : '',
                        paidNowMode: paidMode, staffName: `${byName} (staff link)`, io: req.app.get('socketio') });
                    doc.kotNo = r.kotNo; doc.bookingId = booking._id;
                    doc.data = { ...d, in_cms: 'yes', kot_no: r.kotNo, guest: d.guest || `${booking.guestDetails?.firstName || ''} ${booking.guestDetails?.lastName || ''}`.trim() };
                }
            } else doc.data = { ...d, in_cms: 'no', no_booking: true };
        }
        await doc.save();
        req.app.get('socketio')?.emit('team_updated', { date });
        res.json({ ok: true, id: String(doc._id), kot_no: doc.kotNo || '', no_booking: !!(doc.data && doc.data.no_booking) });
    } catch (e) {
        console.error('Team update error:', e);
        bad(res, e.status === 400 ? e.message : 'Server error. Please try again.', e.status === 400 ? 400 : 500);
    }
});

router.post('/issues/:id/fix', teamOrAdmin, upload.array('photos', 3), async (req, res) => {
    try {
        let b; try { b = JSON.parse(req.body.payload || '{}'); } catch (e) { b = {}; }
        const i = await TeamIssue.findById(req.params.id).catch(() => null);
        if (!i) return bad(res, 'Not found', 404);
        if (b.reopen) {
            if (req.team) return bad(res, 'Only the owner can reopen', 403);
            Object.assign(i, { status: 'open', fixedAt: null, fixedBy: null, fixNote: '', fixPhotos: [] });
            await i.save(); return res.json({ ok: true });
        }
        const by = req.team ? cleanName(b.by_name) : `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Owner';
        if (by.length < 2) return bad(res, 'Write your name');
        if (i.status !== 'open') return res.json({ ok: true });
        Object.assign(i, { status: 'fixed', fixedAt: new Date(), fixedBy: by, fixNote: String(b.note || '').trim().slice(0, 500), fixPhotos: await savePhotos(req.files, istToday()) });
        await i.save();
        req.app.get('socketio')?.emit('team_updated', {});
        res.json({ ok: true });
    } catch (e) { bad(res, 'Server error. Please try again.', 500); }
});

module.exports = router;
