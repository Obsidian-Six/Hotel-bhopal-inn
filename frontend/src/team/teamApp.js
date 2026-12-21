// Staff team updates for the main hotel app: the shared staff link (/team), the owner's Staff Team page in Super Admin,
// and the printable daily papers. Ported from the Daily Ops app (ops-demo/app/app.js) so both behave the same.
import config from '../config';
import './team.css';

export function mountTeam(host, opts = {}) {
let app = host;
const MODE = opts.mode || 'staff'; // 'staff' | 'owner' | 'print'
const root = document.createElement('div');
root.className = 'tm-root' + (MODE === 'owner' ? ' owner' : '') + (MODE === 'print' ? ' printing' : '');
app.innerHTML = ''; app.appendChild(root);
root.innerHTML = '<div class="tm-main"><div class="boot">Loading…</div></div><div class="tm-toast" role="status" aria-live="polite"></div>';
app = root.querySelector('.tm-main');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const parseYmd = ds => { const [y, m, d] = ds.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (ds, n) => { const t = parseYmd(ds); t.setDate(t.getDate() + n); return ymd(t); };
const fmtDate = ds => parseYmd(ds).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = iso => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
const fmtHM = hm => { const [h, m] = hm.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); return fmtTime(d.toISOString()); };
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const num = v => (v === '' || v == null || isNaN(Number(v))) ? null : Number(v);
const inr = v => v == null ? '—' : '₹' + Math.round(Number(v)).toLocaleString('en-IN');
const r2 = n => Math.round(n * 100) / 100;
const sumF = (arr, k) => arr.reduce((a, s) => a + (num(s.data[k]) || 0), 0);
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
let toastT;
function toast(msg, bad) {
  const t = root.querySelector('.tm-toast'); if (!t) return;
  t.textContent = msg; t.className = 'tm-toast show' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = 'tm-toast'), 3500);
}
// ---------- server API (main hotel app: /api/team) ----------
class NetErr extends Error {}
const BASE = config.API_URL + '/api/team';
async function call(path, { method = 'GET', params, json, form } = {}) {
  const headers = {};
  if (MODE === 'staff') headers['X-Team-Key'] = ls.get('teamKey') || '';
  else { const tok = localStorage.getItem('token'); if (tok) headers.Authorization = 'Bearer ' + tok; }
  let body;
  if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) body = form;
  const qs = params ? '?' + new URLSearchParams(params) : '';
  let r;
  try { r = await fetch(BASE + path + qs, { method, headers, body }); } catch (e) { throw new NetErr('No internet connection'); }
  let j = null;
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) {
    if (!j && (r.status === 0 || r.status >= 502)) throw new NetErr('Server not reachable');
    const err = new Error((j && j.message) || `Something went wrong (${r.status})`); err.status = r.status; throw err;
  }
  return j;
}
const dataUrlToBlob = u => { const [h, b64] = u.split(','); const mime = (h.match(/:(.*?);/) || [])[1] || 'image/jpeg'; const bin = atob(b64); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: mime }); };
const multipart = (payload, photos) => { const f = new FormData(); f.append('payload', JSON.stringify(payload)); (photos || []).forEach((p, i) => f.append('photos', dataUrlToBlob(p), `photo${i}.jpg`)); return f; };
const API = {
  config: () => call('/config'),
  teamCheck: key => call('/check', { method: 'POST', json: { key } }),
  teamAdd: s => { const { photos, api, ...rest } = s; return call('/updates', { method: 'POST', form: multipart(rest, photos) }); },
  teamDay: date => call('/day', { params: { date } }),
  teamRange: (from, to) => call('/range', { params: { from, to } }),
  teamFix: b => { const { photos, id, ...rest } = b; return call(`/issues/${id}/fix`, { method: 'POST', form: multipart(rest, photos) }); },
  teamLink: () => call('/link'),
  teamLinkNew: () => call('/link/new', { method: 'POST' }),
  teamMenu: () => call('/menu'),
  photoUrl: p => (/^(https?:|data:)/.test(p) ? p : config.API_URL + p),
};

// ---------- state ----------
const S = {
  cfg: null, me: MODE === 'owner' ? { role: 'admin', name: 'Owner' } : { role: 'team', name: 'Hotel team' }, view: MODE === 'owner' ? 'team' : 'home',
  queue: [], form: null, busy: false, date: today(), keyOk: false, teamErr: '',
  team: null, teamRange: null, teamKey: null, teamName: ls.get('teamName') || '', tcat: null, tfix: null, openTu: null, menu: null, zoom: null,
};
const header = () => '';
const installHint = () => '';
function banner() {
  const off = !navigator.onLine, q = S.queue.length;
  let h = '';
  if (off) h += `<div class="banner amber">You're offline. Forms will be saved on this phone and uploaded when internet is back.</div>`;
  if (q) h += `<div class="banner blue">${q} form${q > 1 ? 's' : ''} waiting to upload ${off ? '' : '<button class="link-btn" data-act="sync">Upload now</button>'}</div>`;
  return h;
}

const LEVELS = ['Full', 'Half', 'Low', 'Empty'];
const ROOM_STATES = [
  { k: 'clean', l: 'Clean' },
  { k: 'occupied', l: 'Occupied' },
  { k: 'dirty', l: 'Dirty' },
  { k: 'blocked', l: 'Maintenance' },
];
const STOCK_COLS = [['opening', 'Opening'], ['received', 'Received'], ['used', 'Used'], ['closing', 'Closing']];
const Store = (() => {
  let dbp = null;
  const mem = { subs: new Map(), drafts: new Map() };
  const open = () => dbp || (dbp = new Promise(res => {
    try {
      const r = indexedDB.open('hotel-team', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('subs', { keyPath: 'client_id' }); d.createObjectStore('drafts'); };
      r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch (e) { res(null); }
  }));
  const run = async (store, mode, make) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode); const r = make(t.objectStore(store));
      t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  };
  return {
    async queued() { return (await open()) ? (await run('subs', 'readonly', o => o.getAll())) || [] : [...mem.subs.values()]; },
    async enqueue(s) { if (await open()) await run('subs', 'readwrite', o => o.put(s)); else mem.subs.set(s.client_id, s); },
    async dequeue(id) { if (await open()) await run('subs', 'readwrite', o => o.delete(id)); else mem.subs.delete(id); },
    async getDraft(k) { return (await open()) ? run('drafts', 'readonly', o => o.get(k)) : mem.drafts.get(k); },
    async setDraft(k, v) { if (await open()) await run('drafts', 'readwrite', o => o.put(v, k)); else mem.drafts.set(k, v); },
    async delDraft(k) { if (await open()) await run('drafts', 'readwrite', o => o.delete(k)); else mem.drafts.delete(k); },
  };
})();
const cashExpected = () => 0;
function fmtVal(f, v) {
  if (v == null || v === '') return '—';
  if (f.t === 'money') return inr(v);
  if (f.t === 'yesno') return String(v).toLowerCase() === 'yes' ? 'Yes' : 'No';
  return String(v);
}
const saveDraft = debounce(() => { if (S.form) Store.setDraft(S.form.key, { data: S.form.data, photos: S.form.photos }).catch(() => {}); }, 400);

function cashCheckHtml() {
  const d = S.form.data;
  if (num(d.cash_opening) == null || num(d.cash_closing) == null) return '<span class="muted">Fill start and end cash to check the drawer.</span>';
  const exp = cashExpected(d), diff = num(d.cash_closing) - exp;
  if (Math.abs(diff) <= S.cfg.money_tolerance) return `<span class="ok">✓ Drawer matches — should be ${inr(exp)}, counted ${inr(d.cash_closing)}</span>`;
  return `<span class="bad">Drawer ${diff < 0 ? 'SHORT' : 'extra'} by ${inr(Math.abs(diff))} — should be ${inr(exp)}. Count again before submitting.</span>`;
}
const fieldVisible = f => !f.show_if || S.form.data[f.show_if[0]] === f.show_if[1];
function fieldHtml(f) {
  if (!fieldVisible(f)) return '';
  const secH = f.sec ? `<div class="sec-h">${esc(f.sec)}</div>` : '';
  return secH + fieldInner(f);
}
function fieldInner(f) {
  const v = S.form.data[f.k];
  if (f.t === 'cashcheck') return `<div class="field cashcheck" id="cashcheck">${cashCheckHtml()}</div>`;
  const err = S.form.errors.includes(f.k) ? ' has-err' : '';
  const lbl = `<label class="lbl" for="f_${f.k}">${esc(f.l)}${f.opt ? ' <span class="opt">optional</span>' : ''}</label>${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}`;
  switch (f.t) {
    case 'num': case 'money':
      return `<div class="field${err}">${lbl}<div class="inp ${f.t}">${f.t === 'money' ? '<span class="pre">₹</span>' : ''}<input id="f_${f.k}" data-k="${f.k}" type="number" inputmode="${f.t === 'money' ? 'decimal' : 'numeric'}" min="0" step="any" value="${esc(v ?? '')}"></div></div>`;
    case 'text':
      return `<div class="field${err}">${lbl}<textarea id="f_${f.k}" data-k="${f.k}" rows="2">${esc(v ?? '')}</textarea></div>`;
    case 'textline':
      return `<div class="field${err}">${lbl}<input class="txt" id="f_${f.k}" data-k="${f.k}" type="text" value="${esc(v ?? '')}"></div>`;
    case 'time':
      return `<div class="field${err}">${lbl}<div class="row-gap2"><input class="txt time" id="f_${f.k}" data-k="${f.k}" type="time" value="${esc(v ?? '')}">${v ? `<button type="button" class="link-btn" data-act="clearval" data-k="${f.k}">Clear</button>` : ''}</div></div>`;
    case 'yesno': case 'select': {
      const opts = f.t === 'yesno' ? [['yes', 'Yes'], ['no', 'No']] : f.opts.map(o => [o, o]);
      return `<div class="field${err}">${lbl}<div class="seg">${opts.map(([o, l]) => `<button type="button" class="seg-btn${v === o ? ' on v-' + o.toLowerCase() : ''}" data-act="set" data-k="${f.k}" data-v="${esc(o)}">${esc(l)}</button>`).join('')}</div></div>`;
    }
    case 'rooms': {
      const rv = S.form.data.rooms || {};
      return `<div class="field${err}"><div class="lbl">${esc(f.l)}</div><div class="hint">${esc(f.hint)}</div>
        <div class="rooms">${S.cfg.rooms.map(r => { const st = ROOM_STATES.find(x => x.k === rv[r]); return `<button type="button" class="room${st ? ' st-' + st.k : ''}" data-act="room" data-room="${esc(r)}"><span class="rn">${esc(r)}</span><span class="rs">${st ? st.l : '—'}</span></button>`; }).join('')}</div>
        <div class="row-gap"><button type="button" class="link-btn" data-act="roomsclear">Clear all</button></div></div>`;
    }
    case 'room1': {
      return `<div class="field${err}">${lbl}<div class="rooms">${S.cfg.rooms.map(r => `<button type="button" class="room${v === r ? ' st-occupied' : ''}" data-act="room1" data-k="${f.k}" data-room="${esc(r)}"><span class="rn">${esc(r)}</span></button>`).join('')}</div></div>`;
    }
    case 'roomcheck': {
      const rv = S.form.data[f.k] || {};
      const left = S.cfg.rooms.filter(r => !rv[r]).length;
      return `<div class="field${err}">${lbl}<div class="rooms">${S.cfg.rooms.map(r => `<button type="button" class="room${rv[r] === 'ok' ? ' st-clean' : rv[r] === 'issue' ? ' st-dirty' : ''}" data-act="rc" data-k="${f.k}" data-room="${esc(r)}"><span class="rn">${esc(r)}</span><span class="rs">${rv[r] === 'ok' ? 'OK' : rv[r] === 'issue' ? 'Issue' : '—'}</span></button>`).join('')}</div>
        <div class="row-gap"><span class="muted sm">${left ? left + ' room' + (left > 1 ? 's' : '') + ' not checked yet' : '✓ All rooms checked'}</span> <button type="button" class="link-btn" data-act="rcall" data-k="${f.k}">Mark the rest OK</button></div></div>`;
    }
    case 'billcheck': return `<div class="field cashcheck" id="billcheck">${billCheckHtml()}</div>`;
    case 'items': {
      const items = S.form.data.items || [];
      return `<div class="field${err}"><div class="lbl">${esc(f.l)}</div><div class="hint">Type the dish name. Menu prices fill in by themselves; change the rate if needed.</div>
        <datalist id="menuList">${menuOpts()}</datalist>
        <div class="items">${items.map((it, i) => `<div class="it-row" data-i="${i}">
          <input class="txt it-n" list="menuList" placeholder="Item, e.g. Paneer butter masala" data-item="${i}" data-col="n" value="${esc(it.n ?? '')}">
          <div class="it-nums"><button type="button" class="icon-btn sm" data-act="itq" data-i="${i}" data-d="-1" aria-label="Less">−</button><input type="number" inputmode="numeric" min="0" step="any" class="it-q" data-item="${i}" data-col="q" value="${esc(it.q ?? '')}" aria-label="Quantity"><button type="button" class="icon-btn sm" data-act="itq" data-i="${i}" data-d="1" aria-label="More">+</button>
          <span class="pre">₹</span><input type="number" inputmode="decimal" min="0" step="any" class="it-r" data-item="${i}" data-col="r" value="${esc(it.r ?? '')}" placeholder="Rate" aria-label="Rate">
          <span class="it-t" id="itt${i}">${inr((num(it.q) || 0) * (num(it.r) || 0))}</span><button type="button" class="link-btn" data-act="itrm" data-i="${i}" aria-label="Remove item">✕</button></div></div>`).join('')}</div>
        <div class="row-between"><button type="button" class="btn sm" data-act="itadd">+ Add item</button><b id="itTotal">Total ${inr(itemsTotal(items))}</b></div></div>`;
    }
    case 'stock': {
      const sv = S.form.data.stock || {};
      return `<div class="field${err}"><div class="lbl">${esc(f.l)}</div><div class="hint">Opening + Received − Used should equal Closing.</div>
        <div class="stock">${S.cfg.stock_items.map(it => { const x = sv[it.k] || {}; return `<div class="st-row" data-item="${esc(it.k)}">
          <div class="st-name">${esc(it.l)} <span class="unit">${esc(it.unit)}</span></div>
          <div class="st-cells">${STOCK_COLS.map(([c, cl]) => `<label><span>${cl}</span><input type="number" inputmode="decimal" min="0" step="any" data-stock="${esc(it.k)}" data-col="${c}" value="${esc(x[c] ?? '')}"></label>`).join('')}</div>
          <div class="st-check">${stockHint(x)}</div></div>`; }).join('')}</div></div>`;
    }
  }
  return '';
}
function stockHint(x) {
  const o = num(x.opening), rc = num(x.received), u = num(x.used), c = num(x.closing);
  if ([o, rc, u, c].some(v => v == null)) return '';
  const exp = r2(o + rc - u);
  return exp === r2(c) ? '<span class="ok">✓ Adds up</span>' : `<span class="bad">Doesn't add up — should be ${exp}</span>`;
}
function validate() {
  const d = S.form.data, errs = [];
  const def = S.form.def || { fields: [] };
  for (const f of def.fields) {
    if (f.opt || f.t === 'cashcheck' || f.t === 'billcheck' || !fieldVisible(f)) continue;
    if (f.t === 'roomcheck') { if (S.cfg.rooms.some(r => !(d[f.k] || {})[r])) errs.push(f.k); continue; }
    if (f.t === 'items') { if (!(d.items || []).some(i => String(i.n || '').trim() && num(i.q) > 0)) errs.push(f.k); continue; }
    if (f.t === 'rooms') { if (!Object.values(d.rooms || {}).some(Boolean)) errs.push(f.k); }
    else if (f.t === 'stock') { const v = d.stock || {}; if (S.cfg.stock_items.some(it => STOCK_COLS.some(([c]) => num((v[it.k] || {})[c]) == null))) errs.push(f.k); }
    else if (f.t === 'num' || f.t === 'money') { if (num(d[f.k]) == null) errs.push(f.k); }
    else if (d[f.k] == null || d[f.k] === '') errs.push(f.k);
  }
  if (S.form.photos.length < (S.form.def ? S.form.def.photo.min : 1)) errs.push('_photos');
  return errs;
}
async function compress(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const max = 1600, sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } finally { URL.revokeObjectURL(url); }
}
// ================= team updates (one shared staff link, by category) =================
const CAT = {
  fd_am:        { l: 'Front desk · Morning', icon: '🛎️', main: 'desk', mainL: 'Front desk update', shift: '8 AM – 5:30 PM', sheetL: 'Morning front desk daily paper' },
  fd_pm:        { l: 'Front desk · 12–10 PM', icon: '🛎️', main: 'desk', mainL: 'Front desk update', shift: '12 PM – 10 PM', sheetL: '12–10 PM front desk daily paper' },
  supervisor:   { l: 'Supervisor',     icon: '📋', main: 'round',      mainL: 'Supervisor round', sheetL: 'Supervisor daily paper' },
  housekeeping: { l: 'Housekeeping',   icon: '🧹', main: 'rooms',      mainL: 'Room status update', sheetL: 'Housekeeping daily paper' },
  kitchen:      { l: 'Kitchen / Food', icon: '🍽️', main: 'food_close', mainL: 'Close food bills for the day' },
};
const CAT_ORDER = ['fd_am', 'fd_pm', 'supervisor', 'housekeeping', 'kitchen'];
const FOOD_FOR = ['Room guest', 'Walk-in / restaurant', 'Staff meal'];
const FOOD_PAY = ['Added to room bill', 'Cash', 'UPI', 'Card', 'Not paid yet', 'Free / staff'];
const TEAM_FORMS = {
  rooms: { cat: 'housekeeping', title: 'Room status update', photo: { l: 'Photos of rooms you cleaned (bed, bathroom)', min: 1, max: 6 }, fields: [
    { k: 'rooms', l: 'Status of every room right now', t: 'rooms', hint: 'Tap a room to change: Clean → Occupied → Dirty → Maintenance.' },
    { k: 'cleaned', l: 'Rooms you cleaned since the last update', t: 'textline', opt: true, hint: 'Room numbers, e.g. 103, 204' },
    { k: 'tank_level', l: 'Water tank level', t: 'select', opts: LEVELS },
    { k: 'hotwater', l: 'Hot water working in all rooms?', t: 'yesno' },
    { k: 'linen', l: 'Linen sets changed since the last update', t: 'num', opt: true },
    { k: 'notes', l: 'Anything else', t: 'text', opt: true },
  ]},
  round: { cat: 'supervisor', title: 'Supervisor round', photo: { l: 'Photos from your round (rooms, washrooms, corridor)', min: 1, max: 6 }, fields: [
    { k: 'checked', l: 'Rooms you checked', t: 'textline', hint: 'Room numbers, e.g. 103, 104, 207' },
    { k: 'failed', l: 'Rooms NOT OK', t: 'textline', opt: true, hint: 'Room numbers that need cleaning again' },
    { k: 'common_clean', l: 'Lobby, stairs and corridors clean?', t: 'yesno' },
    { k: 'tank_level', l: 'Water tank level', t: 'select', opts: LEVELS },
    { k: 'hotwater', l: 'Hot water working?', t: 'yesno' },
    { k: 'staff_present', l: 'Staff on duty right now', t: 'num' },
    { k: 'notes', l: 'Anything else', t: 'text', opt: true },
  ]},
  desk: { cat: null, title: 'Front desk update', photo: { l: 'Photo of the register page', min: 0, max: 3 }, fields: [
    { k: 'occupied', l: 'Rooms occupied right now', t: 'num' },
    { k: 'checkins', l: 'Check-ins since the last update', t: 'num' },
    { k: 'checkouts', l: 'Check-outs since the last update', t: 'num' },
    { k: 'cash_drawer', l: 'Cash in the drawer right now', t: 'money' },
    { k: 'dues', l: 'Rooms with money still due', t: 'textline', opt: true, hint: 'Room numbers' },
    { k: 'guest_issues', l: 'Guest complaints or requests', t: 'text', opt: true },
    { k: 'notes', l: 'Anything else', t: 'text', opt: true },
  ]},
  food_bill: { cat: 'kitchen', title: 'Food bill', photo: { l: 'Photo of the paper bill / KOT', min: 0, max: 2 }, fields: [
    { k: 'bill_no', l: 'Bill / KOT number on the paper', t: 'textline', opt: true },
    { k: 'for', l: 'Bill for', t: 'select', opts: FOOD_FOR },
    { k: 'room', l: 'Room', t: 'room1', show_if: ['for', 'Room guest'] },
    { k: 'guest', l: 'Guest name', t: 'textline', opt: true },
    { k: 'items', l: 'Items', t: 'items' },
    { k: 'payment', l: 'Payment', t: 'select', opts: FOOD_PAY },
    { k: 'notes', l: 'Note', t: 'text', opt: true },
  ]},
  food_close: { cat: 'kitchen', title: 'Close food bills for the day', photo: { l: "Photo of today's paper bills / KOT book", min: 1, max: 4 }, fields: [
    { k: 'paper_count', l: 'How many food bills on paper today?', t: 'num' },
    { k: 'paper_total', l: 'Total of all paper food bills today', t: 'money' },
    { k: '_billcheck', t: 'billcheck' },
    { k: 'cash', l: 'Food money collected in cash', t: 'money' },
    { k: 'upi', l: 'Food money collected by UPI', t: 'money' },
    { k: 'notes', l: 'Anything else', t: 'text', opt: true },
  ]},
  sheet_fd_am: { cat: 'fd_am', kind: 'sheet', title: 'Morning front desk daily paper', photo: { l: 'Photo of your filled daily paper', min: 1, max: 4 }, fields: [
    { k: 'handover_by', l: 'Night person who handed over to you', t: 'textline', sec: 'Night handover' },
    { k: 'night_checkins', l: 'Check-ins during the night', t: 'num' },
    { k: 'night_cash', l: 'Cash received during the night', t: 'money' },
    { k: 'night_notes', l: 'Night problems / pending things handed over', t: 'text', opt: true },
    { k: 'breakfast_guests', l: 'Guests served breakfast', t: 'num', sec: 'Breakfast and payments' },
    { k: 'breakfast_ok', l: 'Breakfast on time and good?', t: 'yesno' },
    { k: 'pending_collected', l: 'Pending payments collected today (check-in / check-out)', t: 'money' },
    { k: 'pending_left', l: 'Rooms still with money due', t: 'textline', opt: true, hint: 'Room numbers and amount' },
    { k: 'roomcheck', l: 'Cross-check EVERY room', t: 'roomcheck', sec: 'Room check (all rooms)', hint: 'Tap each room after you check it: OK → Issue. Every room must be marked.' },
    { k: 'roomcheck_issue', l: 'What was wrong in the rooms marked Issue?', t: 'text', opt: true },
    { k: 'clean_ok', l: 'Reception, lobby and corridors clean?', t: 'yesno' },
    { k: 'enquiries', l: 'Enquiries handled today (calls, walk-ins, WhatsApp)', t: 'num', sec: 'Enquiries and sales' },
    { k: 'b2b', l: 'B2B / company enquiries and deals discussed today', t: 'num' },
    { k: 'b2b_notes', l: 'Which companies / agents, and what was discussed', t: 'text', opt: true },
    { k: 'bookings_today', l: 'New room bookings made today', t: 'num' },
    { k: 'guests_talked', l: 'Guests you talked to about their stay', t: 'num', sec: 'Reviews' },
    { k: 'reviews_received', l: 'New reviews received today', t: 'num' },
    { k: 'reviews_upgraded', l: 'Reviews upgraded today (guest changed a bad review or gave a good one after you talked)', t: 'num' },
    { k: 'neg_review', l: 'Any negative review today?', t: 'yesno' },
    { k: 'neg_review_action', l: 'Negative review: guest name, platform, and what you did (did you call the guest?)', t: 'text', show_if: ['neg_review', 'yes'] },
    { k: 'review_work', l: 'What did you do today for reviews?', t: 'text' },
    { k: 'ota_checked', l: 'OTA prices checked today (MakeMyTrip, Booking.com, Agoda, Airbnb)?', t: 'yesno', sec: 'OTA price check' },
    { k: 'ota_mmt', l: 'Our Double Deluxe price on MakeMyTrip', t: 'money', show_if: ['ota_checked', 'yes'] },
    { k: 'ota_bcom', l: 'Our Double Deluxe price on Booking.com', t: 'money', show_if: ['ota_checked', 'yes'] },
    { k: 'ota_agoda', l: 'Our Double Deluxe price on Agoda', t: 'money', show_if: ['ota_checked', 'yes'], opt: true },
    { k: 'ota_compare', l: 'Nearby hotels price (lowest you saw)', t: 'money', show_if: ['ota_checked', 'yes'], opt: true },
    { k: 'ota_action', l: 'Price changed / anything wrong on OTA?', t: 'text', show_if: ['ota_checked', 'yes'], opt: true },
    { k: 'improvement', l: 'One small thing you did today to make the hotel better', t: 'text', sec: 'Make the hotel better' },
    { k: 'notes', l: 'Anything else for the owner', t: 'text', opt: true },
  ]},
  sheet_fd_pm: { cat: 'fd_pm', kind: 'sheet', title: '12–10 PM front desk daily paper', photo: { l: 'Photo of your filled daily paper', min: 1, max: 4 }, fields: [
    { k: 'finance_updated', l: "All of today's money entered in the hotel software (Finance)?", t: 'yesno', sec: 'Money and finance' },
    { k: 'cash_in_drawer', l: 'Cash in drawer at end of your shift', t: 'money' },
    { k: 'pending_collected', l: 'Pending payments collected today', t: 'money' },
    { k: 'pending_left', l: 'Rooms still with money due', t: 'textline', opt: true, hint: 'Room numbers and amount' },
    { k: 'food_bills', l: 'Food bills entered in the app today', t: 'num', sec: 'Food' },
    { k: 'food_all_entered', l: 'ALL paper food bills entered (app and hotel software)?', t: 'yesno' },
    { k: 'kitchen_clean', l: 'Kitchen checked: clean, food fresh, stock ok?', t: 'yesno' },
    { k: 'food_notes', l: 'Food problems / complaints', t: 'text', opt: true },
    { k: 'roomcheck', l: 'Cross-check EVERY room', t: 'roomcheck', sec: 'Room check (all rooms)', hint: 'Tap each room after you check it: OK → Issue. Every room must be marked.' },
    { k: 'roomcheck_issue', l: 'What was wrong in the rooms marked Issue?', t: 'text', opt: true },
    { k: 'hygiene_ok', l: 'Hygiene round done (washrooms, corridors, stairs, garbage)?', t: 'yesno', sec: 'Hygiene and maintenance' },
    { k: 'maint_done', l: 'Maintenance done / followed up today', t: 'text' },
    { k: 'maint_pending', l: 'Maintenance still pending', t: 'text', opt: true },
    { k: 'enquiries', l: 'Enquiries handled today', t: 'num', sec: 'Enquiries and sales' },
    { k: 'bookings_today', l: 'New room bookings made today', t: 'num' },
    { k: 'ota_checked', l: 'OTA prices checked today (MakeMyTrip, Booking.com, Agoda, Airbnb)?', t: 'yesno', sec: 'OTA price check' },
    { k: 'ota_mmt', l: 'Our Double Deluxe price on MakeMyTrip', t: 'money', show_if: ['ota_checked', 'yes'] },
    { k: 'ota_bcom', l: 'Our Double Deluxe price on Booking.com', t: 'money', show_if: ['ota_checked', 'yes'] },
    { k: 'ota_agoda', l: 'Our Double Deluxe price on Agoda', t: 'money', show_if: ['ota_checked', 'yes'], opt: true },
    { k: 'ota_compare', l: 'Nearby hotels price (lowest you saw)', t: 'money', show_if: ['ota_checked', 'yes'], opt: true },
    { k: 'ota_action', l: 'Price changed / anything wrong on OTA?', t: 'text', show_if: ['ota_checked', 'yes'], opt: true },
    { k: 'notes', l: 'Anything else for the owner', t: 'text', opt: true },
  ]},
  sheet_supervisor: { cat: 'supervisor', kind: 'sheet', title: 'Supervisor daily paper', photo: { l: 'Photo of your filled daily paper', min: 1, max: 4 }, fields: [
    { k: 'roomcheck', l: 'Cross-check EVERY room', t: 'roomcheck', sec: 'Room check (all rooms)', hint: 'Tap each room after you check it: OK → Issue. Every room must be marked.' },
    { k: 'roomcheck_issue', l: 'What was wrong in the rooms marked Issue?', t: 'text', opt: true },
    { k: 'lobby_ok', l: 'Lobby and reception', t: 'select', opts: ['Good', 'OK', 'Poor'], sec: 'Hygiene check' },
    { k: 'stairs_ok', l: 'Stairs and corridors', t: 'select', opts: ['Good', 'OK', 'Poor'] },
    { k: 'washroom_ok', l: 'Room washrooms', t: 'select', opts: ['Good', 'OK', 'Poor'] },
    { k: 'terrace_ok', l: 'Terrace, water tank area, garbage', t: 'select', opts: ['Good', 'OK', 'Poor'] },
    { k: 'kitchen_ok', l: 'Kitchen', t: 'select', opts: ['Good', 'OK', 'Poor'] },
    { k: 'maint_done', l: 'Maintenance done today (what, which room)', t: 'text', sec: 'Maintenance' },
    { k: 'maint_pending', l: 'Maintenance still pending', t: 'text', opt: true },
    { k: 'pump_runs', l: 'Water pump runs today', t: 'num', sec: 'Water' },
    { k: 'hotwater', l: 'Hot water working in all rooms?', t: 'yesno' },
    { k: 'staff_present', l: 'Staff present today', t: 'num', sec: 'Staff' },
    { k: 'staff_notes', l: 'Staff late / absent / not working well', t: 'text', opt: true },
  ]},
  sheet_housekeeping: { cat: 'housekeeping', kind: 'sheet', title: 'Housekeeping daily paper', photo: { l: 'Photo of your filled daily paper', min: 1, max: 4 }, fields: [
    { k: 'staff_names', l: 'Housekeeping staff on duty today', t: 'textline' },
    { k: 'rooms_cleaned', l: 'Rooms cleaned today', t: 'textline', hint: 'Room numbers' },
    { k: 'washrooms', l: 'Washrooms of those rooms cleaned (toilet, basin, floor, mirror)?', t: 'yesno', sec: 'Cleaning' },
    { k: 'linen', l: 'Linen sets changed', t: 'num' },
    { k: 'dust_rooms', l: 'Rooms dusted (tables, TV, side tables, wardrobe)?', t: 'yesno', sec: 'Dusting' },
    { k: 'dust_fans', l: 'Fans, lights and AC dusted?', t: 'yesno' },
    { k: 'dust_windows', l: 'Windows, glass and mirrors cleaned?', t: 'yesno' },
    { k: 'dust_common', l: 'Lobby, corridors and stairs dusted and mopped?', t: 'yesno' },
    { k: 'garbage', l: 'Garbage removed from all floors?', t: 'yesno' },
    { k: 'issues', l: 'Room problems found (leak, AC, TV, bulb, bad smell)', t: 'text', opt: true, sec: 'Problems' },
    { k: 'supplies_low', l: 'Supplies running low (soap, shampoo, tissue, linen)', t: 'textline', opt: true },
  ]},
  issue: { cat: null, title: 'Report a problem', photo: { l: 'Photo of the problem', min: 0, max: 4 }, fields: [
    { k: 'type', l: 'What kind of problem?', t: 'select', opts: [] },
    { k: 'room', l: 'Which room?', t: 'room1', opt: true, hint: 'Skip if it is not in a room' },
    { k: 'place', l: 'Or where?', t: 'textline', opt: true, hint: 'e.g. water tank, kitchen, 2nd floor corridor' },
    { k: 'details', l: 'What is the problem?', t: 'text' },
    { k: 'urgent', l: 'Urgent? (a guest is affected right now)', t: 'yesno' },
  ]},
};
const formOf = (kind, cat) => kind === 'sheet' ? TEAM_FORMS['sheet_' + cat] : TEAM_FORMS[kind];
const ROOMCHECK_STATES = [{ k: 'ok', l: 'OK' }, { k: 'issue', l: 'Issue' }];
const hmMin = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const minsInto = (date, iso) => Math.floor((new Date(iso) - parseYmd(date)) / 60000);
const roomsOk = d => { const rc = d.roomcheck || {}; return S.cfg.rooms.filter(r => !rc[r]); };
const nameKey = n => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
const ago = iso => { const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} day${m >= 2880 ? 's' : ''}`; };
const fmtMin = m => { const d = new Date(); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return fmtTime(d.toISOString()); };

// Each category has times its main update is due. An update counts for the first slot whose window it falls in.
function slotsFor(cat, date, updates) {
  const times = ((S.cfg.team_schedule || {})[cat]) || [];
  const g = S.cfg.team_grace_min ?? 45;
  const main = updates.filter(u => u.category === cat && u.kind === CAT[cat].main && u.date === date).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const t = today(), nowM = date === t ? minsInto(date, new Date().toISOString()) : date < t ? 1e9 : -1;
  let start = 0;
  const out = times.map(hm => {
    const due = hmMin(hm), end = due + g;
    const hit = main.find(u => { const m = minsInto(date, u.created_at); return m >= start && m < end; });
    const st = hit ? (minsInto(date, hit.created_at) <= due ? 'ok' : 'late') : nowM >= end ? 'missed' : nowM >= start ? 'due' : 'later';
    start = end;
    return { hm, due, st, u: hit || null };
  });
  const sd = (S.cfg.team_sheet_due || {})[cat];
  if (sd) {
    const due = hmMin(sd), sheet = updates.filter(u => u.category === cat && u.kind === 'sheet' && u.date === date).sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    out.push({ hm: sd, due, sheet: true, u: sheet || null, st: sheet ? (minsInto(sheet.date, sheet.created_at) <= due + g ? 'ok' : 'late') : nowM >= due + g ? 'missed' : nowM >= due - 120 ? 'due' : 'later' });
  }
  return out;
}
function foodSummary(date, updates) {
  const bills = updates.filter(u => u.kind === 'food_bill' && u.date === date);
  const total = bills.reduce((a, u) => a + (num(u.data.total) || 0), 0);
  const byPay = {};
  for (const u of bills) { const p = u.data.payment || '—'; byPay[p] = (byPay[p] || 0) + (num(u.data.total) || 0); }
  const close = updates.filter(u => u.kind === 'food_close' && u.date === date).slice(-1)[0] || null;
  let mismatch = null;
  if (close) {
    const pc = num(close.data.paper_count), pt = num(close.data.paper_total);
    const parts = [];
    if (pc != null && pc !== bills.length) parts.push(`paper has ${pc} bills, app has ${bills.length}`);
    if (pt != null && Math.abs(pt - total) > (S.cfg.money_tolerance || 100)) parts.push(`paper total ${inr(pt)}, app total ${inr(total)}`);
    if (parts.length) mismatch = parts.join(' · ');
  }
  return { bills, total, byPay, close, mismatch, notInCms: bills.filter(u => u.data.for === 'Room guest' && u.data.in_cms === 'no').length };
}
function teamFlags(T, date) {
  const out = [];
  if (!T || T.date !== date) return out;
  for (const c of CAT_ORDER) for (const s of slotsFor(c, date, T.updates))
    if (s.st === 'missed') out.push(s.sheet
      ? { lvl: 'red', urgent: true, title: `${CAT[c].l}: daily paper NOT sent`, detail: `Due by ${fmtHM(s.hm)} with the photo of the filled paper` }
      : { lvl: 'red', urgent: c !== 'kitchen', title: `${CAT[c].l}: ${fmtHM(s.hm)} update MISSED`, detail: `Nobody sent the ${CAT[c].mainL.toLowerCase()}` });
  out.push(...sheetFlags(T.updates.filter(u => u.kind === 'sheet' && u.date === date)));
  const open = T.issues.filter(i => i.status === 'open');
  for (const i of open) {
    const old = (Date.now() - new Date(i.created_at)) / 3600000;
    if (i.urgent || old > 24) out.push({ lvl: 'red', urgent: true, title: `${i.urgent ? 'URGENT' : 'Not fixed for ' + ago(i.created_at)}: ${i.type}${i.room ? ' · Room ' + i.room : i.place ? ' · ' + i.place : ''}`, detail: `${i.details} — reported by ${i.by_name}, ${ago(i.created_at)} ago`, tissue: i.id });
    else out.push({ lvl: 'amber', title: `Open problem: ${i.type}${i.room ? ' · Room ' + i.room : i.place ? ' · ' + i.place : ''}`, detail: `${i.details} — ${i.by_name}, ${ago(i.created_at)} ago`, tissue: i.id });
  }
  const F = foodSummary(date, T.updates);
  if (F.mismatch) out.push({ lvl: 'red', urgent: true, title: 'Food bills do not match the paper', detail: F.mismatch, tu: F.close.id });
  if (F.notInCms) out.push({ lvl: 'red', urgent: true, title: `${F.notInCms} room food bill${F.notInCms > 1 ? 's' : ''} not on any guest bill`, detail: 'No checked-in guest was found in that room. Check the room number and add it in Guest Journey → Food bill.' });
  for (const u of T.updates.filter(x => x.kind === 'round' && x.date === date)) if (String(u.data.failed || '').trim()) out.push({ lvl: 'amber', title: `Supervisor: rooms NOT OK — ${u.data.failed}`, detail: `Round at ${fmtTime(u.created_at)} by ${u.by_name}`, tu: u.id });
  for (const u of T.updates.filter(x => ['rooms', 'round'].includes(x.kind) && x.date === date).slice(-2)) {
    if (u.data.tank_level === 'Low' || u.data.tank_level === 'Empty') out.push({ lvl: 'red', urgent: true, title: `Water tank ${u.data.tank_level.toUpperCase()}`, detail: `${u.by_name} at ${fmtTime(u.created_at)}`, tu: u.id });
    if (u.data.hotwater === 'no') out.push({ lvl: 'red', urgent: true, title: 'Hot water NOT working', detail: `${u.by_name} at ${fmtTime(u.created_at)}`, tu: u.id });
  }
  return out;
}
// What the daily papers say: things the owner must see
function sheetFlags(sheets) {
  const out = [];
  const F = (lvl, title, detail, u) => out.push({ lvl, title, detail, tu: u.id, urgent: lvl === 'red' });
  const ota = [];
  for (const u of sheets) {
    const d = u.data, who = `${u.by_name} · ${CAT[u.category].l}`;
    if (d.roomcheck) {
      const miss = roomsOk(d), bad = Object.keys(d.roomcheck).filter(r => d.roomcheck[r] === 'issue');
      if (miss.length) F('amber', `Rooms NOT cross-checked: ${miss.join(', ')}`, who, u);
      if (bad.length) F('amber', `Room check found problems: ${bad.join(', ')}`, `${d.roomcheck_issue || ''} — ${who}`, u);
    }
    if (d.ota_checked === 'no') F('red', 'OTA prices NOT checked', who, u);
    if (d.ota_checked === 'yes') ota.push(u);
    if (d.neg_review === 'yes') F('red', 'Negative review today', `${d.neg_review_action || ''} — ${who}`, u);
    if (d.finance_updated === 'no') F('red', "Today's money NOT entered in the hotel software", who, u);
    if (d.food_all_entered === 'no') F('red', 'Not all food bills entered', who, u);
    for (const [k, l] of [['breakfast_ok', 'Breakfast late or not good'], ['clean_ok', 'Reception / lobby not clean'], ['kitchen_clean', 'Kitchen not clean / food not ok'], ['hygiene_ok', 'Hygiene round NOT done'],
      ['hotwater', 'Hot water not working'], ['washrooms', 'Washrooms NOT cleaned'], ['dust_rooms', 'Rooms NOT dusted'], ['dust_fans', 'Fans / lights / AC NOT dusted'], ['dust_windows', 'Windows and mirrors NOT cleaned'],
      ['dust_common', 'Lobby / corridors NOT dusted'], ['garbage', 'Garbage NOT removed']]) if (d[k] === 'no') F('amber', l, who, u);
    const poor = ['lobby_ok', 'stairs_ok', 'washroom_ok', 'terrace_ok', 'kitchen_ok'].filter(k => d[k] === 'Poor');
    if (poor.length) F('amber', `Supervisor marked POOR: ${poor.map(k => ({ lobby_ok: 'lobby', stairs_ok: 'stairs/corridors', washroom_ok: 'washrooms', terrace_ok: 'terrace/tank', kitchen_ok: 'kitchen' })[k]).join(', ')}`, who, u);
    if (String(d.maint_pending || '').trim()) F('amber', 'Maintenance pending', `${d.maint_pending} — ${who}`, u);
    if (String(d.issues || '').trim()) F('amber', 'Housekeeping found problems', `${d.issues} — ${who}`, u);
  }
  // Same room should cost about the same on every OTA (rate parity)
  for (const u of ota) {
    const v = ['ota_mmt', 'ota_bcom', 'ota_agoda'].map(k => num(u.data[k])).filter(x => x > 0);
    if (v.length >= 2 && Math.max(...v) > Math.min(...v) * 1.1) F('amber', 'OTA prices do not match each other', `MakeMyTrip ${inr(u.data.ota_mmt)}, Booking.com ${inr(u.data.ota_bcom)}${num(u.data.ota_agoda) ? ', Agoda ' + inr(u.data.ota_agoda) : ''} — ${u.by_name}`, u);
    const cmp = num(u.data.ota_compare), mine = num(u.data.ota_mmt);
    if (cmp > 0 && mine > 0 && mine > cmp * 1.25) F('amber', 'Our OTA price is much higher than nearby hotels', `Ours ${inr(mine)} on MakeMyTrip, nearby ${inr(cmp)} — ${u.by_name}`, u);
  }
  return out;
}
// Who did what over a period: per category on-time %, per person counts.
function productivity(R, from, to) {
  const cats = {}, people = {};
  const P = (n) => { const k = nameKey(n); if (!k) return null; return people[k] || (people[k] = { name: String(n).trim(), updates: 0, slots: 0, late: 0, issues: 0, fixed: 0, bills: 0, cats: {}, last: '' }); };
  for (const c of CAT_ORDER) cats[c] = { total: 0, ok: 0, late: 0, missed: 0, updates: 0 };
  for (let d = from; d <= to; d = addDays(d, 1)) for (const c of CAT_ORDER) for (const s of slotsFor(c, d, R.updates)) {
    if (s.st === 'later' || s.st === 'due') continue;
    cats[c].total++; cats[c][s.st]++;
    if (s.u) { const p = P(s.u.by_name); if (p) { p.slots++; if (s.st === 'late') p.late++; } }
  }
  for (const u of R.updates) {
    const p = P(u.by_name); if (!p) continue;
    p.updates++; p.cats[u.category] = (p.cats[u.category] || 0) + 1; if (u.kind === 'food_bill') p.bills++;
    if (u.created_at > p.last) p.last = u.created_at;
    if (cats[u.category]) cats[u.category].updates++;
  }
  for (const i of R.issues) {
    if (i.date >= from && i.date <= to) { const p = P(i.by_name); if (p) { p.issues++; if (i.created_at > p.last) p.last = i.created_at; } }
    if (i.fixed_by && i.fixed_at && i.fixed_at.slice(0, 10) >= from && i.fixed_at.slice(0, 10) <= to) { const p = P(i.fixed_by); if (p) p.fixed++; }
  }
  const fixedList = R.issues.filter(i => i.fixed_at);
  const avgFixH = fixedList.length ? fixedList.reduce((a, i) => a + (new Date(i.fixed_at) - new Date(i.created_at)) / 3600000, 0) / fixedList.length : null;
  return { cats, people: Object.values(people).sort((a, b) => (b.slots + b.updates) - (a.slots + a.updates)), avgFixH };
}
const pct = (a, b) => b ? Math.round(a * 100 / b) : null;

// ---------- team: name + home ----------
function teamHeader() {
  return `<header class="top"><div class="top-l"><div class="brand">${esc(S.cfg.hotel_name)}</div>
    <div class="who">Team updates${S.teamName ? ' · ' + esc(S.teamName) : ''}${S.cfg.demo ? ' · <b>Demo</b>' : ''}</div></div>
    <div class="top-r">${S.teamName ? `<button class="link-btn light" data-act="tname">Change name</button>` : ''}</div></header>`;
}
function renderTeamName() {
  const people = Object.values(S.cfg.team_people || {}).flat();
  const recent = [...(ls.get('teamNames') || []), ...people].filter((n, i, a) => n && a.findIndex(x => nameKey(x) === nameKey(n)) === i).slice(0, 10);
  app.innerHTML = `${teamHeader()}<main class="wrap narrow">${banner()}
    <h1 class="h1">Who is filling?</h1><p class="muted">Write your own name. Every update shows the owner who sent it and when.</p>
    ${recent.length ? `<div class="staff-grid">${recent.map(n => `<button class="staff-btn" data-act="tpickname" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div><div class="grp-label">Or a new name</div>` : ''}
    <form id="tnameForm" class="pin-form"><input id="tname" class="txt" type="text" maxlength="40" autocomplete="name" placeholder="Your name" value="" aria-label="Your name" required>
    <button class="btn primary" type="submit">Continue</button></form><p class="err" id="tnameErr"></p></main>`;
}
function slotChips(c, date, ups, owner) {
  const sl = slotsFor(c, date, ups);
  if (!sl.length) return '<span class="muted sm">No fixed time</span>';
  return `<div class="slots">${sl.map(s => {
    const p = s.sheet ? '📄 Paper ' : '';
    const lab = p + (s.st === 'ok' ? `✓ ${fmtTime(s.u.created_at)}` : s.st === 'late' ? `late ${fmtTime(s.u.created_at)}` : s.st === 'missed' ? `✗ ${fmtHM(s.hm)} missed` : s.st === 'due' ? `due ${fmtHM(s.hm)}` : (s.sheet ? 'by ' : '') + fmtHM(s.hm));
    const cls = { ok: 'green', late: 'amber', missed: 'red', due: 'blue', later: 'grey' }[s.st];
    return `<span class="chip ${cls}"${s.u ? ` data-act="topen" data-id="${s.u.id}"` : ''}>${lab}${s.u && owner ? ` · ${esc(s.u.by_name)}` : ''}</span>`;
  }).join('')}</div>`;
}
function teamQueued() { return S.queue.filter(q => q.api === 'team'); }
function teamAll() {
  const T = S.team || { updates: [], issues: [] };
  const q = teamQueued().filter(x => x.kind !== 'issue' && !T.updates.some(u => u.client_id === x.client_id)).map(x => ({ ...x, id: 'q' + x.client_id, queued: true }));
  return [...T.updates, ...q];
}
function issueRow(i, owner) {
  const fixed = i.status !== 'open';
  return `<div class="comp${fixed ? ' waived' : ''}">
    <div class="row-between"><b>${i.urgent && !fixed ? '<span class="chip red">Urgent</span> ' : ''}${esc(i.type)}${i.room ? ' · Room ' + esc(i.room) : ''}${i.place ? ' · ' + esc(i.place) : ''}</b><span class="muted sm">${fixed ? 'Fixed' : ago(i.created_at) + ' open'}</span></div>
    <div class="sm">${esc(i.details)}</div>
    <div class="muted sm">Reported by ${esc(i.by_name)} (${esc((CAT[i.category] || {}).l || '')}) · ${fmtDate(i.date)} ${fmtTime(i.created_at)}${fixed ? ` · fixed by ${esc(i.fixed_by)} ${fmtTime(i.fixed_at)}${i.fix_note ? ' — ' + esc(i.fix_note) : ''}` : ''}</div>
    ${i.photos.length ? `<div class="photos mini">${i.photos.map(p => `<img src="${esc(API.photoUrl(p))}" data-act="zoom" data-src="${esc(API.photoUrl(p))}" alt="Problem photo" loading="lazy">`).join('')}${(i.fix_photos || []).map(p => `<img class="fixph" src="${esc(API.photoUrl(p))}" data-act="zoom" data-src="${esc(API.photoUrl(p))}" alt="Fixed photo" loading="lazy">`).join('')}</div>` : ''}
    ${!fixed ? `<button class="btn sm" data-act="tfix" data-id="${i.id}">Mark fixed</button>` : owner ? `<button class="link-btn" data-act="treopen" data-id="${i.id}">Reopen</button>` : ''}
  </div>`;
}
function renderTeamHome() {
  if (!S.teamName) return renderTeamName();
  const t = today(), ups = teamAll(), T = S.team || { issues: [] };
  const open = T.issues.filter(i => i.status === 'open');
  const qi = teamQueued().filter(x => x.kind === 'issue').length;
  const tiles = CAT_ORDER.map(c => {
    const sl = slotsFor(c, t, ups);
    const miss = sl.filter(s => s.st === 'missed').length, due = sl.find(s => s.st === 'due'), next = sl.find(s => s.st === 'later');
    const last = ups.filter(u => u.category === c && u.date === t).slice(-1)[0];
    const st = miss ? 'due' : due ? 'due' : 'ok';
    return `<button class="cat-tile ${miss ? 'miss' : due ? 'dueb' : ''}" data-act="tcat" data-c="${c}"><span class="ci">${CAT[c].icon}</span><span class="cl">${CAT[c].l}</span>
      <span class="cs">${miss ? `<b>${miss} update${miss > 1 ? 's' : ''} missed</b>` : due ? `<b>Update due by ${fmtHM(due.hm)}</b>` : next ? `Next by ${fmtHM(next.hm)}` : sl.length ? 'All done for today ✓' : ''}</span>
      <span class="muted sm">${last ? `Last: ${fmtTime(last.created_at)} by ${esc(last.by_name)}` : 'Nothing yet today'}</span></button>`;
  }).join('');
  const feed = ups.filter(u => u.date === t).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 12);
  app.innerHTML = `${teamHeader()}<main class="wrap narrow">${banner()}
    <p class="muted">Pick what you are updating. Anyone on duty can fill any section, for example front desk can fill housekeeping or food bills.</p>
    <div class="cat-grid">${tiles}</div>
    <button class="btn primary block lg" data-act="tform" data-k="issue">⚠ Report a problem (maintenance, water, room)</button>
    <section class="card"><h2 class="h2">Open problems ${open.length ? `<span class="chip red">${open.length}</span>` : ''}</h2>
      ${qi ? `<p class="muted sm">${qi} problem report${qi > 1 ? 's' : ''} saved on this phone, waiting to upload.</p>` : ''}
      ${open.length ? open.map(i => issueRow(i, false)).join('') : '<p class="all-good">No open problems.</p>'}</section>
    <section class="card"><h2 class="h2">Today's updates</h2>
      ${feed.length ? `<ul class="plain">${feed.map(u => `<li class="row-between"><span>${CAT[u.category].icon} ${esc(teamTitle(u))}<div class="muted sm">${esc(u.by_name)}</div></span><span class="muted sm">${fmtTime(u.created_at)} ${u.queued ? '<span class="chip blue">Waiting to upload</span>' : ''}</span></li>`).join('')}</ul>` : '<p class="muted">Nothing yet today.</p>'}</section>
    ${installHint()}
    <p class="center"><button class="link-btn" data-act="texit">Leave the team link on this phone</button></p></main>`;
}
function teamTitle(u) {
  if (u.kind === 'food_bill') return `Food bill ${inr(u.data.total)}${u.data.room ? ' · Room ' + u.data.room : u.data.for ? ' · ' + u.data.for : ''}`;
  if (u.kind === 'sheet') return (CAT[u.category] || {}).sheetL || 'Daily paper';
  return (TEAM_FORMS[u.kind] || { title: u.kind }).title;
}
function renderTeamCat() {
  const c = S.tcat, t = today(), ups = teamAll().filter(u => u.category === c && u.date === t);
  const acts = c === 'kitchen'
    ? `<button class="btn primary block lg" data-act="tform" data-k="food_bill">+ New food bill</button><button class="btn block" data-act="tform" data-k="food_close">Close food bills for the day</button>`
    : `<button class="btn primary block lg" data-act="tform" data-k="${CAT[c].main}">Fill ${CAT[c].mainL.toLowerCase()}</button>
       <button class="btn primary block" data-act="tform" data-k="sheet">📄 Send my daily paper (end of shift)</button>
       ${c === 'fd_pm' || c === 'fd_am' ? `<button class="btn block" data-act="tform" data-k="food_bill">+ Food bill (for kitchen)</button>` : ''}`;
  let extra = '';
  if (c === 'kitchen') {
    const F = foodSummary(t, ups);
    extra = `<section class="card"><h2 class="h2">Food bills today</h2><div class="rec-nums"><div><b>${F.bills.length}</b><span>Bills</span></div><div><b>${inr(F.total)}</b><span>Total</span></div></div>
      ${F.bills.length ? `<ul class="plain">${F.bills.slice().reverse().map(u => `<li class="row-between" data-act="topen" data-id="${u.id}"><span>${esc(u.data.bill_no ? '#' + u.data.bill_no + ' · ' : '')}${u.data.room ? 'Room ' + esc(u.data.room) : esc(u.data.for || '')}<div class="muted sm">${esc((u.data.items || []).map(i => i.q + '× ' + i.n).join(', '))}</div></span><span class="r"><b>${inr(u.data.total)}</b><div class="muted sm">${esc(u.data.payment || '')} · ${fmtTime(u.created_at)}</div></span></li>`).join('')}</ul>` : ''}</section>`;
  }
  app.innerHTML = `${teamHeader()}<main class="wrap narrow">${banner()}
    <button class="back" data-act="thome">‹ Back</button>
    <h1 class="h1">${CAT[c].icon} ${CAT[c].l}</h1>
    <div class="field"><div class="lbl">Today's update times</div>${slotChips(c, t, teamAll(), false)}</div>
    ${acts}
    <button class="btn block" data-act="tform" data-k="issue">⚠ Report a problem</button>
    <a class="btn block" href="/team/print?s=${c}" target="_blank" rel="noopener">🖨 Print the blank daily paper</a>
    ${CAT[c].shift ? `<p class="muted sm center">Shift ${esc(CAT[c].shift)}</p>` : ''}
    ${extra}
    <section class="card"><h2 class="h2">Sent today</h2>${ups.length ? `<ul class="plain">${ups.slice().reverse().map(u => `<li class="row-between"><span>${esc(teamTitle(u))}<div class="muted sm">${esc(u.by_name)}</div></span><span class="muted sm">${fmtTime(u.created_at)}${u.queued ? ' <span class="chip blue">Waiting to upload</span>' : ''}</span></li>`).join('')}</ul>` : '<p class="muted">Nothing yet today.</p>'}</section>
  </main>`;
}
async function openTeamForm(kind) {
  const def = formOf(kind, S.tcat);
  if (!def) return;
  if (kind === 'issue') def.fields[0].opts = S.cfg.issue_types || [];
  const cat = def.cat || S.tcat || 'fd_am';
  const key = `team|${kind}|${cat}|${today()}`;
  let d = null;
  try { d = await Store.getDraft(key); } catch (e) {}
  S.form = { key, team: true, kind: def.kind || kind, cat, def, date: today(), data: (d && d.data) || {}, photos: (d && d.photos) || [], errors: [] };
  if (kind === 'food_bill' && !S.form.data.items) S.form.data.items = [{ n: '', q: 1, r: '' }];
  if (kind === 'food_bill' && !S.menu && API.teamMenu) API.teamMenu().then(r => { S.menu = r.items || []; if (S.form && S.form.kind === 'food_bill') { const dl = document.getElementById('menuList'); if (dl) dl.innerHTML = menuOpts(); } }, () => {});
  if (kind === 'rooms' && !S.form.data.rooms) {
    const last = (S.team ? S.team.updates : []).filter(u => u.kind === 'rooms').slice(-1)[0];
    if (last && last.data.rooms) S.form.data.rooms = { ...last.data.rooms };
  }
  S.view = 'tform'; render(); window.scrollTo(0, 0);
}
const menuOpts = () => (S.menu || []).map(m => `<option value="${esc(m.n)}">${esc(inr(m.r))}</option>`).join('');
function itemsTotal(items) { return (items || []).reduce((a, i) => a + (num(i.q) || 0) * (num(i.r) || 0), 0); }
function billCheckHtml() {
  const F = foodSummary(today(), teamAll()), d = S.form.data;
  const pc = num(d.paper_count), pt = num(d.paper_total);
  const head = `Entered in this app today: <b>${F.bills.length} bill${F.bills.length === 1 ? '' : 's'}, ${inr(F.total)}</b>`;
  if (pc == null && pt == null) return `<span class="muted">${head}</span>`;
  const bad = (pc != null && pc !== F.bills.length) || (pt != null && Math.abs(pt - F.total) > (S.cfg.money_tolerance || 100));
  return bad ? `<span class="bad">${head}. This does not match the paper. Enter the missing bills first.</span>` : `<span class="ok">✓ ${head}. Matches the paper.</span>`;
}
function renderTeamForm() {
  const f = S.form, def = f.def;
  app.innerHTML = `${teamHeader()}<main class="wrap narrow">${banner()}
    <button class="back" data-act="tback">‹ Back</button>
    <h1 class="h1">${esc(def.title)}</h1>
    <p class="muted">${CAT[f.cat].icon} ${CAT[f.cat].l} · ${fmtDate(f.date)} · filled by <b>${esc(S.teamName)}</b></p>
    ${f.kind === 'sheet' ? '<p class="banner blue">Copy the answers from your filled paper, then add a clear photo of the paper at the bottom. Fill it before you leave.</p>' : ''}
    ${f.kind === 'issue' ? `<div class="field"><div class="lbl">Which section is reporting?</div><div class="seg">${CAT_ORDER.map(c => `<button type="button" class="seg-btn${f.cat === c ? ' on' : ''}" data-act="tsetcat" data-c="${c}">${CAT[c].l}</button>`).join('')}</div></div>` : ''}
    <form id="eodForm" novalidate>
      ${def.fields.map(fieldHtml).join('')}
      <div class="field${f.errors.includes('_photos') ? ' has-err' : ''}"><div class="lbl">${esc(def.photo.l)}${def.photo.min ? '' : ' <span class="opt">optional</span>'}</div>
        <div class="photos">${f.photos.map((p, i) => `<div class="ph"><img src="${p}" alt="Photo ${i + 1}"><button type="button" class="ph-x" data-act="rmphoto" data-i="${i}" aria-label="Remove photo">×</button></div>`).join('')}</div>
        ${f.photos.length < def.photo.max ? `<div class="photo-btns"><label class="btn"><input type="file" accept="image/*" capture="environment" data-photo hidden>📷 Take photo</label><label class="btn"><input type="file" accept="image/*" multiple data-photo hidden>From gallery</label></div>` : ''}
      </div>
      ${f.errors.length ? `<p class="err">Please fill the items marked in red.</p>` : ''}
      <button class="btn primary block lg" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Sending…' : f.kind === 'issue' ? 'Send problem report' : 'Send update'}</button>
    </form></main>`;
}
async function submitTeamForm() {
  if (S.busy) return;
  const f = S.form;
  f.errors = validate();
  if (f.errors.length) { render(); const e = document.querySelector('.has-err'); e && e.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  S.busy = true; render();
  const data = { ...f.data };
  if (f.kind === 'food_bill') { data.items = (data.items || []).filter(i => String(i.n || '').trim() && num(i.q) > 0).map(i => ({ n: String(i.n).trim(), q: num(i.q), r: num(i.r) || 0 })); data.total = itemsTotal(data.items); if (data.for !== 'Room guest') { delete data.room; delete data.in_cms; } }
  const sub = { api: 'team', client_id: uuid(), category: f.cat, kind: f.kind, date: f.date, by_name: S.teamName, data, photos: f.photos, created_at: new Date().toISOString() };
  let msg;
  try {
    const r = await API.teamAdd(sub);
    msg = f.kind === 'issue' ? 'Problem reported. Thank you!' : r && r.kot_no ? `Food bill added to the guest's room bill (${r.kot_no}).` : r && r.no_booking ? 'Saved. No checked-in guest in this room, so it is not on any room bill.' : 'Update sent. Thank you!';
  }
  catch (e) {
    if (e instanceof NetErr) { await Store.enqueue(sub); msg = 'Saved on this phone. It will upload when internet is back.'; }
    else { S.busy = false; render(); toast(e.message, true); if (e.status === 403 && /link/.test(e.message)) logoutLocal(); return; }
  }
  Store.delDraft(f.key).catch(() => {});
  S.busy = false; S.form = null; S.view = f.kind === 'issue' ? 'home' : 'tcat'; S.tcat = f.cat;
  await loadTeam(); render(); window.scrollTo(0, 0); toast(msg);
}
function renderIssueFix() {
  const fx = S.tfix, i = (S.team ? S.team.issues : []).find(x => x.id === fx.id);
  if (!i) { S.view = 'home'; S.tfix = null; return render(); }
  app.innerHTML = `${S.me.role === 'admin' ? header() : teamHeader()}<main class="wrap narrow">
    <button class="back" data-act="tfixback">‹ Back</button>
    <h1 class="h1">Mark problem fixed</h1>
    ${issueRow(i, false).replace(/<button[^>]*data-act="tfix"[^>]*>.*?<\/button>/, '')}
    <div class="field"><label class="lbl" for="fixnote">What was done? <span class="opt">optional</span></label><textarea id="fixnote" data-fk="note" rows="2">${esc(fx.note)}</textarea></div>
    <div class="field"><div class="lbl">Photo after fixing <span class="opt">optional</span></div>
      <div class="photos">${fx.photos.map((p, k) => `<div class="ph"><img src="${p}" alt="Photo ${k + 1}"><button type="button" class="ph-x" data-act="fxrm" data-i="${k}" aria-label="Remove photo">×</button></div>`).join('')}</div>
      ${fx.photos.length < 3 ? `<div class="photo-btns"><label class="btn"><input type="file" accept="image/*" capture="environment" data-fixphoto hidden>📷 Take photo</label></div>` : ''}</div>
    ${fx.err ? `<p class="err">${esc(fx.err)}</p>` : ''}
    <button class="btn primary block lg" data-act="tfixsend" ${fx.busy ? 'disabled' : ''}>${fx.busy ? 'Saving…' : 'Fixed ✓'}</button></main>`;
}

// ---------- owner: team page ----------
async function loadTeam() {
  if (!API.teamDay) return;
  const date = S.me && S.me.role === 'admin' ? S.date : today();
  try { const r = await API.teamDay(date); S.team = r; ls.set('team_' + date, r); }
  catch (e) { if (!S.team || S.team.date !== date) S.team = ls.get('team_' + date) || { date, updates: [], issues: [] }; if (e.status === 403 && MODE === 'staff') logoutLocal(); }
  S.queue = await Store.queued().catch(() => []);
}
async function loadTeamPage() {
  S.teamRange = null; render();
  const from = addDays(S.date, -6);
  try {
    const [d, r, k] = await Promise.all([API.teamDay(S.date), API.teamRange(from, S.date), S.teamKey ? { key: S.teamKey } : API.teamLink()]);
    S.team = d; S.teamRange = { from, to: S.date, ...r }; S.teamKey = k.key;
  } catch (e) { toast(e.message, true); }
  render();
}
const teamUrl = () => location.origin + '/team?t=' + encodeURIComponent(S.teamKey || '');
function teamDashHtml() {
  const T = S.team;
  if (!T || T.date !== S.date) return '';
  const open = T.issues.filter(i => i.status === 'open'), F = foodSummary(S.date, T.updates);
  return `<section class="card span2" id="sec-team"><div class="row-between"><h2 class="h2">Team updates</h2><button class="btn sm" data-act="team">Open team page ›</button></div>
    ${CAT_ORDER.map(c => `<div class="team-row"><div class="sname">${CAT[c].icon} ${CAT[c].l}</div>${slotChips(c, S.date, T.updates, true)}</div>`).join('')}
    <div class="rec-nums"><div><b>${open.length}</b><span>Open problems</span></div><div><b>${F.bills.length}</b><span>Food bills</span></div><div><b>${inr(F.total)}</b><span>Food total</span></div></div></section>`;
}
function renderTeamPage() {
  const t = today();
  const T = S.team && S.team.date === S.date ? S.team : null, R = S.teamRange;
  let body = '<div class="card muted">Loading…</div>';
  if (T) {
    const F = foodSummary(S.date, T.updates);
    const open = T.issues.filter(i => i.status === 'open').sort((a, b) => (b.urgent - a.urgent) || a.created_at.localeCompare(b.created_at));
    const done = T.issues.filter(i => i.status !== 'open');
    const link = `<section class="card span2"><h2 class="h2">Staff link</h2>
      <p class="muted sm">Send this one link to all staff (WhatsApp group). They open it, write their name, pick Front desk, Supervisor, Housekeeping or Kitchen, and send updates. No PIN needed. If the link leaks, make a new one: the old link stops working at once.</p>
      ${S.teamKey ? `<div class="linkbox"><input class="txt" readonly value="${esc(teamUrl())}" aria-label="Staff link"></div>
      <div class="row-gap"><button class="btn sm" data-act="tcopy">Copy link</button><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Hotel team updates. Open this link, write your name and send your updates: ' + teamUrl())}">Share on WhatsApp</a>
      <a class="btn sm" href="/team/print?s=all" target="_blank" rel="noopener">🖨 Print daily papers</a><button class="btn sm" data-act="tnewlink">${S.tnewArm ? 'Tap again: old link will stop working' : 'Make a new link'}</button></div>` : '<p class="muted">Loading link…</p>'}</section>`;
    const sections = CAT_ORDER.map(c => {
      const ups = T.updates.filter(u => u.category === c).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return `<section class="card"><h2 class="h2">${CAT[c].icon} ${CAT[c].l}</h2>${slotChips(c, S.date, T.updates, true)}
        ${ups.length ? `<ul class="flags">${ups.map(u => `<li class="flag tu" data-act="topen" data-id="${u.id}">${u.photos.length ? `<img class="thumb" src="${esc(API.photoUrl(u.photos[0]))}" alt="" loading="lazy">` : '<div class="thumb empty">—</div>'}<div class="fx"><div class="ft">${esc(teamTitle(u))}</div><div class="fd">${esc(u.by_name)} · ${fmtTime(u.created_at)}${(new Date(u.received_at) - new Date(u.created_at)) > 30 * 60000 ? ' · uploaded later' : ''}${u.photos.length ? ` · ${u.photos.length} photo${u.photos.length > 1 ? 's' : ''}` : ''}</div></div><span class="chev">›</span></li>`).join('')}</ul>` : '<p class="muted">No updates this day.</p>'}</section>`;
    }).join('');
    const pays = Object.entries(F.byPay).map(([p, v]) => `<tr><td>${esc(p)}</td><td class="r">${inr(v)}</td></tr>`).join('');
    const food = `<section class="card" id="sec-food"><h2 class="h2">Food bills</h2>
      <div class="rec-nums"><div><b>${F.bills.length}</b><span>Bills</span></div><div><b>${inr(F.total)}</b><span>Total</span></div><div><b>${F.close ? '✓' : '—'}</b><span>Day closed</span></div></div>
      ${F.mismatch ? `<p class="err sm">Paper and app don't match: ${esc(F.mismatch)}</p>` : F.close ? '<p class="ok sm">Paper bills match the app ✓</p>' : ''}
      ${pays ? `<table class="tbl">${pays}</table>` : ''}
      ${F.bills.length ? `<ul class="plain">${F.bills.map(u => `<li class="row-between" data-act="topen" data-id="${u.id}"><span>${u.data.bill_no ? '#' + esc(u.data.bill_no) + ' · ' : ''}${u.data.room ? 'Room ' + esc(u.data.room) : esc(u.data.for || '')}<div class="muted sm">${esc((u.data.items || []).map(i => i.q + '× ' + i.n).join(', '))}</div></span><span class="r"><b>${inr(u.data.total)}</b><div class="muted sm">${esc(u.by_name)} · ${fmtTime(u.created_at)}</div></span></li>`).join('')}</ul>` : ''}</section>`;
    const issues = `<section class="card" id="sec-issues"><h2 class="h2">Problems reported ${open.length ? `<span class="chip red">${open.length} open</span>` : ''}</h2>
      ${open.length ? open.map(i => issueRow(i, true)).join('') : '<p class="all-good">No open problems.</p>'}
      ${done.length ? `<div class="grp-label">Fixed / closed</div>${done.map(i => issueRow(i, true)).join('')}` : ''}</section>`;
    let prod = '<section class="card span2"><h2 class="h2">Last 7 days</h2><p class="muted">Loading…</p></section>';
    if (R) {
      const P = productivity(R, R.from, R.to);
      prod = `<section class="card span2" id="sec-prod"><h2 class="h2">Last 7 days · ${fmtDate(R.from)} – ${fmtDate(R.to)}</h2>
        <div class="tbl-scroll"><table class="tbl"><thead><tr><th>Section</th><th class="r">On time</th><th class="r">Late</th><th class="r">Missed</th><th class="r">Score</th></tr></thead><tbody>
        ${CAT_ORDER.map(c => { const x = P.cats[c], sc = pct(x.ok + x.late * 0.5, x.total); return `<tr class="${sc != null && sc < 60 ? 'bad' : sc != null && sc < 85 ? 'warn' : ''}"><td>${CAT[c].icon} ${CAT[c].l}</td><td class="r">${x.ok}</td><td class="r">${x.late}</td><td class="r">${x.missed}</td><td class="r"><b>${sc == null ? '—' : sc + '%'}</b></td></tr>`; }).join('')}
        </tbody></table></div>
        <div class="grp-label">Who did the work</div>
        ${P.people.length ? `<div class="tbl-scroll"><table class="tbl"><thead><tr><th>Name</th><th class="r">Updates</th><th class="r">On-time slots</th><th class="r">Food bills</th><th class="r">Problems reported</th><th class="r">Fixed</th><th>Last seen</th></tr></thead><tbody>
        ${P.people.map(p => `<tr><td>${esc(p.name)}<div class="muted sm">${Object.keys(p.cats).map(c => CAT[c] ? CAT[c].l : c).join(', ')}</div></td><td class="r">${p.updates}</td><td class="r">${p.slots - p.late}${p.late ? ` <span class="muted sm">+${p.late} late</span>` : ''}</td><td class="r">${p.bills}</td><td class="r">${p.issues}</td><td class="r">${p.fixed}</td><td class="muted sm">${p.last ? fmtDate(p.last.slice(0, 10)) + ' ' + fmtTime(p.last) : ''}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted">No updates in these days.</p>'}
        <p class="muted sm">Score = updates sent on time (late counts half) out of all due updates. Names are as staff typed them.${P.avgFixH != null ? ` Problems take about ${P.avgFixH < 1 ? 'under 1 hour' : Math.round(P.avgFixH) + ' hours'} to fix.` : ''}</p></section>`;
    }
    const sheets = T.updates.filter(u => u.kind === 'sheet' && (u.category === 'fd_am' || u.category === 'fd_pm'));
    const KEYS = [['enquiries', 'Enquiries'], ['b2b', 'B2B deals discussed'], ['bookings_today', 'New bookings'], ['guests_talked', 'Guests talked to'], ['reviews_received', 'Reviews received'],
      ['reviews_upgraded', 'Reviews upgraded'], ['neg_review', 'Negative review'], ['pending_collected', 'Pending money collected'], ['ota_checked', 'OTA prices checked'], ['finance_updated', 'Finance updated'], ['food_bills', 'Food bills entered']];
    const papers = `<section class="card span2" id="sec-papers"><h2 class="h2">Front desk daily papers</h2>
      ${sheets.length ? `<div class="tbl-scroll"><table class="tbl"><thead><tr><th></th>${sheets.map(u => `<th class="r" data-act="topen" data-id="${u.id}">${esc(u.by_name)}<div class="muted sm">${esc(CAT[u.category].l)}</div></th>`).join('')}</tr></thead><tbody>
      ${KEYS.filter(([k]) => sheets.some(u => u.data[k] != null && u.data[k] !== '')).map(([k, l]) => `<tr><td>${l}</td>${sheets.map(u => { const v = u.data[k]; const bad = (k === 'ota_checked' || k === 'finance_updated') && v === 'no' || k === 'neg_review' && v === 'yes'; return `<td class="r${bad ? ' bad' : ''}">${v == null || v === '' ? '—' : v === 'yes' ? 'Yes' : v === 'no' ? 'No' : k === 'pending_collected' ? inr(v) : esc(v)}</td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div><p class="muted sm">Tap a name to see the full paper and its photo.</p>` : '<p class="muted">No front desk paper sent for this day yet.</p>'}</section>`;
    const fl = teamFlags(T, S.date);
    fl.sort((a, b) => (a.lvl === b.lvl ? 0 : a.lvl === 'red' ? -1 : 1));
    const flags = `<section class="card span2" id="sec-flags"><h2 class="h2">Needs attention</h2>${fl.length
      ? `<ul class="flags">${fl.map(f => `<li class="flag ${f.lvl}"${f.tu ? ` data-act="topen" data-id="${f.tu}"` : ''}><span class="dot"></span><div class="fx"><div class="ft">${esc(f.title)}</div>${f.detail ? `<div class="fd">${esc(f.detail)}</div>` : ''}</div>${f.tu ? '<span class="chev">›</span>' : ''}</li>`).join('')}</ul>`
      : '<p class="all-good">All clear: nothing missed for this day.</p>'}
      ${T.live ? `<p class="muted sm">Hotel software right now: ${T.live.inHouse} room${T.live.inHouse === 1 ? '' : 's'} checked in.</p>` : ''}</section>`;
    body = `${flags}${link}<div class="dash-grid">${papers}${issues}${food}${sections}${prod}</div>`;
  }
  const lbl = S.date === t ? 'Today' : S.date === addDays(t, -1) ? 'Yesterday' : '';
  app.innerHTML = `${header()}<main class="wrap wide">
    <div class="datebar"><button class="icon-btn" data-act="tday" data-d="-1" aria-label="Previous day">‹</button>
      <div class="dt"><span class="dt-main">Team · ${fmtDate(S.date)}</span><span class="muted sm">${lbl}</span></div>
      <button class="icon-btn" data-act="tday" data-d="1" ${S.date >= t ? 'disabled' : ''} aria-label="Next day">›</button></div>
    ${body}</main>`;
}
function findTu(id) { return [...(S.team ? S.team.updates : []), ...(S.teamRange ? S.teamRange.updates : [])].find(u => String(u.id) === String(id)); }
function teamSheetHtml(u) {
  const def = formOf(u.kind, u.category) || { fields: [] };
  const rows = def.fields.filter(f => !['billcheck'].includes(f.t) && (!f.show_if || u.data[f.show_if[0]] === f.show_if[1])).map(f => {
    let v = u.data[f.k], shown;
    if (f.t === 'roomcheck') { const rv = v || {}; const ok = Object.keys(rv).filter(r => rv[r] === 'ok'), bad = Object.keys(rv).filter(r => rv[r] === 'issue'), miss = S.cfg.rooms.filter(r => !rv[r]);
      shown = `<div><b>OK:</b> ${esc(ok.join(', ') || '—')}</div>${bad.length ? `<div class="neg"><b>Issue:</b> ${esc(bad.join(', '))}</div>` : ''}${miss.length ? `<div class="neg"><b>Not checked:</b> ${esc(miss.join(', '))}</div>` : ''}`; }
    else if (f.t === 'rooms') { const rv = v || {}; shown = ROOM_STATES.map(st => { const l = Object.keys(rv).filter(r => rv[r] === st.k); return l.length ? `<div><b>${st.l}:</b> ${esc(l.join(', '))}</div>` : ''; }).join('') || '—'; }
    else if (f.t === 'items') shown = `<table class="mini">${(v || []).map(i => `<tr><td>${esc(i.n)}</td><td>${i.q} × ${inr(i.r)}</td><td class="r">${inr(i.q * i.r)}</td></tr>`).join('')}<tr><td colspan="2"><b>Total</b></td><td class="r"><b>${inr(u.data.total)}</b></td></tr></table>`;
    else shown = `<span class="${(f.t === 'yesno' && v === 'no') || (f.k === 'tank_level' && (v === 'Low' || v === 'Empty')) ? 'neg' : ''}">${esc(fmtVal(f, v))}</span>`;
    return `<tr><th>${esc(f.l)}</th><td>${shown}</td></tr>`;
  }).join('');
  return `<div class="sheet-bg" data-act="close"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Update details">
    <div class="sheet-head"><div><div class="h2">${esc(teamTitle(u))}</div><div class="muted sm">${CAT[u.category].l} · ${esc(u.by_name)} · ${fmtDate(u.date)} ${fmtTime(u.created_at)}${(new Date(u.received_at) - new Date(u.created_at)) > 30 * 60000 ? ` · uploaded ${fmtTime(u.received_at)}` : ''}</div></div>
      <button class="icon-btn" data-act="close" aria-label="Close">✕</button></div>
    <div class="sheet-body">
      ${u.photos.length ? `<div class="photos big">${u.photos.map(p => `<img src="${esc(API.photoUrl(p))}" data-act="zoom" data-src="${esc(API.photoUrl(p))}" alt="Photo">`).join('')}</div><div class="hint center">Tap a photo to zoom</div>` : '<p class="muted sm">No photo.</p>'}
      <table class="kv">${rows}</table></div></div>`;
}

// ================= printable daily papers (same questions as the app, in the same order) =================
function paperHtml(c) {
  const cat = CAT[c], hotel = esc(S.cfg.hotel_name);
  const times = (S.cfg.team_schedule || {})[c] || [];
  const box = '<span class="pbox"></span>';
  const line = '<span class="pline"></span>';
  const head = (title) => `<div class="phead"><div><div class="ph-hotel">${hotel}</div><h1>${esc(title)}</h1>${cat.shift ? `<div class="ph-sub">Shift ${esc(cat.shift)}</div>` : ''}</div>
    <div class="ph-meta"><div>Date ${line}</div><div>Name ${line}</div></div></div>`;
  const field = f => {
    if (['cashcheck', 'billcheck'].includes(f.t)) return '';
    const sec = f.sec ? `<div class="psec">${esc(f.sec)}</div>` : '';
    const cond = f.show_if ? '<i>If yes:</i> ' : '';
    const L = `<span class="pl">${cond}${esc(f.l)}</span>`;
    let v;
    if (f.t === 'num') v = box;
    else if (f.t === 'money') v = `₹ ${box}`;
    else if (f.t === 'yesno') v = '<span class="pc">☐ Yes</span><span class="pc">☐ No</span>';
    else if (f.t === 'select') v = f.opts.map(o => `<span class="pc">☐ ${esc(o)}</span>`).join('');
    else if (f.t === 'time') v = `${box} : ${box}`;
    else if (f.t === 'textline') return `${sec}<div class="prow wide">${L}${line}</div>`;
    else if (f.t === 'text') return `${sec}<div class="prow wide">${L}${line}${line}</div>`;
    else if (f.t === 'roomcheck') return `${sec}<div class="prow wide">${L}<div class="pgrid">${S.cfg.rooms.map(r => `<div class="pcell"><b>${esc(r)}</b> ☐ OK ☐ Issue</div>`).join('')}</div></div>`;
    else return '';
    return `${sec}<div class="prow">${L}<span class="pv">${v}</span></div>`;
  };
  const table = (cols, rows) => `<table class="ptbl"><tr>${cols.map(x => `<th>${esc(x)}</th>`).join('')}</tr>${rows.map(r => `<tr>${cols.map((_, i) => `<td>${r[i] != null ? esc(r[i]) : ''}</td>`).join('')}</tr>`).join('')}</table>`;
  let during = '';
  if (c === 'fd_am' || c === 'fd_pm') during = table(['Update due', 'Time sent', 'Rooms occupied', 'Check-ins', 'Check-outs', 'Cash in drawer ₹', 'Sign'], times.map(t => [fmtHM(t)]));
  if (c === 'supervisor') during = table(['Round due', 'Time done', 'Rooms checked', 'Rooms NOT OK', 'Tank level', 'Sign'], times.map(t => [fmtHM(t)]));
  if (c === 'housekeeping') during = `<table class="ptbl"><tr><th>Room</th>${times.map(t => `<th>${fmtHM(t)}</th>`).join('')}<th>Cleaned</th><th>Dusted</th></tr>${S.cfg.rooms.map(r => `<tr><td><b>${esc(r)}</b></td>${times.map(() => '<td></td>').join('')}<td>☐</td><td>☐</td></tr>`).join('')}</table><div class="ptip">Write C = Clean, O = Occupied, D = Dirty, M = Maintenance at each time. Send the room status with photos in the app at each time.</div>`;
  let body;
  if (c === 'kitchen') {
    body = `<div class="psec">Food bills — write EVERY bill (front desk enters each one in the app)</div>
      ${table(['Bill / KOT no', 'Time', 'Room / Walk-in', 'Items and quantity', 'Amount ₹', 'Paid by', 'In app ☐'], Array.from({ length: 16 }, () => []))}
      <div class="psec">Day close (by ${fmtHM(times[0] || '22:30')})</div>
      ${TEAM_FORMS.food_close.fields.map(field).join('')}`;
  } else {
    const sheet = TEAM_FORMS['sheet_' + c];
    body = `${during ? `<div class="psec">During the day — send each update in the app at these times</div>${during}` : ''}
      <div class="psec big">End of shift${(S.cfg.team_sheet_due || {})[c] ? ' — send in the app by ' + fmtHM(S.cfg.team_sheet_due[c]) : ''}</div>
      ${sheet.fields.map(field).join('')}`;
  }
  return `<section class="paper">${head(c === 'kitchen' ? 'Kitchen food bills — daily paper' : cat.sheetL)}${body}
    <div class="pfoot">Fill this paper during your shift. Before you leave: open the staff link → ${esc(cat.l)} → ${c === 'kitchen' ? 'Close food bills for the day' : 'Send my daily paper'}, copy the numbers and add a clear photo of this page. Owner sign: ${line}</div></section>`;
}
function renderPrint(which) {
  const list = which === 'all' ? CAT_ORDER : CAT_ORDER.includes(which) ? [which] : CAT_ORDER;
  document.title = `Daily papers · ${S.cfg.hotel_name}`;
  
  app.innerHTML = `<div class="noprint pbar"><button class="btn primary" onclick="window.print()">🖨 Print</button>
    ${CAT_ORDER.map(c => `<a class="btn sm" href="/team/print?s=${c}">${esc(CAT[c].l)}</a>`).join('')}<a class="btn sm" href="/team/print?s=all">All papers</a></div>
    ${list.map(paperHtml).join('')}`;
}

// ================= routing + events =================
function renderNoKey() {
  app.innerHTML = `${teamHeader()}<main class="wrap narrow"><h1 class="h1">Staff updates</h1>
    ${S.teamErr ? `<p class="err">${esc(S.teamErr)}</p>` : ''}
    <p class="muted">Open the staff link the owner sent you on WhatsApp. It opens this page and remembers it on this phone.</p></main>`;
}
function render() {
  if (!S.cfg || MODE === 'print') return;
  if (S.view === 'tfix' && S.tfix) renderIssueFix();
  else if (MODE === 'owner') renderTeamPage();
  else if (!S.keyOk) renderNoKey();
  else (S.view === 'tform' && S.form ? renderTeamForm : S.view === 'tcat' && S.tcat ? renderTeamCat : renderTeamHome)();
  renderModal();
}
function renderModal() {
  let el = root.querySelector('.tm-modal');
  const tu = S.openTu && findTu(S.openTu);
  if (!tu) { if (el) el.remove(); document.body.classList.remove('tm-noscroll'); return; }
  if (!el) { el = document.createElement('div'); el.className = 'tm-modal'; root.appendChild(el); }
  document.body.classList.add('tm-noscroll');
  el.innerHTML = teamSheetHtml(tu) + (S.zoom ? `<div class="zoom" data-act="unzoom"><img src="${esc(S.zoom)}" alt=""></div>` : '');
}
function logoutLocal() {
  if (MODE === 'staff') { ls.del('teamKey'); S.keyOk = false; S.teamErr = 'This staff link is old. Ask the owner for the new link.'; S.view = 'home'; S.form = null; }
  render();
}
let syncing = false;
async function sync() {
  if (syncing || MODE !== 'staff' || !S.keyOk) return;
  syncing = true;
  try {
    const q = await Store.queued();
    let sent = 0;
    for (const s of q) {
      try { await API.teamAdd(s); await Store.dequeue(s.client_id); sent++; }
      catch (e) { if (e instanceof NetErr || e.status === 403) break; }
    }
    S.queue = await Store.queued();
    if (sent) { toast(`${sent} saved form${sent > 1 ? 's' : ''} uploaded`); await loadTeam(); if (S.view !== 'tform') render(); }
  } catch (e) {} finally { syncing = false; }
}
const onOnline = () => { sync(); if (S.view !== 'tform') render(); };
const onOffline = () => { if (S.view !== 'tform') render(); };
const onVisible = () => { if (document.visibilityState !== 'visible' || !S.cfg) return; if (MODE === 'staff' && S.keyOk && ['home', 'tcat'].includes(S.view)) loadTeam().then(render); };
window.addEventListener('online', onOnline);
window.addEventListener('offline', onOffline);
document.addEventListener('visibilitychange', onVisible);

const ACT = {
  tpickname: t => setTeamName(t.dataset.v),
  tname: () => { S.teamName = ''; ls.del('teamName'); S.view = 'home'; S.form = null; render(); },
  tcat: t => { S.tcat = t.dataset.c; S.view = 'tcat'; render(); window.scrollTo(0, 0); },
  thome: () => { S.view = 'home'; S.tcat = null; render(); window.scrollTo(0, 0); },
  tform: t => openTeamForm(t.dataset.k),
  tback: () => { const f = S.form; S.form = null; S.view = f && f.kind !== 'issue' && S.tcat ? 'tcat' : 'home'; render(); },
  tsetcat: t => { if (S.form) { S.form.cat = t.dataset.c; render(); } },
  room1: t => { const k = t.dataset.k; S.form.data[k] = S.form.data[k] === t.dataset.room ? '' : t.dataset.room; S.form.errors = S.form.errors.filter(e => e !== k); saveDraft(); render(); },
  rc: t => { const k = t.dataset.k, rv = S.form.data[k] = S.form.data[k] || {}, r = t.dataset.room; rv[r] = !rv[r] ? 'ok' : rv[r] === 'ok' ? 'issue' : ''; if (!rv[r]) delete rv[r]; S.form.errors = S.form.errors.filter(e => e !== k); saveDraft(); render(); },
  rcall: t => { const k = t.dataset.k, rv = S.form.data[k] = S.form.data[k] || {}; for (const r of S.cfg.rooms) if (!rv[r]) rv[r] = 'ok'; S.form.errors = S.form.errors.filter(e => e !== k); saveDraft(); render(); },
  itadd: () => { (S.form.data.items = S.form.data.items || []).push({ n: '', q: 1, r: '' }); saveDraft(); render(); const l = document.querySelectorAll('.it-n'); l.length && l[l.length - 1].focus(); },
  itrm: t => { S.form.data.items.splice(Number(t.dataset.i), 1); if (!S.form.data.items.length) S.form.data.items.push({ n: '', q: 1, r: '' }); saveDraft(); render(); },
  itq: t => { const it = S.form.data.items[Number(t.dataset.i)]; it.q = Math.max(0, (num(it.q) || 0) + Number(t.dataset.d)); saveDraft(); render(); },
  texit: () => { logoutLocal(); S.teamErr = ''; render(); },
  tfix: t => { S.tfix = { id: t.dataset.id, note: '', photos: [], busy: false, err: '', back: S.view }; S.openTu = null; S.view = 'tfix'; render(); window.scrollTo(0, 0); },
  tfixback: () => { S.view = S.tfix.back || 'home'; S.tfix = null; render(); },
  fxrm: t => { S.tfix.photos.splice(Number(t.dataset.i), 1); render(); },
  tfixsend: async () => {
    const fx = S.tfix; if (fx.busy) return;
    fx.busy = true; render();
    try {
      await API.teamFix({ id: fx.id, by_name: S.teamName, note: fx.note, photos: fx.photos });
      toast('Marked fixed. Thank you!');
      S.view = fx.back || 'home'; S.tfix = null;
      if (S.me.role === 'admin') return loadTeamPage();
      await loadTeam(); render();
    } catch (e) { fx.busy = false; fx.err = e instanceof NetErr ? 'No internet. Try again when you are online.' : e.message; render(); }
  },
  treopen: async t => { try { await API.teamFix({ id: t.dataset.id, reopen: 1 }); toast('Problem reopened'); loadTeamPage(); } catch (e) { toast(e.message, true); } },
  team: () => { S.view = 'team'; S.open = null; S.openTu = null; renderModal(); loadTeamPage(); window.scrollTo(0, 0); },
  tday: t => { const n = addDays(S.date, Number(t.dataset.d)); if (n > today()) return; S.date = n; S.team = null; loadTeamPage(); },
  topen: t => { if (String(t.dataset.id).startsWith('q')) return; S.openTu = t.dataset.id; S.zoom = null; renderModal(); },
  tcopy: async () => { try { await navigator.clipboard.writeText(teamUrl()); toast('Link copied'); } catch (e) { const i = document.querySelector('.linkbox input'); if (i) { i.select(); document.execCommand && document.execCommand('copy'); toast('Link copied'); } } },
  tnewlink: async () => {
    if (!S.tnewArm) { S.tnewArm = true; render(); setTimeout(() => { S.tnewArm = false; if (S.view === 'team') render(); }, 5000); return; }
    S.tnewArm = false;
    try { S.teamKey = (await API.teamLinkNew()).key; toast('New link made. Send it to staff again.'); render(); } catch (e) { toast(e.message, true); }
  },
  set: t => { const k = t.dataset.k; S.form.data[k] = t.dataset.v; S.form.errors = S.form.errors.filter(e => e !== k); saveDraft(); render(); },
  room: t => {
    const r = t.dataset.room, rv = S.form.data.rooms = S.form.data.rooms || {};
    const i = ROOM_STATES.findIndex(x => x.k === rv[r]);
    rv[r] = ROOM_STATES[(i + 1) % ROOM_STATES.length].k;
    S.form.errors = S.form.errors.filter(e => e !== 'rooms'); saveDraft(); render();
  },
  roomsclear: () => { S.form.data.rooms = {}; saveDraft(); render(); },
  rmphoto: t => { S.form.photos.splice(Number(t.dataset.i), 1); saveDraft(); render(); },
  close: () => { S.open = null; S.openTu = null; S.zoom = null; renderModal(); },
  zoom: t => { S.zoom = t.dataset.src; renderModal(); renderZoom(); },
  unzoom: () => { S.zoom = null; renderModal(); renderZoom(); },
  sync: () => sync(),
};
function renderZoom() {
  let z = root.querySelector('#zoomOnly');
  if (!S.zoom || root.querySelector('.tm-modal')) { if (z) z.remove(); return; }
  if (!z) { z = document.createElement('div'); z.id = 'zoomOnly'; root.appendChild(z); z.addEventListener('click', onClick); }
  z.innerHTML = `<div class="zoom" data-act="unzoom"><img src="${esc(S.zoom)}" alt=""></div>`;
}
function setTeamName(n) {
  n = String(n || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (n.length < 2) { const e = document.getElementById('tnameErr'); if (e) e.textContent = 'Write your name.'; return; }
  S.teamName = n; ls.set('teamName', n);
  ls.set('teamNames', [n, ...(ls.get('teamNames') || []).filter(x => nameKey(x) !== nameKey(n))].slice(0, 8));
  S.view = 'home'; render();
}
function onClick(e) {
  const t = e.target.closest('[data-act]');
  if (!t) return;
  const fn = ACT[t.dataset.act];
  if (fn) { e.preventDefault(); fn(t, e); }
}
root.addEventListener('click', onClick);
root.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'tnameForm') setTeamName(document.getElementById('tname').value);
  else if (e.target.id === 'eodForm') (S.form && S.form.team ? submitTeamForm() : submitForm());
});
root.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.fk && S.tfix) { S.tfix[t.dataset.fk] = t.value; return; }
  if (!S.form) return;
  if (t.dataset.item != null) {
    const i = Number(t.dataset.item), it = S.form.data.items[i], col = t.dataset.col;
    it[col] = t.value;
    if (col === 'n') { const m = (S.menu || []).find(x => nameKey(x.n) === nameKey(t.value)); if (m) { it.r = m.r; const ri = document.querySelector(`.it-r[data-item="${i}"]`); if (ri) ri.value = m.r; } }
    const tt = document.getElementById('itt' + i); if (tt) tt.textContent = inr((num(it.q) || 0) * (num(it.r) || 0));
    const tot = document.getElementById('itTotal'); if (tot) tot.textContent = 'Total ' + inr(itemsTotal(S.form.data.items));
    S.form.errors = S.form.errors.filter(x => x !== 'items'); saveDraft(); return;
  }
  if (t.dataset.k) {
    S.form.data[t.dataset.k] = t.value; saveDraft();
    const bc = document.getElementById('billcheck'); if (bc && /^paper_/.test(t.dataset.k)) bc.innerHTML = billCheckHtml();
    const cc = document.getElementById('cashcheck'); if (cc && /^cash/.test(t.dataset.k) || (cc && ['expenses'].includes(t.dataset.k))) cc.innerHTML = cashCheckHtml();
    if (t.value !== '') { S.form.errors = S.form.errors.filter(x => x !== t.dataset.k); const f = t.closest('.field'); f && f.classList.remove('has-err'); }
  }
  else if (t.dataset.stock) {
    const st = S.form.data.stock = S.form.data.stock || {};
    const row = st[t.dataset.stock] = st[t.dataset.stock] || {};
    row[t.dataset.col] = t.value;
    const chk = t.closest('.st-row').querySelector('.st-check'); chk.innerHTML = stockHint(row);
    saveDraft();
  }
});
root.addEventListener('change', async e => {
  const t = e.target;
  if (t.hasAttribute('data-fixphoto') && S.tfix) {
    for (const f of [...t.files].slice(0, 3 - S.tfix.photos.length)) { try { S.tfix.photos.push(await compress(f)); } catch (err) { toast('Could not read that photo', true); } }
    render();
  } else if (t.hasAttribute('data-photo') && S.form) {
    const files = [...t.files].slice(0, (S.form.def ? S.form.def.photo.max : 4) - S.form.photos.length);
    for (const f of files) { try { S.form.photos.push(await compress(f)); } catch (err) { toast('Could not read that photo', true); } }
    S.form.errors = S.form.errors.filter(x => x !== '_photos'); saveDraft(); render();
  } else if (S.form && t.dataset.k && t.type === 'time') {
    S.form.data[t.dataset.k] = t.value; S.form.errors = S.form.errors.filter(x => x !== t.dataset.k); saveDraft();
  }
});


// ================= start =================
async function boot() {
  try { S.cfg = (await API.config()).config; }
  catch (e) { app.innerHTML = `<div class="boot">Could not load. ${esc(e.message)}<br><br><button class="btn" onclick="location.reload()">Try again</button></div>`; return; }
  if (MODE === 'print') return renderPrint(opts.print || 'all');
  if (MODE === 'owner') { S.view = 'team'; loadTeamPage(); return; }
  const urlKey = new URLSearchParams(location.search).get('t');
  if (urlKey) { ls.set('teamKey', urlKey); history.replaceState(null, '', location.pathname); }
  const k = ls.get('teamKey');
  if (k) {
    try { await API.teamCheck(k); S.keyOk = true; }
    catch (e) { if (e instanceof NetErr) S.keyOk = true; else { ls.del('teamKey'); S.teamErr = e.message; } }
  }
  S.queue = await Store.queued().catch(() => []);
  render();
  if (S.keyOk) { await loadTeam(); render(); sync(); }
}
boot();
return () => {
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
  document.removeEventListener('visibilitychange', onVisible);
  document.body.classList.remove('tm-noscroll');
  root.innerHTML = '';
};
}
