// Smart pricing screen: platform prices, occupancy and the website price per room type and night.
// Viewing and price overrides: admin and super admin. Rules, key and listing: super admin only.
const express = require('express');
const axios = require('axios');
const mongoose = require('mongoose');
const router = express.Router();
const { protect, admin, superAdmin } = require('../middleware/auth');
const Room = require('../models/Room');
const DailyInventory = require('../models/DailyInventory');
const { PricingSettings, MarketRate } = require('../models/SmartPricing');
const sp = require('../utils/smartPricing');
const { loadInventory, todayIST, addDays } = require('../utils/bookingEngine');

const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(`${s}T00:00:00Z`));
const who = req => (req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email || 'Admin' : 'Admin');
const notify = (req) => { const io = req.app.get('socketio'); if (io) { io.emit('pricing_updated', {}); io.emit('inventory_updated', {}); } };
const daysFrom = (from, to) => { const out = []; for (let d = from; d <= to && out.length < 366; d = addDays(d, 1)) out.push(d); return out; };
const fail = (res, e, code = 500) => res.status(code).json({ message: e.message || String(e) });

// Searches left this month on the SerpApi plan (free call, not counted).
async function serpAccount(key) {
    const { data } = await axios.get('https://serpapi.com/account.json', { params: { api_key: key }, timeout: 20000 });
    return { plan: data.plan_name || '', left: data.total_searches_left ?? data.plan_searches_left ?? null, perMonth: data.searches_per_month ?? null };
}

router.get('/status', protect, admin, async (req, res) => {
    try {
        const s = await sp.getSettings({ fresh: true });
        const rooms = await Room.find({ isActive: true }).select('title details.startingPrice').lean();
        const key = sp.apiKey(s);
        let account = null;
        if (key && req.query.account === '1') { try { account = await serpAccount(key); } catch (e) { account = { error: 'Could not reach SerpApi' }; } }
        res.json({
            enabled: s.enabled, beatBy: s.beatBy, busyAt: s.busyAt, mrpMarkup: s.mrpMarkup ?? 50, detailDays: s.detailDays, calendarDays: s.calendarDays,
            propertyToken: s.propertyToken, propertyName: s.propertyName, lastRun: s.lastRun || null,
            keyIn: key ? (sp.keyFromEnv() ? 'server' : 'admin') : '',
            account,
            rooms: rooms.map(r => {
                const standard = Number(r.details?.startingPrice) || 0;
                const set = (s.floors || []).find(f => String(f.roomCategory) === String(r._id));
                return { _id: r._id, title: r.title, standard, floor: sp.floorFor(s, r._id, standard), floorSet: !!(set && set.price > 0) };
            }),
        });
    } catch (e) { fail(res, e); }
});

router.put('/settings', protect, superAdmin, async (req, res) => {
    try {
        const b = req.body || {};
        const set = { updatedBy: who(req) };
        if (typeof b.enabled === 'boolean') set.enabled = b.enabled;
        const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v))));
        if (b.beatBy !== undefined && Number.isFinite(Number(b.beatBy))) set.beatBy = int(b.beatBy, 0, 5000);
        if (b.busyAt !== undefined && Number.isFinite(Number(b.busyAt))) set.busyAt = int(b.busyAt, 1, 100);
        if (b.mrpMarkup !== undefined && Number.isFinite(Number(b.mrpMarkup))) set.mrpMarkup = int(b.mrpMarkup, 0, 200);
        if (b.detailDays !== undefined && Number.isFinite(Number(b.detailDays))) set.detailDays = int(b.detailDays, 0, 60);
        if (b.calendarDays !== undefined && Number.isFinite(Number(b.calendarDays))) set.calendarDays = int(b.calendarDays, 0, 365);
        if (Array.isArray(b.floors)) {
            set.floors = b.floors
                .filter(f => mongoose.isValidObjectId(f.roomCategory) && Number(f.price) > 0)
                .map(f => ({ roomCategory: f.roomCategory, price: Math.round(Number(f.price)) }));
        }
        await PricingSettings.updateOne({ key: 'main' }, { $set: set }, { upsert: true });
        sp.clearCache();
        notify(req);
        res.json({ ok: true });
    } catch (e) { fail(res, e); }
});

router.post('/key', protect, superAdmin, async (req, res) => {
    try {
        if (sp.keyFromEnv()) return res.status(400).json({ message: 'The SerpApi key is already set on the server.' });
        const key = String(req.body?.key || '').trim();
        if (!/^[A-Za-z0-9]{20,100}$/.test(key)) return res.status(400).json({ message: 'That does not look like a SerpApi key (letters and numbers, about 64 long).' });
        let account;
        try { account = await serpAccount(key); } catch (e) {
            return res.status(400).json({ message: e.response?.status === 401 ? 'SerpApi did not accept this key.' : 'Could not reach SerpApi to check the key. Try again.' });
        }
        await PricingSettings.updateOne({ key: 'main' }, { $set: { apiKeyEnc: sp.encrypt(key), updatedBy: who(req) } }, { upsert: true });
        sp.clearCache();
        res.json({ ok: true, account });
    } catch (e) { fail(res, e); }
});

router.delete('/key', protect, superAdmin, async (req, res) => {
    try {
        await PricingSettings.updateOne({ key: 'main' }, { $set: { apiKeyEnc: '' } });
        sp.clearCache();
        res.json({ ok: true });
    } catch (e) { fail(res, e); }
});

// Look the hotel up on Google Hotels (one search) so the owner can pick the right listing.
router.get('/find-hotel', protect, superAdmin, async (req, res) => {
    try {
        const s = await sp.getSettings({ fresh: true });
        const key = sp.apiKey(s);
        if (!key) return res.status(400).json({ message: 'Add the SerpApi key first.' });
        const q = String(req.query.q || 'Hotel Bhopal Inn Bhopal').slice(0, 120);
        res.json({ results: await sp.findHotel(q, key) });
    } catch (e) { fail(res, { message: e.response?.data?.error || e.message }, 400); }
});

router.post('/listing', protect, superAdmin, async (req, res) => {
    try {
        const token = String(req.body?.token || '').trim();
        if (!token || token.length > 300) return res.status(400).json({ message: 'Pick a listing.' });
        await PricingSettings.updateOne({ key: 'main' }, { $set: { propertyToken: token, propertyName: String(req.body?.name || '').slice(0, 200), updatedBy: who(req) } }, { upsert: true });
        sp.clearCache();
        res.json({ ok: true });
    } catch (e) { fail(res, e); }
});

// Read platform prices now (uses SerpApi searches).
router.post('/run', protect, superAdmin, async (req, res) => {
    try {
        if (process.env.DEMO_MODE === 'on') return res.status(400).json({ message: 'Platform prices are not read on the demo copy.' });
        const r = await sp.refreshMarket({ by: who(req) });
        notify(req);
        res.status(r.ok ? 200 : 400).json(r);
    } catch (e) { fail(res, e); }
});

// Per night: platform prices, occupancy and each room type's website price and why.
router.get('/board', protect, admin, async (req, res) => {
    try {
        const today = todayIST();
        const from = isDay(req.query.from) && req.query.from >= today ? req.query.from : today;
        const days = Math.min(62, Math.max(1, parseInt(req.query.days, 10) || 14));
        const nights = Array.from({ length: days }, (_, i) => addDays(from, i));
        const [{ rooms, grid }, markets, s] = await Promise.all([
            loadInventory(nights),
            MarketRate.find({ date: { $in: nights } }).lean(),
            sp.getSettings(),
        ]);
        const byDate = Object.fromEntries(markets.map(m => [m.date, m]));
        rooms.sort((a, b) => (Number(a.details?.startingPrice) || 0) - (Number(b.details?.startingPrice) || 0));
        res.json({
            from, today, enabled: s.enabled,
            rooms: rooms.map(r => ({ _id: r._id, title: r.title, standard: Number(r.details?.startingPrice) || 0 })),
            nights: nights.map(d => {
                const m = byDate[d];
                const cells = rooms.map(r => {
                    const c = grid[d][String(r._id)];
                    return { roomId: r._id, price: c.price, source: c.priceSource, rule: c.rule || (c.priceSource === 'manual' ? 'manual' : 'standard'), reason: c.priceSource === 'manual' ? 'Price set by hand' : (c.reason || (s.enabled ? '' : 'Smart pricing is off')), booked: c.booked, blocked: c.blocked || 0, rooms: c.rooms, free: c.free, closed: c.closed };
                });
                const totalRooms = cells.reduce((a, c) => a + c.rooms, 0);
                const used = cells.reduce((a, c) => a + Math.min(c.rooms, c.booked + c.blocked), 0);
                return {
                    date: d,
                    occupancy: totalRooms ? Math.round((used / totalRooms) * 100) : 0,
                    market: m ? { lowest: m.lowest, source: m.lowestSource, sources: m.sources || [], via: m.via, at: m.fetchedAt, by: m.by } : null,
                    cells,
                };
            }),
        });
    } catch (e) { fail(res, e); }
});

// Set (or clear, with price null) the website price for a room type over a range of nights.
router.post('/override', protect, admin, async (req, res) => {
    try {
        const { roomCategory, from, to } = req.body || {};
        const price = req.body?.price === null || req.body?.price === '' ? null : Math.round(Number(req.body?.price));
        if (!mongoose.isValidObjectId(roomCategory) || !isDay(from) || !isDay(to || from)) return res.status(400).json({ message: 'Pick a room type and dates.' });
        if (price !== null && !(price > 0 && price < 1000000)) return res.status(400).json({ message: 'Enter a price in rupees.' });
        const nights = daysFrom(from, to || from);
        await DailyInventory.bulkWrite(nights.map(d => ({
            updateOne: { filter: { roomCategory, date: new Date(`${d}T00:00:00.000Z`) }, update: { $set: { price } }, upsert: true },
        })));
        notify(req);
        res.json({ ok: true, nights: nights.length });
    } catch (e) { fail(res, e); }
});

// Type in the lowest platform price by hand (when it cannot be read automatically, or to correct it).
router.post('/market', protect, admin, async (req, res) => {
    try {
        const { from, to } = req.body || {};
        const price = Math.round(Number(req.body?.price));
        const source = String(req.body?.source || 'Checked by hand').slice(0, 60);
        if (!isDay(from) || !isDay(to || from)) return res.status(400).json({ message: 'Pick the dates.' });
        if (!(price > 0 && price < 1000000)) return res.status(400).json({ message: 'Enter the lowest platform price in rupees.' });
        const nights = daysFrom(from, to || from);
        await MarketRate.bulkWrite(nights.map(d => ({
            updateOne: { filter: { date: d }, update: { $set: { lowest: price, lowestSource: source, sources: [{ name: source, price }], via: 'manual', fetchedAt: new Date(), by: who(req) } }, upsert: true },
        })));
        notify(req);
        res.json({ ok: true, nights: nights.length });
    } catch (e) { fail(res, e); }
});

router.delete('/market/:date', protect, admin, async (req, res) => {
    try {
        if (!isDay(req.params.date)) return res.status(400).json({ message: 'Bad date.' });
        await MarketRate.deleteOne({ date: req.params.date });
        notify(req);
        res.json({ ok: true });
    } catch (e) { fail(res, e); }
});

module.exports = router;
