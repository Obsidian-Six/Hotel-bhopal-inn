// Adds the starter articles in content/blogSeed.js as DRAFTS, each only once ever.
// A small record remembers which were added, so a draft staff delete does not come back.
const mongoose = require('mongoose');
const BlogPost = require('../models/BlogPost');
const SEED = require('../content/blogSeed');

const SeedMark = mongoose.models.BlogSeedMark
    || mongoose.model('BlogSeedMark', new mongoose.Schema({ slug: { type: String, unique: true } }, { timestamps: true }));

module.exports = async function seedBlogDrafts() {
    if (process.env.DEMO_MODE === 'on') return;
    let added = 0;
    for (const post of SEED) {
        try {
            if (await SeedMark.exists({ slug: post.slug })) continue;
            if (!(await BlogPost.exists({ slug: post.slug }))) {
                await BlogPost.create({ ...post, status: 'draft', source: 'auto' });
                added += 1;
            }
            await SeedMark.create({ slug: post.slug });
        } catch (err) {
            console.error('[blog] could not add starter draft', post.slug, err.message);
        }
    }
    if (added) console.log(`[blog] added ${added} starter article draft(s) for review in Admin > Blog`);
};
