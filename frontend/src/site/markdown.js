// Markdown -> safe HTML for blog articles (same rules as backend/utils/blogText.js):
// raw HTML is shown as text, links only to http(s), mailto, tel or site paths.
import { Marked } from 'marked';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Photographer and licence under a photo from the blog library. The article sends these as photoCredits.
const captionOf = (c) => `${esc(c.caption)}. Photo: <a href="${esc(c.source)}" target="_blank" rel="noopener">${esc(c.credit)}</a>, <a href="${esc(c.licenseUrl)}" target="_blank" rel="noopener">${esc(c.license)}</a>`;
let credits = {};

const md = new Marked({
  gfm: true,
  renderer: {
    html({ text }) { return esc(text); },
    link({ href, title, tokens }) {
      const safe = /^(https?:|mailto:|tel:|\/|#)/i.test(href || '') ? href : '#';
      const external = /^https?:/i.test(safe) && !/^https?:\/\/(www\.)?hotelbhopalinn\.com/i.test(safe);
      return `<a href="${esc(safe)}"${title ? ` title="${esc(title)}"` : ''}${external ? ' target="_blank" rel="noopener"' : ''}>${this.parser.parseInline(tokens)}</a>`;
    },
    // A library photo alone in its paragraph becomes a figure with its credit (a figure can't sit inside <p>).
    paragraph({ tokens }) {
      const credit = tokens.length === 1 && tokens[0].type === 'image' ? credits[tokens[0].href] : null;
      const inner = this.parser.parseInline(tokens);
      return credit ? `<figure>${inner}<figcaption>${captionOf(credit)}</figcaption></figure>\n` : `<p>${inner}</p>\n`;
    },
    image({ href, title, text }) {
      const safe = /^(https?:|\/)/i.test(href || '') ? href : '';
      return safe ? `<img src="${esc(safe)}" alt="${esc(text)}"${title ? ` title="${esc(title)}"` : ''} loading="lazy" />` : '';
    },
  },
});

export const renderMarkdown = (body, photoCredits = {}) => {
  credits = photoCredits || {};
  return md.parse(String(body || ''));
};
