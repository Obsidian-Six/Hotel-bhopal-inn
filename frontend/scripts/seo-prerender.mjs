// Runs after `vite build`. For every public page in src/site/seoPages.js it writes
// dist/<page>/index.html with that page's own title, description, canonical address,
// link-preview tags, structured data and a plain-HTML version of the page, so search
// engines and WhatsApp/Facebook previews see the right thing before any JavaScript runs.
// It also writes the sitemap, a 404 page and a private app shell (no indexing) for staff pages.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOTEL, PHOTOS } from '../src/site/hotel.js';
import { hotelSchema } from '../src/site/schema.js';
import { PAGES, ogImage } from '../src/site/seoPages.js';

// The demo copy is hidden from search engines and has no public pages to describe.
if (process.env.VITE_DEMO === 'on') process.exit(0);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const shell = readFileSync(join(dist, 'index.html'), 'utf8');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (p) => (/^https?:\/\//.test(p) ? p : `${HOTEL.url}${p}`);
// JSON inside <script> must not contain "</script>".
const ld = (data) => `<script type="application/ld+json" data-page="1">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

const NAV = [
  ['/', 'Home'], ['/rooms', 'Rooms'], ['/booking', 'Book your stay'], ['/banquet', 'Birthday decoration & celebrations'],
  ['/menu', 'Food menu'], ['/offers', 'Offers'], ['/gallery', 'Gallery'], ['/about', 'About us'], ['/contact', 'Contact'], ['/blog', 'Bhopal guide & blog'], ['/faq', 'FAQ'],
];

const head = ({ title, description, path, image, noindex, schema, preload }) => {
  const url = `${HOTEL.url}${path}`;
  const img = abs(ogImage(image) || '/og/hero-poster.jpg');
  const isOg = img.includes('/og/');
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}" />`,
    noindex ? '' : `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(HOTEL.name)}" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(img)}" />`,
    isOg ? '<meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />' : '',
    `<meta property="og:image:alt" content="${esc(title)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    `<meta name="twitter:image" content="${esc(img)}" />`,
    preload ? `<link rel="preload" as="image" href="${esc(preload)}" type="image/webp" fetchpriority="high" />` : '',
    schema ? ld(schema) : '',
  ].filter(Boolean).join('\n    ');
};

// Same colour and spinner as the app's page loader, laid over the plain page until the app draws.
// Without JavaScript the cover is removed and the plain page is readable.
const COVER = `<style>.seo-cover{position:fixed;inset:0;z-index:500;background:#FFFDF9;display:grid;place-items:center}.seo-cover i{width:36px;height:36px;border-radius:50%;border:2px solid rgba(27,35,43,.15);border-top-color:#1B232B;animation:seo-spin 1s linear infinite}@keyframes seo-spin{to{transform:rotate(360deg)}}.seo-page{max-width:760px;margin:0 auto;padding:48px 24px;font:16px/1.6 system-ui,sans-serif;color:#1B232B;background:#FFFDF9}.seo-page a{color:inherit;text-decoration:underline}.seo-page nav ul{display:flex;flex-wrap:wrap;gap:8px 16px;margin:16px 0 32px}.seo-page h1{font-size:32px;line-height:1.2;margin:0 0 16px}.seo-page h2{font-size:22px;margin:32px 0 8px}.seo-page h3{font-weight:600;margin:16px 0 4px}.seo-page main ul{list-style:disc;padding-left:20px;margin:16px 0}.seo-page footer{margin-top:40px;font-size:14px}</style><noscript><style>.seo-cover{display:none}</style></noscript><div class="seo-cover" aria-hidden="true"><i></i></div>`;

const body = (p) => {
  const faqs = p.faqs ? `<section><h2>Questions and answers</h2>${p.faqs.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</section>` : '';
  const room = p.room
    ? `<ul>${[p.room.details?.bedType && `Bed: ${p.room.details.bedType}`, p.room.details?.maxOccupancy && `Guests: ${p.room.details.maxOccupancy}`, ...p.room.amenities].filter(Boolean).map((a) => `<li>${esc(a)}</li>`).join('')}</ul><p><a href="/booking">Check prices and book the ${esc(p.room.title)}</a></p>`
    : '';
  return `${COVER}<div class="seo-page">
<header><a href="/"><strong>${esc(HOTEL.name)}</strong></a></header>
<nav aria-label="Main"><ul>${NAV.map(([href, label]) => `<li><a href="${href}">${esc(label)}</a></li>`).join('')}</ul></nav>
<main>${p.mainHtml ?? `<h1>${esc(p.h1 || p.title)}</h1>${p.intro ? `<p>${esc(p.intro)}</p>` : ''}${room}${faqs}`}</main>
<footer><p>${esc(HOTEL.name)}, ${esc(HOTEL.address.street)}, ${esc(HOTEL.address.city)}, ${esc(HOTEL.address.region)} ${esc(HOTEL.address.postalCode)}. Rooms: <a href="tel:${HOTEL.phone}">${esc(HOTEL.phoneLabel)}</a>. Banquet &amp; events: <a href="tel:${HOTEL.phone2}">${esc(HOTEL.phone2Label)}</a>. <a href="mailto:${HOTEL.email}">${esc(HOTEL.email)}</a></p></footer>
</div>`;
};

const render = (headHtml, bodyHtml = '') => {
  if (!shell.includes('<!--seo:start-->') || !shell.includes('<!--seo:body-->')) {
    throw new Error('index.html is missing the <!--seo:start--> / <!--seo:body--> markers');
  }
  return shell
    .replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, headHtml)
    .replace('<!--seo:body-->', bodyHtml);
};

const write = (rel, html) => {
  const file = join(dist, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
};

for (const p of PAGES) {
  const schema = [hotelSchema(), ...(p.schema ? p.schema() : [])];
  const html = render(
    head({ ...p, schema, preload: p.path === '/' ? PHOTOS.heroPoster : undefined }),
    body(p),
  );
  write(p.path === '/' ? 'index.html' : `${p.path.slice(1)}/index.html`, html);
}

// Staff and one-off pages: the bare app, never indexed.
write('app.html', render(head({
  title: HOTEL.name, description: `${HOTEL.name}, Bhopal`, path: '/', noindex: true,
})));

// Unknown addresses: a real 404 status (set in nginx) with the app's "page not found" screen.
write('404.html', render(head({
  title: `Page not found | ${HOTEL.name}`, description: 'This page could not be found.', path: '/404', noindex: true,
}), body({ h1: 'Sorry, we could not find that page', intro: 'It may have moved. Try one of the pages below.' })));

// Blog: the backend fills in each article's head and text (see backend/routes/blogSeoRoutes.js),
// so new articles go live without a rebuild. It reads this frame and the hotel's structured data.
write('blog-shell.html', shell.replace('<!--seo:body-->', body({ mainHtml: '<!--blog:main-->' })));
write('seo-site.json', JSON.stringify({ hotelSchema: hotelSchema() }));

// Sitemap
const today = new Date().toISOString().slice(0, 10);
const img = (p) => (p.image ? `<image:image><image:loc>${esc(abs(p.image))}</image:loc></image:image>` : '');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${PAGES.map((p) => `  <url><loc>${esc(`${HOTEL.url}${p.path}`)}</loc><lastmod>${today}</lastmod><changefreq>${p.changefreq}</changefreq><priority>${p.priority.toFixed(1)}</priority>${img(p)}</url>`).join('\n')}
</urlset>
`;
write('sitemap.xml', sitemap);

console.log(`SEO: wrote ${PAGES.length} pages, app.html, 404.html, blog-shell.html and sitemap.xml`);
