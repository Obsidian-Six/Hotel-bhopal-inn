// Google reviews → Guest Reviews tab.
// Every 30 minutes asks Google (Places API, same key the website uses) for the newest reviews of the hotel
// and saves any new one. Google only gives the 5 newest each time, so checking often means none are missed
// unless more than 5 arrive within 30 minutes. Needs GOOGLE_PLACES_API_KEY + GOOGLE_PLACE_ID. GOOGLE_REVIEW_SYNC=off disables.
const axios = require('axios');
const GuestReview = require('../models/GuestReview');
const { saveReview, reviewAge } = require('./reviews');

const state = { lastCheckAt: null, lastOkAt: null, lastError: '', lastAdded: 0, configured: false, rating: null, total: null };

const fetchNewest = async () => {
    const key = process.env.GOOGLE_PLACES_API_KEY, placeId = process.env.GOOGLE_PLACE_ID;
    state.configured = !!(key && placeId);
    if (!state.configured) throw new Error('Google is not set up on the server (GOOGLE_PLACES_API_KEY and GOOGLE_PLACE_ID are missing).');
    const { data } = await axios.get('https://maps.googleapis.com/maps/api/place/details/json', {
        params: { place_id: placeId, fields: 'name,rating,user_ratings_total,reviews,url', reviews_sort: 'newest', reviews_no_translations: true, key },
        timeout: 20000
    });
    if (data.status && data.status !== 'OK') throw new Error(`Google said ${data.status}${data.error_message ? ': ' + data.error_message : ''}`);
    const r = data.result || {};
    state.rating = r.rating ?? null;
    state.total = r.user_ratings_total ?? null;
    return { reviews: r.reviews || [], url: r.url || '' };
};

const syncGoogleReviews = async (io, { quiet = false } = {}) => {
    state.lastCheckAt = new Date();
    try {
        const { reviews, url } = await fetchNewest();
        let added = 0;
        for (const g of reviews) {
            const when = new Date((g.time || 0) * 1000 || Date.now());
            const name = String(g.author_name || '').trim();
            const text = String(g.text || '').trim().slice(0, 5000);
            const rating = Number(g.rating) || null;
            // Same review seen before (Google gives the same 5 again and again)
            if (await GuestReview.exists({ platform: 'Google', guestName: name, reviewDate: when })) continue;
            if (await GuestReview.exists({ platform: 'Google', guestName: name, rating, text })) continue;
            const age = reviewAge(when);
            await saveReview({ platform: 'Google', guestName: name, rating, outOf: 5, text, title: '', reviewDate: when, link: url },
                io, { quiet: quiet || age.quiet, oldNote: age.oldNote || '' });
            added++;
        }
        state.lastOkAt = new Date(); state.lastError = ''; state.lastAdded = added;
        return { added, seen: reviews.length };
    } catch (e) {
        state.lastError = String(e.response?.data?.error_message || e.message || e).slice(0, 300);
        throw e;
    }
};

const startGoogleReviewSync = (app) => {
    state.configured = !!(process.env.GOOGLE_PLACES_API_KEY && process.env.GOOGLE_PLACE_ID);
    if (!state.configured) { console.log('[google-reviews] not set up (no GOOGLE_PLACES_API_KEY / GOOGLE_PLACE_ID)'); return; }
    const tick = () => syncGoogleReviews(app.get('socketio'))
        .then(r => { if (r.added) console.log(`[google-reviews] saved ${r.added} new`); })
        .catch(e => console.error('[google-reviews]', e.message));
    setTimeout(tick, 60 * 1000);
    setInterval(tick, 30 * 60 * 1000);
};

module.exports = { syncGoogleReviews, startGoogleReviewSync, googleState: state };
