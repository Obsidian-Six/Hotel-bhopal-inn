// Runs at start-up: gives articles that still show a photo of the hotel a Bhopal or topic photo instead,
// and adds photos inside the first nine articles. Each article is changed once only, so staff can still
// pick any photo afterwards. What the article had before is kept in the blogphotoswaps collection.
const mongoose = require('mongoose');
const BlogPost = require('../models/BlogPost');
const { photoOf, isHotelPhoto, pickCover } = require('./blogPhotos');

const Swap = mongoose.models.BlogPhotoSwap
    || mongoose.model('BlogPhotoSwap', new mongoose.Schema({
        slug: { type: String, unique: true },
        before: { coverImage: String, coverAlt: String, body: String },
        done: { type: Boolean, default: false },
    }, { timestamps: true }));

// slug -> cover, and photos to place right after a line of the article.
const PLAN = {
    'cheap-hotels-near-rani-kamlapati-railway-station-how-to-get-the-best-deal': {
        cover: 'taj-ul-masajid-lake',
        inside: [['## Getting from the station to the hotel', 'train-bhopal'], ['## Nearby', 'city-of-lakes']],
    },
    'hotel-near-rani-kamlapati-railway-station': {
        cover: 'train-habibganj',
        inside: [['## Nearby, once you have rested', 'upper-lake-boat']],
    },
    'birthday-room-decoration-in-bhopal': {
        cover: 'birthday-cake',
        inside: [['## Make an evening of it', 'candle-petals']],
    },
    'places-to-visit-in-bhopal-near-rani-kamlapati-railway-station': {
        cover: 'upper-lake-boats',
        inside: [['## Van Vihar National Park, about 35 to 40 minutes', 'van-vihar-sunset'], ['## Old Bhopal in the evening', 'taj-ul-masajid-arch']],
    },
    'things-to-do-in-bhopal-in-2-days': {
        cover: 'taj-ul-masajid-dusk',
        inside: [['## Day 1: lakes and museums', 'upper-lake-dawn'], ['## Day 2: history and the old city', 'moti-masjid']],
    },
    'famous-food-in-bhopal-and-where-to-try-it': {
        cover: 'kebabs',
        inside: [['## Breakfast: poha and jalebi', 'poha'], ['## Old-city favourites', 'biryani'], ['## Sweets and snacks', 'jalebi-making'], ['## Bhopali paan', 'paan']],
    },
    'candle-light-dinner-in-bhopal-for-couples': { cover: 'candle-dinner', inside: [] },
    'birthday-party-hall-in-bhopal-for-small-groups': {
        cover: 'birthday-cupcakes',
        inside: [['## What fits in the hall', 'party-balloons']],
    },
    'one-day-trip-from-bhopal': {
        cover: 'sanchi-gateway',
        inside: [['## Bhojpur Temple', 'bhojpur-temple'], ['## Bhimbetka rock shelters', 'bhimbetka-painting'], ['## Sanchi Stupa', 'sanchi-stupa']],
    },
};

const pathOf = (name) => `/photos/blog/${name}.webp`;

const addInside = (body, inside) => {
    let out = String(body || '');
    for (const [heading, name] of inside) {
        const photo = photoOf(pathOf(name));
        if (!photo || out.includes(photo.path)) continue;
        // Only when that heading is still there exactly as written.
        const lines = out.split('\n');
        const at = lines.findIndex((l) => l.trim() === heading);
        if (at === -1) continue;
        lines.splice(at + 1, 0, '', `![${photo.alt}](${photo.path})`);
        out = lines.join('\n');
    }
    return out;
};

module.exports = async function swapBlogPhotos() {
    const posts = await BlogPost.find({ coverImage: /^\/photos\/[^/]+$/, source: 'auto' });
    const covers = (await BlogPost.find({}, 'coverImage')).map((p) => p.coverImage);
    let changed = 0;
    for (const post of posts) {
        try {
            if (!isHotelPhoto(post.coverImage) || await Swap.exists({ slug: post.slug, done: true })) continue;
            const plan = PLAN[post.slug];
            const cover = plan ? photoOf(pathOf(plan.cover)) : pickCover(post, covers);
            const before = { coverImage: post.coverImage, coverAlt: post.coverAlt, body: post.body };
            await Swap.updateOne({ slug: post.slug }, { $setOnInsert: { before } }, { upsert: true });
            // Matches only if nobody edited the article in the meantime.
            const r = await BlogPost.updateOne(
                { _id: post._id, updatedAt: post.updatedAt },
                { $set: { coverImage: cover.path, coverAlt: cover.alt, body: plan ? addInside(post.body, plan.inside) : post.body } },
            );
            if (!r.modifiedCount) continue;
            await Swap.updateOne({ slug: post.slug }, { $set: { done: true } });
            covers.push(cover.path);
            changed += 1;
        } catch (err) {
            console.error('[blog] could not change the photos of', post.slug, err.message);
        }
    }
    if (changed) console.log(`[blog] gave ${changed} article(s) Bhopal and topic photos instead of hotel photos`);
};
