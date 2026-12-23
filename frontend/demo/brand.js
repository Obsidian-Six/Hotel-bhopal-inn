// Demo copy only (VITE_DEMO=on). The software demo is shown to other hotels, so the real hotel's
// name, contact details and photos are swapped for "Demo Hotel" while the demo is being built.
// The live website is built without VITE_DEMO and never goes through this file.
import { cpSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// Order matters: longer phrases first.
const SWAPS = [
  [/https:\/\/www\.google\.com\/maps\/embed\?pb=[^'"`\s]+/g, 'https://maps.google.com/maps?q=Bhopal&output=embed'],
  [/2\/213,\+Danish\+Nagar,\+B+agmugaliya,\+/g, ''],
  [/https:\/\/share\.google\/\w+/g, 'https://www.google.com/maps'],
  [/https:\/\/www\.instagram\.com\/hoteltenontenstays\/?/g, 'https://www.instagram.com/'],
  [/@hoteltenontenstays/g, '@demohotel'],
  [/https:\/\/www\.tenontenstays\.com/g, 'https://obsidiansix.com'],
  [/Hotel Bhopal Inn by Ten On Ten Stays/gi, 'Demo Hotel'],
  [/Ten On Ten Stays/gi, 'Obsidian Six'],
  [/HOTEL BHOPAL INN/g, 'DEMO HOTEL'],
  [/Hotel Bhopal Inn/gi, 'Demo Hotel'],
  [/BHOPAL INN/g, 'DEMO HOTEL'],
  [/Bhopal Inn/g, 'Demo Hotel'],
  [/bhopalinn@gmail\.com/g, 'hello@demo.hotel'],
  [/hotelbhopalinn\.com/g, 'demo.hotel'],
  [/2\/213, Danish Nagar, Bagmugaliya/g, 'Station Road'],
  [/D2-214, Danish Nagar, Hoshangabad ?Road/g, 'Station Road'],
  [/, off Hoshangabad Road,/g, ''],
  [/Danish Nagar/g, 'Station Road'],
  // Calls and WhatsApp messages from the demo go to Obsidian Six, not to the hotel's reception.
  [/91(6267276957|9630252729)/g, '917389315616'],
  [/\+91 (62672 76957|96302 52729)/g, '+91 73893 15616'],
  [/(?<!\d)0?(62672 ?76957|96302 ?52729)/g, '7389315616'],
];

export const swapBrand = (text) => SWAPS.reduce((t, [from, to]) => t.replace(from, to), text);

export default function demoBrand() {
  let outDir;
  return {
    name: 'demo-brand',
    enforce: 'pre',
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    transform(code, id) {
      if (id.includes('/node_modules/') || !/\/src\/.*\.jsx?$/.test(id.split('?')[0])) return null;
      return { code: swapBrand(code), map: null };
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/,
        '<title>Demo Hotel | Hotel management software demo</title>\n    <meta name="robots" content="noindex, nofollow" />'),
    },
    // Same file names as the real photos and logos, so no page needs to know about the demo.
    closeBundle() { cpSync(join(here, 'public'), outDir, { recursive: true }); },
  };
}
