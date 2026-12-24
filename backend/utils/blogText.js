// Markdown -> safe HTML for blog articles, plus small helpers shared by the blog routes.
const { Marked } = require('marked');
const { photoOf } = require('./blogPhotos');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Photographer and licence, shown under every photo from the blog library.
const photoCaption = (path) => {
    const p = photoOf(path);
    return p ? `${esc(p.caption)}. Photo: <a href="${esc(p.source)}" target="_blank" rel="noopener">${esc(p.credit)}</a>, <a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener">${esc(p.license)}</a>` : '';
};

// Raw HTML inside Markdown is shown as text, never run. Links only to http(s), mailto, tel, or site paths.
const md = new Marked({
    gfm: true,
    breaks: false,
    renderer: {
        html({ text }) { return esc(text); },
        link({ href, title, tokens }) {
            const safe = /^(https?:|mailto:|tel:|\/|#)/i.test(href || '') ? href : '#';
            const external = /^https?:/i.test(safe) && !/^https?:\/\/(www\.)?hotelbhopalinn\.com/i.test(safe);
            const text = this.parser.parseInline(tokens);
            return `<a href="${esc(safe)}"${title ? ` title="${esc(title)}"` : ''}${external ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
        },
        // A library photo alone in its paragraph becomes a figure with its credit (a figure can't sit inside <p>).
        paragraph({ tokens }) {
            const only = tokens.length === 1 && tokens[0].type === 'image' ? tokens[0] : null;
            const caption = only && photoCaption(only.href);
            const inner = this.parser.parseInline(tokens);
            return caption ? `<figure>${inner}<figcaption>${caption}</figcaption></figure>\n` : `<p>${inner}</p>\n`;
        },
        image({ href, title, text }) {
            const safe = /^(https?:|\/)/i.test(href || '') ? href : '';
            if (!safe) return '';
            return `<img src="${esc(safe)}" alt="${esc(text)}"${title ? ` title="${esc(title)}"` : ''} loading="lazy" />`;
        },
    },
});

const renderMarkdown = (body) => md.parse(String(body || ''));

const slugify = (s) => String(s || '')
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');

const plain = (body) => renderMarkdown(body).replace(/<figcaption>.*?<\/figcaption>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();

const readingMinutes = (body) => Math.max(1, Math.round(plain(body).split(' ').length / 200));

const excerptOf = (post) => post.excerpt || plain(post.body).slice(0, 160).replace(/\s+\S*$/, '') + '…';

module.exports = { photoCaption, esc, renderMarkdown, slugify, plain, readingMinutes, excerptOf };
