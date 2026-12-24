const express = require('express');
const SiteStat = require('../models/SiteStat');
const BlogPost = require('../models/BlogPost');
const { protect, admin } = require('../middleware/auth');
const { istDay } = require('../utils/autoCheckout');

const router = express.Router();

const EVENTS = ['view', 'checkout', 'booked', 'whatsapp', 'call'];
const SOURCES = ['google', 'google-profile', 'bing', 'instagram', 'facebook', 'whatsapp', 'youtube', 'ai', 'travel-site', 'direct', 'other'];
const PAGES = ['/', '/rooms', '/rooms/double-deluxe', '/rooms/super-deluxe', '/rooms/balcony-deluxe', '/booking', '/banquet',
    '/offers', '/gallery', '/about', '/contact', '/faq', '/blog', '/privacy', '/terms', '/refund'];
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|curl|wget|python/i;

// Unknown addresses are counted together, so nobody can fill the database with made-up pages.
const pageKey = async (path) => {
    const p = String(path || '').toLowerCase().slice(0, 150).replace(/(.)\/+$/, '$1');
    if (PAGES.includes(p)) return p;
    const slug = (p.match(/^\/blog\/([a-z0-9-]+)$/) || [])[1];
    if (slug && await BlogPost.exists({ slug, status: 'published' })) return p;
    return 'other';
};

const add = (day, kind, key) => SiteStat.updateOne({ day, kind, key }, { $inc: { n: 1 } }, { upsert: true });

// At most 60 counts a minute from one address. Addresses stay in memory for that minute and are never saved.
let hits = new Map();
setInterval(() => { hits = new Map(); }, 60000).unref();
const tooMany = (req) => {
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim();
    const n = (hits.get(ip) || 0) + 1;
    hits.set(ip, n);
    return n > 60;
};

// POST /api/stats/hit  { event, path, source } - sent by the website itself. source comes only with the first page of a visit.
router.post('/hit', async (req, res) => {
    res.status(204).end();
    try {
        const { event, path, source } = req.body || {};
        if (!EVENTS.includes(event) || BOT.test(req.headers['user-agent'] || 'bot') || tooMany(req)) return;
        const day = istDay(new Date());
        const jobs = [add(day, 'event', event)];
        if (event === 'view') {
            const page = await pageKey(path);
            jobs.push(add(day, 'page', page));
            if (SOURCES.includes(source)) jobs.push(add(day, 'event', 'visit'), add(day, 'source', source), add(day, 'landing', page));
        }
        await Promise.all(jobs);
    } catch (err) {
        console.error('[stats] count not saved:', err.message);
    }
});

// GET /api/stats/summary?days=28 - totals for the admin page
router.get('/summary', protect, admin, async (req, res) => {
    try {
        const days = Math.min(Math.max(parseInt(req.query.days, 10) || 28, 1), 365);
        const list = Array.from({ length: days }, (_, i) => istDay(Date.now() - (days - 1 - i) * 86400000));
        const [rows, first] = await Promise.all([
            SiteStat.find({ day: { $gte: list[0] } }).lean(),
            SiteStat.findOne().sort({ day: 1 }).lean()
        ]);
        const byDay = Object.fromEntries(list.map((day) => [day, { day, visit: 0, view: 0, booking: 0, checkout: 0, booked: 0, whatsapp: 0, call: 0 }]));
        const sums = { source: {}, page: {}, landing: {} };
        for (const r of rows) {
            const d = byDay[r.day];
            if (!d) continue;
            if (r.kind === 'event') d[r.key] = r.n;
            else sums[r.kind][r.key] = (sums[r.kind][r.key] || 0) + r.n;
            if (r.kind === 'page' && r.key === '/booking') d.booking = r.n;
        }
        const top = (o) => Object.entries(o).map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n).slice(0, 15);
        const daily = Object.values(byDay);
        const totals = daily.reduce((t, d) => { for (const k in t) t[k] += d[k]; return t; },
            { visit: 0, view: 0, booking: 0, checkout: 0, booked: 0, whatsapp: 0, call: 0 });
        res.json({ since: first?.day || null, totals, daily, sources: top(sums.source), pages: top(sums.page), landings: top(sums.landing) });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;
