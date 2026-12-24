// Smart pricing: the website price for each room type and night.
//
// 1. Once a day (6 AM India time) we read what the booking platforms (MakeMyTrip, Goibibo,
//    Booking.com, Agoda, ...) charge for the hotel, through Google Hotels' price comparison
//    (SerpApi). Near nights are read platform by platform; later nights from Google's price calendar.
// 2. The booking engine works out each night's price live, from that platform price and how full
//    the hotel is right now:
//      - quiet night (under "busyAt" % booked): lowest platform price minus "beatBy", but never above
//        the standard rate and never below the room's floor price;
//      - busy night (at or above "busyAt" %): the standard rate. A cheap platform price does not pull
//        the price down when rooms are filling up anyway.
//      - no platform price for the night: the standard rate.
//    Google shows the price of the hotel's cheapest room, so other room types keep their usual gap
//    above the cheapest one.
// 3. A price typed by hand in the Inventory Calendar or the Smart Pricing screen always wins.
const crypto = require('crypto');
const axios = require('axios');
const { PricingSettings, MarketRate } = require('../models/SmartPricing');

const DAY = 86400000;
const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const FLOOR_SHARE = 0.7; // default floor: 70% of the standard rate
// The hotel's own website, if Google ever lists it, is not a "platform": we never chase our own price.
const OWN_SITE = /bhopal\s*inn|hotelbhopalinn|official\s*site/i;

// ---------- settings ----------
let cache = null, cacheAt = 0;
async function getSettings({ fresh } = {}) {
    if (!fresh && cache && Date.now() - cacheAt < 60000) return cache;
    let s = await PricingSettings.findOne({ key: 'main' }).lean();
    if (!s) s = (await PricingSettings.create({ key: 'main' })).toObject();
    cache = s; cacheAt = Date.now();
    return s;
}
const clearCache = () => { cache = null; };

// ---------- the SerpApi key (from .env, or saved encrypted from the admin) ----------
const secretKey = () => {
    const base = process.env.JWT_SECRET || '';
    return base.length >= 16 ? crypto.createHash('sha256').update(`serpapi-key|${base}`).digest() : null;
};
const encrypt = (text) => {
    const k = secretKey();
    if (!k) throw new Error('The server has no JWT_SECRET set, so the key cannot be stored safely.');
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', k, iv);
    const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
    return `g1:${iv.toString('hex')}:${c.getAuthTag().toString('hex')}:${enc.toString('hex')}`;
};
const decrypt = (text) => {
    try {
        const k = secretKey();
        const [v, iv, tag, enc] = String(text || '').split(':');
        if (!k || v !== 'g1') return '';
        const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'hex'));
        d.setAuthTag(Buffer.from(tag, 'hex'));
        return Buffer.concat([d.update(Buffer.from(enc, 'hex')), d.final()]).toString('utf8');
    } catch (e) { return ''; }
};
const keyFromEnv = () => !!(process.env.SERPAPI_KEY || '').trim();
const apiKey = (s) => (process.env.SERPAPI_KEY || '').trim() || decrypt(s?.apiKeyEnc);

// The room's standard rate on our website: its website price if one is set, otherwise the normal nightly rate
// (which the front desk keeps using).
const websiteRate = (room) => Number(room?.details?.websitePrice) || Number(room?.details?.startingPrice) || 0;

// ---------- the pricing rule (pure, so it is easy to test) ----------
// The crossed-out price shown above the selling price (rounded up to ₹100). 0 = none.
function mrpFor(price, s) {
    const m = Number(s?.mrpMarkup ?? 50);
    if (!(m > 0) || !(price > 0)) return 0;
    return Math.ceil((price * (1 + m / 100)) / 100) * 100;
}

// Prices end in 9 (₹1,849 rather than ₹1,853), rounded down.
const tidy = (n) => Math.max(0, Math.floor(n / 10) * 10 - 1);

function floorFor(s, roomId, standard) {
    const f = (s.floors || []).find(x => String(x.roomCategory) === String(roomId));
    return f && Number(f.price) > 0 ? Number(f.price) : Math.round(standard * FLOOR_SHARE);
}

/**
 * Price for one room type on one night.
 * standard: the room's normal rate; gap: how much more than the cheapest room type it normally costs;
 * market: lowest platform price for the hotel that night (or null); occupancy: % booked (0-100).
 */
function decidePrice({ standard, gap = 0, floor, market, occupancy, settings }) {
    const s = settings || {};
    if (!s.enabled) return { price: standard, rule: 'standard', reason: 'Smart pricing is off' };
    if (market === null || market === undefined || !(market > 0)) return { price: standard, rule: 'standard', reason: 'No platform price for this night' };
    const busyAt = Number.isFinite(Number(s.busyAt)) ? Number(s.busyAt) : 60;
    if (occupancy >= busyAt) return { price: standard, rule: 'busy', reason: `${Math.round(occupancy)}% booked, so the standard rate stays` };
    const target = market + gap - (Number(s.beatBy) || 0);
    let price = Math.min(standard, tidy(target));
    let reason = `₹${Number(s.beatBy) || 0} below the lowest platform price`;
    if (price >= standard) reason = 'Platforms are dearer, so the standard rate is already the best price';
    if (price < floor) { price = floor; reason = 'Held at the floor price'; }
    return { price, rule: price === standard ? 'standard' : price === floor ? 'floor' : 'beat', reason };
}

// Prices for every room type on the given nights. `grid[night][roomId]` must already carry
// { booked, blocked, rooms } and the standard rate; `hotel[night]` the hotel-wide { used, rooms }.
async function applySmartPrices({ nights, rooms, grid, hotel }) {
    const s = await getSettings();
    if (!s.enabled) return;
    const markets = await MarketRate.find({ date: { $in: nights } }).lean();
    const byDate = Object.fromEntries(markets.map(m => [m.date, m]));
    const cheapest = Math.min(...rooms.map(r => Number(r.details?.startingPrice) || Infinity));
    for (const night of nights) {
        const m = byDate[night];
        const h = hotel[night];
        const hotelOcc = h && h.rooms ? (h.used / h.rooms) * 100 : 0;
        for (const room of rooms) {
            const id = String(room._id);
            const cell = grid[night][id];
            if (!cell || cell.priceSource === 'manual') continue;
            const standard = websiteRate(room);
            if (!standard) continue;
            const usual = Number(room.details?.startingPrice) || standard;
            const typeOcc = cell.rooms ? ((cell.booked + (cell.blocked || 0)) / cell.rooms) * 100 : 0;
            const occupancy = Math.max(typeOcc, hotelOcc);
            const d = decidePrice({
                standard, gap: Number.isFinite(cheapest) ? usual - cheapest : 0,
                floor: floorFor(s, id, standard), market: m ? m.lowest : null, occupancy, settings: s,
            });
            cell.price = d.price;
            cell.priceSource = d.rule === 'beat' || d.rule === 'floor' ? 'smart' : 'standard';
            cell.rule = d.rule;
            cell.reason = d.reason;
            cell.occupancy = Math.round(occupancy);
            cell.market = m ? { lowest: m.lowest, source: m.lowestSource, via: m.via, at: m.fetchedAt } : null;
        }
    }
}

// ---------- reading platform prices (SerpApi: Google Hotels) ----------
const SERP = 'https://serpapi.com/search.json';
const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : null);
// Taxes-included nightly price from a SerpApi rate_per_night / price entry.
const nightly = (r) => r ? (num(r.extracted_after_taxes_fees) ?? num(r.extracted_lowest) ?? num(r.extracted_display_price) ?? num(r.extracted_before_taxes_fees)) : null;

async function serp(params, key) {
    const { data } = await axios.get(SERP, { params: { ...params, api_key: key, currency: 'INR', gl: 'in', hl: 'en' }, timeout: 60000 });
    if (data && data.error) throw new Error(data.error);
    return data;
}

// Find the hotel on Google Hotels, so the owner can pick the right listing once.
async function findHotel(q, key) {
    const ci = addDays(todayIST(), 7);
    const data = await serp({ engine: 'google_hotels', q, check_in_date: ci, check_out_date: addDays(ci, 1), adults: 2 }, key);
    const list = [];
    if (data.property_token) list.push({ name: data.name, token: data.property_token, address: data.address || '', rating: data.overall_rating || null });
    for (const p of data.properties || []) {
        if (p.property_token) list.push({ name: p.name, token: p.property_token, address: p.address || p.description || '', rating: p.overall_rating || null, price: nightly(p.rate_per_night) });
    }
    return list.slice(0, 10);
}

// Every platform's price for a one-night stay starting `date`.
async function platformsForNight(date, s, key) {
    const data = await serp({
        engine: 'google_hotels', q: s.propertyName || 'Hotel Bhopal Inn Bhopal', property_token: s.propertyToken,
        check_in_date: date, check_out_date: addDays(date, 1), adults: 2,
    }, key);
    const seen = new Map();
    let ownSiteListed = false;
    for (const p of [...(data.featured_prices || []), ...(data.prices || [])]) {
        const name = String(p.source || '').trim();
        const price = nightly(p.rate_per_night);
        if (!name || !price) continue;
        if (OWN_SITE.test(name)) { ownSiteListed = true; continue; }
        if (!seen.has(name) || seen.get(name) > price) seen.set(name, price);
    }
    const sources = [...seen.entries()].map(([name, price]) => ({ name, price })).sort((a, b) => a.price - b.price);
    return { sources, ownSiteListed };
}

// Google's price calendar: one best price per night, one search for the whole range.
async function calendarPrices(from, to, s, key) {
    const data = await serp({ engine: 'google_hotels_price_calendar', property_token: s.propertyToken, start_date: from, end_date: to, adults: 2 }, key);
    return (data.prices || []).map(p => ({ date: p.date, price: nightly(p) })).filter(p => p.date && p.price);
}

let running = false;
async function refreshMarket({ by = 'Daily check' } = {}) {
    if (running) return { ok: false, message: 'A price check is already running.' };
    running = true;
    const s = await getSettings({ fresh: true });
    const key = apiKey(s);
    const result = { ok: true, searches: 0, nights: 0, failed: 0, message: '' };
    try {
        if (!key) throw new Error('Add the SerpApi key first.');
        if (!s.propertyToken) throw new Error('Pick the hotel\'s Google listing first.');
        const today = todayIST();
        const detailDays = Math.min(60, Math.max(0, Number(s.detailDays) || 0));
        const calendarDays = Math.min(365, Math.max(detailDays, Number(s.calendarDays) || 0));
        let ownSiteListed = false;
        const save = (date, set) => MarketRate.updateOne({ date }, { $set: { ...set, fetchedAt: new Date(), by } }, { upsert: true });

        for (let i = 0; i < detailDays; i++) {
            const date = addDays(today, i);
            try {
                const r = await platformsForNight(date, s, key);
                result.searches++;
                ownSiteListed = ownSiteListed || r.ownSiteListed;
                if (!r.sources.length) continue;
                await save(date, { lowest: r.sources[0].price, lowestSource: r.sources[0].name, sources: r.sources, via: 'platforms' });
                result.nights++;
            } catch (e) {
                result.searches++; result.failed++;
                if (result.failed >= 3 && result.nights === 0) throw e; // key or listing is wrong: stop spending searches
            }
        }
        // The calendar cannot leave our own website out. If Google lists our site, a calendar price may be
        // our own price, and following it would walk the price down every day, so it is skipped then.
        if (calendarDays > detailDays && !ownSiteListed) {
            const from = addDays(today, detailDays);
            const to = addDays(today, calendarDays - 1);
            const days = await calendarPrices(from, to, s, key);
            result.searches++;
            for (const d of days) {
                if (d.date < from || d.date > to) continue;
                await save(d.date, { lowest: d.price, lowestSource: 'Google Hotels (best price)', sources: [], via: 'calendar' });
                result.nights++;
            }
        }
        result.message = `Read platform prices for ${result.nights} night${result.nights === 1 ? '' : 's'} (${result.searches} searches${result.failed ? `, ${result.failed} failed` : ''}).`;
        if (ownSiteListed) result.message += ' Google also lists the hotel website, so nights after the first few are not read from Google\'s price calendar.';
    } catch (e) {
        result.ok = false;
        const status = e.response?.status;
        result.message = status === 401 ? 'SerpApi did not accept the key.' : status === 429 ? 'SerpApi monthly searches are used up.' : (e.response?.data?.error || e.message);
    } finally {
        running = false;
        await PricingSettings.updateOne({ key: 'main' }, { $set: { lastRun: { at: new Date(), ok: result.ok, searches: result.searches, nights: result.nights, message: result.message } } });
        clearCache();
    }
    return result;
}

// Daily at 6 AM India time. SMART_PRICING=off disables it.
function startSmartPricing(app) {
    const cron = require('node-cron');
    cron.schedule('0 6 * * *', async () => {
        try {
            const s = await getSettings({ fresh: true });
            if (!s.enabled || !s.propertyToken || !apiKey(s)) return;
            const r = await refreshMarket();
            console.log('Smart pricing:', r.message);
            const io = app && app.get('socketio');
            if (io) io.emit('pricing_updated', {});
        } catch (e) { console.error('Smart pricing failed:', e.message); }
    }, { timezone: 'Asia/Kolkata' });
}

module.exports = {
    getSettings, clearCache, encrypt, apiKey, keyFromEnv,
    websiteRate, decidePrice, floorFor, applySmartPrices, tidy, mrpFor,
    findHotel, refreshMarket, startSmartPricing, FLOOR_SHARE,
};
