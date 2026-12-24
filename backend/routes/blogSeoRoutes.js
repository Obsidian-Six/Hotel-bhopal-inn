// Ready-made HTML for /blog and /blog/<slug>, so Google and WhatsApp see each article's own
// title, description, structured data and full text without waiting for the app, and new
// articles go live the moment they are published (no rebuild or deploy).
// nginx sends /blog... and /sitemap-blog.xml here. The page frame (app scripts, styles, menu,
// footer) comes from the website container's blog-shell.html, written at build time.
const express = require('express');
const router = express.Router();
const BlogPost = require('../models/BlogPost');
const { photoCaption, esc, renderMarkdown, excerptOf, readingMinutes } = require('../utils/blogText');

const SITE = (process.env.PUBLIC_SITE_URL || 'https://hotelbhopalinn.com').replace(/\/+$/, '');
const FRONTEND = (process.env.FRONTEND_INTERNAL_URL || 'http://hotel-bhopal-frontend').replace(/\/+$/, '');
const BLOG_TITLE = 'Bhopal Travel Guide & Hotel Blog | Hotel Bhopal Inn';
const BLOG_DESC = 'Where to stay, eat and celebrate in Bhopal: local guides, travel tips and hotel news from Hotel Bhopal Inn, Danish Nagar, near Rani Kamlapati Station.';

// The frame and the hotel's structured data. Read fresh for every page (it is a small file on the
// internal network), because after a deploy an old frame would point at app files that no longer exist.
// The last good copy is kept only for when the website container cannot be reached.
let cache = { at: 0, shell: null, site: null };
const loadFrame = async () => {
    try {
        const [shell, site] = await Promise.all([
            fetch(`${FRONTEND}/blog-shell.html`, { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`shell ${r.status}`)))),
            fetch(`${FRONTEND}/seo-site.json`, { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        cache = { at: Date.now(), shell, site };
    } catch (err) {
        console.error('[blog-seo] could not load the page frame:', err.message);
        if (!cache.shell) {
            // Last resort: a plain page that still has the right title and text.
            cache = { at: Date.now(), shell: '<!doctype html><html lang="en-IN"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><!--seo:start--><!--seo:end--></head><body><main><!--blog:main--></main></body></html>', site: null };
        }
    }
    return cache;
};

const abs = (p) => (!p ? '' : /^https?:\/\//i.test(p) ? p : `${SITE}${p.startsWith('/') ? '' : '/'}${p}`);
const ld = (data) => `<script type="application/ld+json" data-page="1">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

const head = ({ title, description, path, image, noindex, schema, type = 'website', published, modified }) => {
    const url = `${SITE}${path}`;
    const img = abs(image) || `${SITE}/og/hero-poster.jpg`;
    return [
        `<title>${esc(title)}</title>`,
        `<meta name="description" content="${esc(description)}" />`,
        `<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}" />`,
        noindex ? '' : `<link rel="canonical" href="${esc(url)}" />`,
        `<meta property="og:type" content="${type}" />`,
        '<meta property="og:site_name" content="Hotel Bhopal Inn" />',
        '<meta property="og:locale" content="en_IN" />',
        `<meta property="og:title" content="${esc(title)}" />`,
        `<meta property="og:description" content="${esc(description)}" />`,
        `<meta property="og:url" content="${esc(url)}" />`,
        `<meta property="og:image" content="${esc(img)}" />`,
        published ? `<meta property="article:published_time" content="${new Date(published).toISOString()}" />` : '',
        modified ? `<meta property="article:modified_time" content="${new Date(modified).toISOString()}" />` : '',
        '<meta name="twitter:card" content="summary_large_image" />',
        `<meta name="twitter:title" content="${esc(title)}" />`,
        `<meta name="twitter:description" content="${esc(description)}" />`,
        `<meta name="twitter:image" content="${esc(img)}" />`,
        '<link rel="alternate" type="application/rss+xml" title="Hotel Bhopal Inn blog" href="/blog/feed.xml" />',
        schema ? ld(schema) : '',
    ].filter(Boolean).join('\n    ');
};

const page = async (res, status, h, main) => {
    const { shell } = await loadFrame();
    const html = shell
        .replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, h)
        .replace('<!--blog:main-->', main);
    res.status(status).set('Content-Type', 'text/html; charset=utf-8').set('Cache-Control', 'no-cache').send(html);
};

const crumbs = (items) => ({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${p}` })),
});

const CTA = {
    stay: `<p><strong>Staying in Bhopal?</strong> Book Hotel Bhopal Inn direct for our best rate and free breakfast every morning: <a href="/booking">check prices and book</a>, see <a href="/rooms">our rooms</a>, or WhatsApp the front desk on <a href="https://wa.me/916267276957">+91 62672 76957</a>.</p>`,
    celebration: `<p><strong>Planning a celebration?</strong> Birthday decoration, rooftop parties and a family hall for up to 80 guests: <a href="/banquet">see Celebrations</a> or WhatsApp our events team on <a href="https://wa.me/919630252729">+91 96302 52729</a>.</p>`,
    corporate: `<p><strong>Travelling for work?</strong> Free breakfast on every room booked direct. Ask about corporate rates for your team: WhatsApp <a href="https://wa.me/916267276957">+91 62672 76957</a>, call the front desk, or <a href="/booking">book a room direct</a>.</p>`,
};

const dateIn = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

router.get('/blog', async (req, res) => {
    const { site } = await loadFrame();
    const posts = await BlogPost.find({ status: 'published' }).sort({ publishedAt: -1 }).limit(200);
    const schema = [
        site?.hotelSchema,
        { '@context': 'https://schema.org', '@type': 'Blog', name: 'Hotel Bhopal Inn blog', url: `${SITE}/blog`, inLanguage: 'en-IN', publisher: { '@id': `${SITE}/#hotel` } },
        crumbs([['Home', '/'], ['Blog', '/blog']]),
    ].filter(Boolean);
    const list = posts.map((p) => `<li><h2><a href="/blog/${esc(p.slug)}">${esc(p.title)}</a></h2><p>${esc(excerptOf(p))}</p><p><small>${esc(p.category)} · ${dateIn(p.publishedAt)}</small></p></li>`).join('');
    await page(res, 200,
        head({ title: BLOG_TITLE, description: BLOG_DESC, path: '/blog', image: '/photos/blog/taj-ul-masajid-lake.webp', schema }),
        `<h1>Bhopal guide and hotel blog</h1><p>${esc(BLOG_DESC)}</p><ul>${list || '<li>New articles are on the way.</li>'}</ul>${CTA.stay}`);
});

router.get('/blog/feed.xml', async (req, res) => {
    const posts = await BlogPost.find({ status: 'published' }).sort({ publishedAt: -1 }).limit(30);
    const items = posts.map((p) => `<item><title>${esc(p.title)}</title><link>${SITE}/blog/${esc(p.slug)}</link><guid>${SITE}/blog/${esc(p.slug)}</guid><pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate><description>${esc(excerptOf(p))}</description></item>`).join('');
    res.set('Content-Type', 'application/rss+xml; charset=utf-8').send(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Hotel Bhopal Inn blog</title><link>${SITE}/blog</link><description>${esc(BLOG_DESC)}</description><language>en-in</language>${items}</channel></rss>`);
});

router.get('/blog/:slug', async (req, res) => {
    const slug = String(req.params.slug || '').toLowerCase();
    if (slug !== req.params.slug) return res.redirect(301, `/blog/${encodeURIComponent(slug)}`);
    const post = await BlogPost.findOne({ slug, status: 'published' });
    if (!post) {
        return page(res, 404, head({ title: 'Article not found | Hotel Bhopal Inn', description: 'This article could not be found.', path: req.path, noindex: true }),
            '<h1>Sorry, we could not find that article</h1><p><a href="/blog">See all articles</a></p>');
    }
    const { site } = await loadFrame();
    const path = `/blog/${post.slug}`;
    const description = post.metaDescription || excerptOf(post);
    const article = {
        '@context': 'https://schema.org', '@type': 'BlogPosting',
        headline: post.title.slice(0, 110), description, url: `${SITE}${path}`, mainEntityOfPage: `${SITE}${path}`,
        image: post.coverImage ? [abs(post.coverImage)] : [`${SITE}/og/hero-poster.jpg`],
        datePublished: post.publishedAt, dateModified: post.updatedAt, inLanguage: 'en-IN',
        author: { '@type': 'Organization', name: post.author || 'Team Hotel Bhopal Inn', url: SITE },
        publisher: { '@id': `${SITE}/#hotel` },
        keywords: [post.keyword, ...(post.tags || [])].filter(Boolean).join(', ') || undefined,
        articleSection: post.category, wordCount: undefined,
    };
    const schema = [site?.hotelSchema, article, crumbs([['Home', '/'], ['Blog', '/blog'], [post.title, path]])];
    if (post.faqs?.length) {
        schema.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: post.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
    }
    const faqs = post.faqs?.length ? `<section><h2>Questions and answers</h2>${post.faqs.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</section>` : '';
    await page(res, 200,
        head({ title: post.metaTitle || `${post.title} | Hotel Bhopal Inn`, description, path, image: post.coverImage, schema: schema.filter(Boolean), type: 'article', published: post.publishedAt, modified: post.updatedAt }),
        `<article><p><a href="/blog">Blog</a> · ${esc(post.category)}</p><h1>${esc(post.title)}</h1><p><small>${dateIn(post.publishedAt)} · ${readingMinutes(post.body)} min read</small></p>${post.coverImage ? `<img src="${esc(post.coverImage)}" alt="${esc(post.coverAlt || post.title)}" />${photoCaption(post.coverImage) ? `<p><small>${photoCaption(post.coverImage)}</small></p>` : ''}` : ''}${renderMarkdown(post.body)}${faqs}${CTA[post.cta] || CTA.stay}</article>`);
});

router.get('/sitemap-blog.xml', async (req, res) => {
    const posts = await BlogPost.find({ status: 'published' }, 'slug updatedAt coverImage').sort({ publishedAt: -1 });
    const urls = [`<url><loc>${SITE}/blog</loc><changefreq>daily</changefreq></url>`]
        .concat(posts.map((p) => `<url><loc>${SITE}/blog/${esc(p.slug)}</loc><lastmod>${new Date(p.updatedAt).toISOString().slice(0, 10)}</lastmod>${p.coverImage ? `<image:image><image:loc>${esc(abs(p.coverImage))}</image:loc></image:image>` : ''}</url>`));
    res.set('Content-Type', 'application/xml; charset=utf-8').set('Cache-Control', 'public, max-age=600')
        .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`);
});

module.exports = router;
