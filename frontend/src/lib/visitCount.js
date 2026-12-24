import config from '../config';
import { IS_DEMO } from '@/lib/demo';

// Counts website visits for Admin > Website Visitors. Sends the page and where the visit came from, never who it is.
// Staff pages, logged-in staff and the in-room food menu are not counted.
const SKIP = /^\/(admin|super-?admin|team|menu|my-bookings|booking\/confirmed)/;

const isStaff = () => {
  try { return /admin/.test(JSON.parse(localStorage.getItem('user') || '{}').role || ''); } catch { return false; }
};

const SITES = [
  [/(^|\.)google\./, 'google'], [/(^|\.)bing\.com$/, 'bing'], [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(facebook|fb)\.com$/, 'facebook'], [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com)$/, 'ai'],
  [/(^|\.)(booking\.com|agoda\.com|makemytrip\.com|goibibo\.com|airbnb\.[a-z.]+|tripadvisor\.[a-z.]+)$/, 'travel-site'],
];

const visitSource = () => {
  const utm = (new URLSearchParams(window.location.search).get('utm_source') || '').toLowerCase();
  if (/^(gbp|google-?(business|profile|maps))/.test(utm)) return 'google-profile';
  let host = '';
  try { host = new URL(document.referrer).hostname; } catch { /* no referrer */ }
  if (host === 'gemini.google.com') return 'ai';
  const tagged = SITES.find(([, name]) => utm && name === utm);
  if (tagged) return tagged[1];
  if (!host || host === window.location.hostname) return utm ? 'other' : 'direct';
  return SITES.find(([re]) => re.test(host))?.[1] || 'other';
};

const send = (body) => {
  try {
    fetch(`${config.API_URL}/api/stats/hit`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true,
    }).catch(() => {});
  } catch { /* counting must never break the page */ }
};

export const countEvent = (event) => {
  if (IS_DEMO || isStaff()) return;
  send({ event, path: window.location.pathname });
};

let lastPath = null;
export const countView = (path) => {
  if (IS_DEMO || SKIP.test(path) || path === lastPath || isStaff()) return;
  lastPath = path;
  let first = false;
  try { first = !sessionStorage.getItem('visitCounted'); sessionStorage.setItem('visitCounted', '1'); } catch { /* storage blocked */ }
  send({ event: 'view', path, ...(first ? { source: visitSource() } : {}) });
};

// WhatsApp and phone links anywhere on the website
export const countContactClicks = () => {
  const onClick = (e) => {
    if (SKIP.test(window.location.pathname)) return;
    const href = e.target.closest?.('a[href]')?.getAttribute('href') || '';
    if (/^tel:/.test(href)) countEvent('call');
    else if (/wa\.me|whatsapp\.com/.test(href)) countEvent('whatsapp');
  };
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
};
