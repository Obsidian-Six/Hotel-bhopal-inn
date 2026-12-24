// The blog's own photo library: Bhopal, food and celebration photos that may be reused (content/blogPhotos.json,
// files in frontend/public/photos/blog). The owner asked that articles don't show photos of the hotel (Dec 2026).
// Every photo carries its photographer and licence, which the pages must show beside it.
const LIBRARY = require('../content/blogPhotos.json');

const BY_PATH = new Map(LIBRARY.map((p) => [p.path, p]));
const photoOf = (path) => BY_PATH.get(String(path || '')) || null;

// Photos of the hotel itself live directly in /photos/.
const isHotelPhoto = (path) => /^\/photos\/[^/]+$/.test(String(path || ''));

const KIND_FOR_CATEGORY = { Celebrations: 'celebration', Food: 'food' };

// How many photos share a topic word: a rare one ("ujjain") says more than a common one ("day trip").
const TOPIC_COUNT = new Map();
for (const p of LIBRARY) for (const t of p.topics) TOPIC_COUNT.set(t, (TOPIC_COUNT.get(t) || 0) + 1);

// The best photo for an article: topic words found in its title, search phrase and tags count most,
// then photos of the right kind, then the one used least so far. Food and celebration articles only
// get photos of their own kind.
const pickCover = (post, usedCovers = []) => {
    const words = ` ${[post.title, post.keyword, ...(post.tags || [])].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
    const kind = KIND_FOR_CATEGORY[post.category] || 'place';
    const used = (path) => usedCovers.filter((c) => c === path).length;
    let best = null;
    for (const p of LIBRARY) {
        if (kind !== 'place' && p.kind !== kind) continue;
        const topic = p.topics.reduce((sum, t) => sum + (words.includes(` ${t.replace(/[^a-z0-9]+/g, ' ')} `) ? 1 + 4 / TOPIC_COUNT.get(t) : 0), 0);
        const score = topic * 2 + (p.kind === kind ? 4 : 0) - used(p.path) * 3;
        if (!best || score > best.score) best = { score, photo: p };
    }
    return best.photo;
};

// Credits for the photos one article uses, keyed by path (the website shows them under each photo).
const creditsFor = (post) => {
    const out = {};
    for (const p of LIBRARY) {
        if (post.coverImage === p.path || String(post.body || '').includes(p.path)) {
            out[p.path] = { caption: p.caption, credit: p.credit, license: p.license, licenseUrl: p.licenseUrl, source: p.source };
        }
    }
    return out;
};

module.exports = { LIBRARY, photoOf, isHotelPhoto, pickCover, creditsFor };
