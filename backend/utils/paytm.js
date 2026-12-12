// Paytm: read the payments the hotel's Paytm account received and save them
// as PaytmPayment rows, so the Paytm cross-check can compare them with the
// UPI/Card payments recorded in the CRM.
//
// Three ways in:
//  1. Order List API pull (every 30 minutes, last 2 days) when PAYTM_MID and
//     PAYTM_MERCHANT_KEY are set in backend/.env. PAYTM_SYNC=off stops it.
//  2. Paytm webhook (POST /api/paytm/webhook), checked with the merchant key.
//  3. A Payments/Settlement report (CSV or Excel) uploaded from the admin.
//
// Docs: https://www.paytmpayments.com/docs/api/order-list-api
const crypto = require('crypto');
const axios = require('axios');
const PaytmPayment = require('../models/PaytmPayment');
const { PaytmState } = require('../models/PaytmCheck');

// The Merchant Key is stored encrypted with a key derived from the server's own
// secret (PAYTM_SECRET, else JWT_SECRET), never the code's built-in default.
const secretKey = () => {
    const base = process.env.PAYTM_SECRET || process.env.JWT_SECRET || '';
    if (base.length < 16) return null;
    return crypto.createHash('sha256').update(`paytm-merchant-key|${base}`).digest();
};
const encrypt = (text) => {
    const k = secretKey();
    if (!k) throw new Error('The server has no JWT_SECRET set, so the Paytm key cannot be stored safely.');
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', k, iv);
    const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
    return `g1:${iv.toString('hex')}:${c.getAuthTag().toString('hex')}:${enc.toString('hex')}`;
};
const decrypt = (text) => {
    try {
        const k = secretKey();
        const [v, iv, tag, enc] = String(text || '').split(':');
        if (!k || v !== 'g1') return '';
        const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'hex'));
        d.setAuthTag(Buffer.from(tag, 'hex'));
        return Buffer.concat([d.update(Buffer.from(enc, 'hex')), d.final()]).toString('utf8');
    } catch (e) { return ''; }
};

// Keys come from backend/.env (PAYTM_MID, PAYTM_MERCHANT_KEY) or, if not there,
// from the "Connect Paytm" box in the admin (saved encrypted in the database).
let saved = { mid: '', key: '' };
const MID = () => (process.env.PAYTM_MID || '').trim() || saved.mid;
const KEY = () => (process.env.PAYTM_MERCHANT_KEY || '').trim() || saved.key;
const isConfigured = () => !!(MID() && KEY());
const keysFromEnv = () => !!((process.env.PAYTM_MID || '').trim() && (process.env.PAYTM_MERCHANT_KEY || '').trim());
const loadSavedKeys = async () => {
    const c = await PaytmState.findOne({ key: 'creds' }).lean();
    saved = c && c.mid && c.keyEnc ? { mid: c.mid, key: decrypt(c.keyEnc) || '' } : { mid: '', key: '' };
    return saved;
};
const maskedMid = () => { const m = MID(); return m ? `${m.slice(0, 4)}…${m.slice(-4)}` : ''; };
const validKeyShape = (mid, key) => /^[A-Za-z0-9]{6,40}$/.test(mid) && Buffer.byteLength(key) === 16;

// Check the keys with Paytm (one small Order List call) before saving them
const saveKeys = async (mid, key, by) => {
    mid = String(mid || '').trim(); key = String(key || '').trim();
    if (!validKeyShape(mid, key)) throw new Error('That does not look right. The MID is letters and numbers (about 20), and the Merchant Key is exactly 16 characters.');
    const keyEnc = encrypt(key);
    const prev = saved;
    saved = { mid, key };
    try {
        const now = new Date();
        await fetchOrders(new Date(now - 86400000), now, { maxPages: 1 });
    } catch (e) {
        saved = prev;
        throw new Error(`Paytm did not accept these keys (${e.response ? `Paytm returned ${e.response.status}` : e.message}). Check that you copied the Production MID and Merchant Key.`);
    }
    await PaytmState.updateOne({ key: 'creds' }, { $set: { mid, keyEnc, by: by || '', at: new Date() } }, { upsert: true });
    return { mid: maskedMid() };
};
const removeKeys = async () => { await PaytmState.deleteOne({ key: 'creds' }); saved = { mid: '', key: '' }; };
const BASE = () => (process.env.PAYTM_ENV || '').toUpperCase() === 'STAGING'
    ? 'https://securestage.paytmpayments.com'
    : 'https://secure.paytmpayments.com';

// ---- Paytm checksum (same as Paytm's official "paytmchecksum" package) ----
const IV = '@@@@&&&&####$$$$';
const aesEncrypt = (text, key) => {
    const c = crypto.createCipheriv('AES-128-CBC', key, IV);
    return c.update(text, 'binary', 'base64') + c.final('base64');
};
const aesDecrypt = (text, key) => {
    const d = crypto.createDecipheriv('AES-128-CBC', key, IV);
    return d.update(text, 'base64', 'binary') + d.final('binary');
};
const hashWithSalt = (str, salt) => crypto.createHash('sha256').update(`${str}|${salt}`).digest('hex') + salt;
const generateSignature = (str, key) => aesEncrypt(hashWithSalt(str, crypto.randomBytes(3).toString('base64')), key);
const verifySignature = (str, key, checksum) => {
    try {
        const h = aesDecrypt(String(checksum), key);
        const expected = hashWithSalt(str, h.slice(-4));
        return h.length === expected.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(expected));
    } catch (e) { return false; }
};
// Form-style params (webhook): values sorted by key, joined with "|"
const paramsString = (params) => Object.keys(params).filter(k => k !== 'CHECKSUMHASH').sort()
    .map(k => (params[k] == null ? '' : String(params[k]))).join('|');

// ---- Dates: Paytm and reports use India time ----
const pad = n => String(n).padStart(2, '0');
const istIso = (d) => {
    const t = new Date(new Date(d).getTime() + 330 * 60000);
    return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}T${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}+05:30`;
};
// Accepts ISO strings, "2026-12-01 14:22:10", "01-12-2026 14:22", "01/12/2026 2:22:10 PM",
// "01 Dec 2026, 2:22 PM", or a Date from an Excel cell (its UTC fields = the time shown).
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const parseDate = (v) => {
    if (v == null || v === '') return null;
    if (v instanceof Date) {
        if (isNaN(v)) return null;
        return new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate(), v.getUTCHours(), v.getUTCMinutes(), v.getUTCSeconds()) - 330 * 60000);
    }
    let s = String(v).trim().replace(/^'+/, '');
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}T.*([+-]\d{2}:?\d{2}|Z)$/.test(s)) { const d = new Date(s); return isNaN(d) ? null : d; }
    let y, mo, d, h = 0, mi = 0, se = 0;
    let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T,]+(.*))?$/);
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; s = m[4] || ''; }
    else if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[ T,]+(.*))?$/))) { d = +m[1]; mo = +m[2]; y = +m[3]; s = m[4] || ''; }
    else if ((m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3})[A-Za-z]*[ -,]+(\d{2,4})(?:[ T,]+(.*))?$/))) { d = +m[1]; mo = MONTHS[m[2].toLowerCase()]; y = +m[3]; s = m[4] || ''; }
    else { const x = new Date(s); return isNaN(x) ? null : x; }
    if (y < 100) y += 2000;
    const t = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (t) {
        h = +t[1]; mi = +t[2]; se = +(t[3] || 0);
        if (t[4]) { const pm = t[4].toLowerCase() === 'pm'; if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
    }
    if (!mo || mo > 12 || d > 31) return null;
    const out = new Date(Date.UTC(y, mo - 1, d, h, mi, se) - 330 * 60000);
    return isNaN(out) ? null : out;
};

const toAmount = (v) => {
    if (typeof v === 'number') return v;
    const n = Number(String(v || '').replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : NaN;
};
const kindOf = (t) => {
    const s = String(t || '').toUpperCase();
    if (s.includes('CHARGEBACK')) return 'Chargeback';
    if (s.includes('REFUND')) return 'Refund';
    return 'Payment';
};

// Save rows; existing txnIds are left as they are (except filling blanks). Returns how many were new.
const saveRows = async (rows, source) => {
    let added = 0;
    for (const r of rows) {
        if (!r.txnId || !isFinite(r.amount) || !r.paidAt) continue;
        const set = {};
        for (const f of ['orderId', 'payMode', 'rrn', 'payerName', 'payerVpa']) if (r[f]) set[f] = String(r[f]).slice(0, 120);
        const res = await PaytmPayment.updateOne(
            { txnId: r.txnId },
            {
                $setOnInsert: { txnId: r.txnId, amount: Math.round(r.amount * 100) / 100, paidAt: r.paidAt, kind: r.kind || 'Payment', source },
                $set: set
            },
            { upsert: true }
        );
        if (res.upsertedCount) added++;
    }
    return added;
};

// ---- 1. Order List API ----
const fetchOrders = async (from, to, { maxPages = 100 } = {}) => {
    const all = [];
    const pageSize = 100;
    for (let page = 1; page <= maxPages; page++) {
        const body = {
            mid: MID(),
            fromDate: istIso(from),
            toDate: istIso(to),
            orderSearchType: 'TRANSACTION|REFUND|CHARGEBACK',
            orderSearchStatus: 'SUCCESS',
            pageNumber: String(page),
            pageSize: String(pageSize)
        };
        const bodyStr = JSON.stringify(body);
        const head = { tokenType: 'CHECKSUM', signature: generateSignature(bodyStr, KEY()), requestTimestamp: String(Math.floor(Date.now() / 1000)) };
        // The signature covers the exact body text, so send that text as is
        const payload = `{"head":${JSON.stringify(head)},"body":${bodyStr}}`;
        const { data } = await axios.post(`${BASE()}/merchant-passbook/search/list/order/v2`, payload, {
            headers: { 'Content-Type': 'application/json' }, timeout: 30000
        });
        const info = data?.body?.resultInfo || {};
        if (info.resultStatus && info.resultStatus !== 'SUCCESS' && info.resultStatus !== 'S') {
            throw new Error(`Paytm said: ${info.resultMsg || info.resultCode || 'request failed'}`);
        }
        const orders = Array.isArray(data?.body?.orders) ? data.body.orders : [];
        all.push(...orders);
        if (orders.length < pageSize) break;
    }
    return all;
};

const fromApiOrder = (o) => ({
    txnId: String(o.txnId || o.merchantOrderId || ''),
    orderId: o.merchantOrderId || '',
    amount: toAmount(o.amount),
    paidAt: parseDate(o.orderCompletedTime) || parseDate(o.orderCreatedTime),
    kind: kindOf(o.orderSearchType),
    payMode: o.payMode || '',
    rrn: o.rrn || ''
});

const syncFromApi = async ({ from, to } = {}) => {
    if (!isConfigured()) await loadSavedKeys();
    if (!isConfigured()) throw new Error('Paytm keys are not set on the server yet (PAYTM_MID and PAYTM_MERCHANT_KEY).');
    const end = to ? new Date(to) : new Date();
    const start = from ? new Date(from) : new Date(end.getTime() - 2 * 86400000);
    if (end - start > 30 * 86400000) throw new Error('Paytm allows at most 30 days per pull.');
    try {
        const orders = await fetchOrders(start, end);
        const added = await saveRows(orders.map(fromApiOrder), 'api');
        await PaytmState.updateOne({ key: 'sync' }, { $set: { lastSyncAt: new Date(), lastSyncOk: true, lastError: '', lastAdded: added }, $max: { coveredTo: end } }, { upsert: true });
        return { fetched: orders.length, added };
    } catch (e) {
        const msg = e.response ? `Paytm returned ${e.response.status}` : e.message;
        await PaytmState.updateOne({ key: 'sync' }, { lastSyncAt: new Date(), lastSyncOk: false, lastError: String(msg).slice(0, 300) }, { upsert: true });
        throw new Error(msg);
    }
};

const startPaytmSync = (app) => {
    const run = async () => {
        try { await loadSavedKeys(); } catch (e) { /* database not ready yet */ }
        if (!isConfigured()) return;
        try {
            const r = await syncFromApi();
            if (r.added) {
                console.log(`Paytm sync: ${r.added} new payment(s)`);
                const io = app && app.get('socketio');
                if (io) io.emit('paytm_updated', { added: r.added });
            }
        } catch (e) { console.error('Paytm sync failed:', e.message); }
    };
    setTimeout(run, 20 * 1000);
    setInterval(run, 30 * 60 * 1000);
};

// ---- 2. Webhook (form fields + CHECKSUMHASH) ----
const fromWebhook = (p) => {
    if (!isConfigured()) return { ok: false, reason: 'not configured' };
    if (!p || !p.CHECKSUMHASH || !verifySignature(paramsString(p), KEY(), p.CHECKSUMHASH)) return { ok: false, reason: 'bad checksum' };
    if (p.MID && p.MID !== MID()) return { ok: false, reason: 'wrong MID' };
    if (String(p.STATUS || '').toUpperCase() !== 'TXN_SUCCESS') return { ok: true, row: null };
    return {
        ok: true,
        row: {
            txnId: String(p.TXNID || p.ORDERID || ''),
            orderId: p.ORDERID || '',
            amount: toAmount(p.TXNAMOUNT),
            paidAt: parseDate(p.TXNDATE) || new Date(),
            kind: 'Payment',
            payMode: p.PAYMENTMODE || '',
            rrn: p.BANKTXNID || '',
            payerVpa: p.VPA || p.CUSTVPA || ''
        }
    };
};

// ---- 3. Uploaded report (CSV or Excel) ----
const parseCsv = (text) => {
    const rows = []; let row = []; let cell = ''; let q = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (q) {
            if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
            else cell += ch;
        } else if (ch === '"') q = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            row.push(cell); rows.push(row); row = []; cell = '';
        } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim()));
};

const readSheet = async (buffer, filename) => {
    if (/\.xlsx$/i.test(filename || '')) {
        const ExcelJS = require('exceljs');
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buffer);
        const ws = wb.worksheets[0];
        const rows = [];
        ws.eachRow({ includeEmpty: false }, (r) => {
            const vals = [];
            for (let c = 1; c <= r.cellCount; c++) {
                let v = r.getCell(c).value;
                if (v && typeof v === 'object' && !(v instanceof Date)) v = v.text ?? v.result ?? (v.richText ? v.richText.map(x => x.text).join('') : '');
                vals.push(v == null ? '' : v);
            }
            rows.push(vals);
        });
        return rows;
    }
    return parseCsv(buffer.toString('utf8').replace(/^﻿/, ''));
};

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// For each field, header names to look for (first hit wins), and words that rule a header out
const COLUMNS = {
    txnId: { want: ['transaction id', 'txn id', 'paytm transaction id', 'transaction reference', 'txnid'], not: ['order', 'bank', 'refund'] },
    orderId: { want: ['order id', 'merchant order id', 'orderid'], not: ['refund'] },
    amount: { want: ['transaction amount', 'txn amount', 'amount', 'gross amount'], not: ['settle', 'commission', 'gst', 'refund', 'fee', 'tax', 'net'] },
    date: { want: ['transaction date', 'txn date', 'date time', 'date', 'created', 'time'], not: ['settle', 'update', 'payout'] },
    status: { want: ['status', 'transaction status'], not: ['settle'] },
    kind: { want: ['transaction type', 'txn type', 'type'], not: [] },
    payMode: { want: ['payment mode', 'pay mode', 'payment method', 'mode'], not: [] },
    rrn: { want: ['rrn', 'bank transaction id', 'bank reference', 'bank txn id', 'utr', 'reference number'], not: ['settle'] },
    payerName: { want: ['customer name', 'payer name', 'sender name', 'name'], not: ['bank', 'merchant'] },
    payerVpa: { want: ['customer vpa', 'payer vpa', 'vpa', 'upi id', 'customer upi'], not: [] }
};

const findHeader = (rows) => {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
        const h = rows[i].map(norm);
        if (h.some(x => x.includes('amount')) && h.some(x => x.includes('date') || x.includes('time'))) return i;
    }
    return -1;
};
const mapColumns = (header) => {
    const h = header.map(norm);
    const map = {};
    const used = new Set();
    for (const [field, { want, not }] of Object.entries(COLUMNS)) {
        let idx = -1;
        for (const w of want) {
            idx = h.findIndex((x, i) => !used.has(i) && (x === w) && !not.some(n => x.includes(n)));
            if (idx < 0) idx = h.findIndex((x, i) => !used.has(i) && x.includes(w) && !not.some(n => x.includes(n)));
            if (idx >= 0) break;
        }
        if (idx >= 0) { map[field] = idx; used.add(idx); }
    }
    return map;
};

const rowsFromReport = async (buffer, filename) => {
    const rows = await readSheet(buffer, filename);
    const hi = findHeader(rows);
    if (hi < 0) throw new Error('Could not find the column headings (need at least an Amount and a Date column). Please upload the Paytm Payments report as CSV or Excel.');
    const col = mapColumns(rows[hi]);
    if (col.amount == null || col.date == null) throw new Error('The report needs an Amount column and a Transaction Date column.');
    const get = (r, f) => (col[f] == null ? '' : (typeof r[col[f]] === 'string' ? r[col[f]].trim().replace(/^'+/, '') : r[col[f]]));
    const out = []; let skipped = 0;
    for (const r of rows.slice(hi + 1)) {
        const status = String(get(r, 'status') || '').toUpperCase();
        if (status && !/SUCCESS|SETTLED|COMPLETE|PAID/.test(status)) { skipped++; continue; }
        const amount = toAmount(get(r, 'amount'));
        const paidAt = parseDate(get(r, 'date'));
        if (!isFinite(amount) || !paidAt) { skipped++; continue; }
        const rrn = String(get(r, 'rrn') || '');
        const orderId = String(get(r, 'orderId') || '');
        let txnId = String(get(r, 'txnId') || '');
        if (!txnId) txnId = rrn ? `rrn:${rrn}` : orderId ? `order:${orderId}` : `row:${crypto.createHash('sha1').update(`${paidAt.toISOString()}|${amount}|${r.join('|')}`).digest('hex').slice(0, 20)}`;
        out.push({
            txnId, orderId, amount: Math.abs(amount), paidAt, rrn,
            kind: amount < 0 ? 'Refund' : kindOf(get(r, 'kind')),
            payMode: String(get(r, 'payMode') || ''),
            payerName: String(get(r, 'payerName') || ''),
            payerVpa: String(get(r, 'payerVpa') || '')
        });
    }
    return { rows: out, skipped, columns: Object.keys(col) };
};

module.exports = {
    isConfigured, keysFromEnv, loadSavedKeys, saveKeys, removeKeys, maskedMid, syncFromApi, startPaytmSync, fromWebhook, rowsFromReport, saveRows,
    parseDate, parseCsv, mapColumns, generateSignature, verifySignature, paramsString, istIso
};
