// Markdown -> safe HTML for blog articles (same rules as backend/utils/blogText.js):
// raw HTML is shown as text, links only to http(s), mailto, tel or site paths.
import { Marked } from 'marked';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const md = new Marked({
  gfm: true,
  renderer: {
    html({ text }) { return esc(text); },
    link({ href, title, tokens }) {
      const safe = /^(https?:|mailto:|tel:|\/|#)/i.test(href || '') ? href : '#';
      const external = /^https?:/i.test(safe) && !/^https?:\/\/(www\.)?hotelbhopalinn\.com/i.test(safe);
      return `<a href="${esc(safe)}"${title ? ` title="${esc(title)}"` : ''}${external ? ' target="_blank" rel="noopener"' : ''}>${this.parser.parseInline(tokens)}</a>`;
    },
    image({ href, title, text }) {
      const safe = /^(https?:|\/)/i.test(href || '') ? href : '';
      return safe ? `<img src="${esc(safe)}" alt="${esc(text)}"${title ? ` title="${esc(title)}"` : ''} loading="lazy" />` : '';
    },
  },
});

export const renderMarkdown = (body) => md.parse(String(body || ''));
