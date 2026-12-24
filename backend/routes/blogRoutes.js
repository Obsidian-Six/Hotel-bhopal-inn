// Blog articles for hotelbhopalinn.com/blog.
// Public: list and read published articles. Staff (admin): write, edit, publish, delete.
// Writing assistant (daily job): with the X-Blog-Key header (BLOG_API_KEY in .env) it can only
// add DRAFTS and list titles; a person still reads and publishes every article.
const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const { protect, admin } = require('../middleware/auth');
const BlogPost = require('../models/BlogPost');
const { slugify, excerptOf, readingMinutes } = require('../utils/blogText');
const { optimizeImage } = require('../utils/imageOptimizer');
const { LIBRARY, isHotelPhoto, pickCover, creditsFor } = require('../utils/blogPhotos');

const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => cb(null, 'uploads/'),
        filename: (req, file, cb) => cb(null, `blog-${Date.now()}${path.extname(file.originalname).toLowerCase()}`),
    }),
    limits: { fileSize: 12 * 1024 * 1024 },
    fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

const blogKey = (req, res, next) => {
    const key = process.env.BLOG_API_KEY || '';
    const sent = req.headers['x-blog-key'];
    if (key.length >= 24 && typeof sent === 'string' && sent.length === key.length
        && crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(key))) {
        req.user = { _id: null, role: 'blog-writer' };
        return next();
    }
    return res.status(401).json({ message: 'Blog key missing or wrong' });
};

const EDITABLE = ['title', 'metaTitle', 'metaDescription', 'excerpt', 'body', 'coverImage', 'coverAlt', 'category', 'tags', 'keyword', 'faqs', 'cta', 'author'];
const pick = (src) => {
    const out = {};
    for (const k of EDITABLE) if (src[k] !== undefined) out[k] = src[k];
    if (typeof out.tags === 'string') out.tags = out.tags.split(',').map((t) => t.trim()).filter(Boolean);
    if (Array.isArray(out.faqs)) out.faqs = out.faqs.filter((f) => f && f.q && f.a).map((f) => ({ q: String(f.q), a: String(f.a) }));
    return out;
};

const uniqueSlug = async (wanted, exceptId) => {
    const base = slugify(wanted) || `post-${Date.now()}`;
    let slug = base;
    for (let i = 2; await BlogPost.exists({ slug, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }); i += 1) slug = `${base}-${i}`;
    return slug;
};

// Articles written by the assistant never go out with a photo of the hotel (or none): they get the
// best match from the blog photo library instead.
const topicCover = async (post) => {
    if (post.coverImage && !isHotelPhoto(post.coverImage)) return {};
    const used = (await BlogPost.find({}, 'coverImage')).map((p) => p.coverImage);
    const photo = pickCover(post, used);
    return { coverImage: photo.path, coverAlt: photo.alt };
};

const card = (p) => ({
    _id: p._id, title: p.title, slug: p.slug, excerpt: excerptOf(p), coverImage: p.coverImage, coverAlt: p.coverAlt,
    category: p.category, tags: p.tags, publishedAt: p.publishedAt, updatedAt: p.updatedAt, minutes: readingMinutes(p.body),
});

// ---- Public ----
router.get('/', async (req, res) => {
    try {
        const q = { status: 'published' };
        if (req.query.category) q.category = String(req.query.category);
        const posts = await BlogPost.find(q).sort({ publishedAt: -1 }).limit(Math.min(Number(req.query.limit) || 60, 200));
        res.json(posts.map(card));
    } catch (err) { res.status(500).json({ message: err.message }); }
});

// ---- Writing assistant (key) ----
// The owner approved the daily assistant publishing on its own (Dec 2026). BLOG_AUTO_PUBLISH=off in .env
// takes that back: the key can then only add drafts. The key can never edit or delete an article.
const AUTO_PUBLISH = String(process.env.BLOG_AUTO_PUBLISH || 'on').toLowerCase() !== 'off';

router.get('/drafts/titles', blogKey, async (req, res) => {
    const posts = await BlogPost.find({}, 'title slug keyword status category createdAt').sort({ createdAt: -1 }).limit(500);
    res.json(posts);
});

// The photos an article may use, with how often each is already a cover.
router.get('/drafts/photos', blogKey, async (req, res) => {
    const used = (await BlogPost.find({}, 'coverImage')).map((p) => p.coverImage);
    res.json(LIBRARY.map((p) => ({ path: p.path, alt: p.alt, kind: p.kind, topics: p.topics, timesUsed: used.filter((c) => c === p.path).length })));
});

router.post('/drafts', blogKey, async (req, res) => {
    try {
        const data = pick(req.body || {});
        if (!data.title || !data.body) return res.status(400).json({ message: 'title and body are required' });
        if (data.keyword && await BlogPost.exists({ keyword: data.keyword })) {
            return res.status(409).json({ message: `An article for "${data.keyword}" already exists` });
        }
        const publish = req.body.publish === true && AUTO_PUBLISH;
        const post = await BlogPost.create({
            ...data, ...(await topicCover(data)), slug: await uniqueSlug(req.body.slug || data.title), source: 'auto',
            status: publish ? 'published' : 'draft', ...(publish ? { publishedAt: new Date() } : {}),
        });
        res.status(201).json({ _id: post._id, slug: post.slug, status: post.status });
    } catch (err) { res.status(400).json({ message: err.message }); }
});

// Drafts waiting to go live, oldest first (the starter articles and anything staff saved as a draft).
router.get('/drafts/queue', blogKey, async (req, res) => {
    const posts = await BlogPost.find({ status: 'draft' }, 'title slug keyword category source createdAt updatedAt').sort({ createdAt: 1 }).limit(100);
    res.json({ autoPublish: AUTO_PUBLISH, drafts: posts });
});

// Publish one waiting draft as it is.
router.post('/drafts/:id/publish', blogKey, async (req, res) => {
    try {
        if (!AUTO_PUBLISH) return res.status(403).json({ message: 'Publishing by the assistant is switched off (BLOG_AUTO_PUBLISH=off)' });
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Draft not found' });
        const draft = await BlogPost.findOne({ _id: req.params.id, status: 'draft' });
        const cover = draft?.source === 'auto' ? await topicCover(draft) : {};
        const post = await BlogPost.findOneAndUpdate(
            { _id: req.params.id, status: 'draft' },
            { ...cover, status: 'published', publishedAt: new Date() },
            { new: true },
        );
        if (!post) return res.status(404).json({ message: 'Draft not found, or already published' });
        res.json({ _id: post._id, slug: post.slug, status: post.status });
    } catch (err) { res.status(400).json({ message: err.message }); }
});

// ---- Staff ----
router.get('/admin/list', protect, admin, async (req, res) => {
    const posts = await BlogPost.find().sort({ status: 1, updatedAt: -1 });
    res.json(posts);
});

router.post('/admin/image', protect, admin, upload.single('image'), async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'Please choose a photo' });
    await optimizeImage(req.file.path);
    res.json({ url: `/uploads/${req.file.filename}` });
});

router.post('/', protect, admin, async (req, res) => {
    try {
        const data = pick(req.body || {});
        if (!data.title) return res.status(400).json({ message: 'Title is required' });
        const publish = req.body.status === 'published';
        const post = await BlogPost.create({
            ...data, slug: await uniqueSlug(req.body.slug || data.title),
            status: publish ? 'published' : 'draft', publishedAt: publish ? new Date() : undefined, source: 'staff',
        });
        res.status(201).json(post);
    } catch (err) { res.status(400).json({ message: err.message }); }
});

router.put('/:id', protect, admin, async (req, res) => {
    try {
        const post = await BlogPost.findById(req.params.id);
        if (!post) return res.status(404).json({ message: 'Article not found' });
        Object.assign(post, pick(req.body || {}));
        // The address can change only while it is a draft, so published links never break.
        if (req.body.slug && post.status === 'draft') post.slug = await uniqueSlug(req.body.slug, post._id);
        if (req.body.status === 'published' && post.status !== 'published') {
            post.status = 'published';
            post.publishedAt = post.publishedAt || new Date();
        } else if (req.body.status === 'draft') {
            post.status = 'draft';
        }
        await post.save();
        res.json(post);
    } catch (err) { res.status(400).json({ message: err.message }); }
});

router.delete('/:id', protect, admin, async (req, res) => {
    await BlogPost.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
});

// Read one article. Staff can preview drafts by id.
router.get('/:slug', async (req, res) => {
    const post = await BlogPost.findOne({ slug: String(req.params.slug).toLowerCase(), status: 'published' });
    if (!post) return res.status(404).json({ message: 'Article not found' });
    const related = await BlogPost.find({ status: 'published', _id: { $ne: post._id }, category: post.category })
        .sort({ publishedAt: -1 }).limit(3);
    res.json({ ...post.toObject(), photoCredits: creditsFor(post), minutes: readingMinutes(post.body), related: related.map(card) });
});

module.exports = router;
