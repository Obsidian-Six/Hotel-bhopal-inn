const mongoose = require('mongoose');

// A blog article on hotelbhopalinn.com/blog/<slug>. Body is Markdown.
const blogPostSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // What shows in Google. Fall back to title / excerpt when empty.
    metaTitle: { type: String, trim: true, default: '' },
    metaDescription: { type: String, trim: true, default: '' },
    excerpt: { type: String, trim: true, default: '' },
    body: { type: String, default: '' },
    coverImage: { type: String, default: '' },
    coverAlt: { type: String, default: '' },
    category: {
        type: String,
        enum: ['Stay in Bhopal', 'Bhopal guide', 'Celebrations', 'Food', 'Business travel'],
        default: 'Bhopal guide',
    },
    tags: [{ type: String, trim: true }],
    // The search phrase this article is written for (one per article, so articles don't compete).
    keyword: { type: String, trim: true, default: '' },
    faqs: [{ q: { type: String, trim: true }, a: { type: String, trim: true } }],
    // Which call to action the article ends with.
    cta: { type: String, enum: ['stay', 'celebration', 'corporate'], default: 'stay' },
    status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
    publishedAt: { type: Date },
    source: { type: String, enum: ['staff', 'auto'], default: 'staff' },
    author: { type: String, default: 'Team Hotel Bhopal Inn' },
}, { timestamps: true });

blogPostSchema.index({ status: 1, publishedAt: -1 });

module.exports = mongoose.model('BlogPost', blogPostSchema);
