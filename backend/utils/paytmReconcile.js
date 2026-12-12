// Paytm cross-check: match the payments Paytm received with the UPI/Card
// payments staff recorded in the CRM, and list what doesn't line up.
//
// Matching order (each Paytm payment and each CRM entry is used once):
//  1. Owner's manual link
//  2. Exact: the Paytm order id carries the booking's reference
//  3. Strong: same amount, within 45 minutes
//  4. Likely: same amount, same day (India time)
// Then unmatched pairs within 30 minutes but different amounts are shown as
// "amount differs". What is left is flagged.
//
// Paytm usually doesn't give the payer's name, and a UPI payer is often not
// the guest, so a name never decides a match or raises a flag on its own.
const Booking = require('../models/Booking');
const Transaction = require('../models/Transaction');
const PaytmPayment = require('../models/PaytmPayment');
const { PaytmCheck, PaytmState } = require('../models/PaytmCheck');
const { decrypt } = require('./crypto');

const MIN = 60000;
const STRONG_WINDOW = 45 * MIN;
const DIFF_WINDOW = 30 * MIN;
const istDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const dayStart = (ymd) => new Date(`${ymd}T00:00:00+05:30`);
const dayEnd = (ymd) => new Date(`${ymd}T23:59:59.999+05:30`);

// Payment modes that should show up in Paytm (front desk QR / card machine).
// PAYTM_MODES in .env can change this, e.g. "UPI,Card,Online".
const paytmModes = () => (process.env.PAYTM_MODES || 'UPI,Card').split(',').map(s => s.trim()).filter(Boolean);

const guestName = b => `${b.guestDetails?.title ? b.guestDetails.title + ' ' : ''}${b.guestDetails?.firstName || ''} ${b.guestDetails?.lastName || ''}`.trim();
const shortRef = id => String(id).slice(-8);
const inr = n => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// CRM entries that should have a Paytm payment behind them
const loadCrmEntries = async (from, to, modes) => {
    const out = [];
    const bookings = await Booking.find({
        'financials.paymentHistory': { $elemMatch: { timestamp: { $gte: from, $lte: to }, mode: { $in: modes } } }
    }).select('guestDetails financials.paymentHistory status source groupName');
    for (const b of bookings) {
        for (const p of b.financials?.paymentHistory || []) {
            if (!modes.includes(p.mode) || !p.timestamp || p.timestamp < from || p.timestamp > to) continue;
            out.push({
                ref: `bp:${p._id}`,
                kind: 'Booking payment',
                amount: Math.round((Number(p.amount) || 0) * 100) / 100,
                at: p.timestamp,
                mode: p.mode,
                staff: p.staff || '',
                note: p.note || '',
                bookingId: String(b._id),
                bookingRef: shortRef(b._id),
                guest: b.groupName ? `${guestName(b)} (${b.groupName})` : guestName(b),
                phone: b.guestDetails?.phone || ''
            });
        }
    }
    // Ledger income typed straight into Finance (banquet, misc). Entries that mirror a
    // booking payment (paymentId set) are already counted above.
    const txs = await Transaction.find({
        type: 'Income', isVoided: false, paymentMode: { $in: modes }, paymentId: null,
        date: { $gte: from, $lte: to }
    });
    for (const t of txs) {
        const amount = Number(decrypt(t.amount)) || 0;
        if (amount <= 0) continue;
        out.push({
            ref: `tx:${t._id}`,
            kind: `Finance entry (${t.category})`,
            amount: Math.round(amount * 100) / 100,
            at: t.date,
            mode: t.paymentMode,
            staff: t.recordedBy || '',
            note: String(decrypt(t.description) || '').slice(0, 200),
            bookingId: t.booking ? String(t.booking) : '',
            bookingRef: t.booking ? shortRef(t.booking) : '',
            guest: '',
            phone: ''
        });
    }
    return out;
};

const nameHint = (paytm, crm) => {
    if (!paytm.payerName || !crm.guest) return '';
    const words = s => new Set(String(s).toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !['mr', 'mrs', 'ms', 'dr'].includes(w)));
    const a = words(paytm.payerName); const b = words(crm.guest);
    for (const w of a) if (b.has(w)) return '';
    return `Payer "${paytm.payerName}" is not the guest's name. This is common with UPI (family, friend or company paying), so it is only a hint.`;
};

const reconcile = async ({ fromDay, toDay }) => {
    const from = dayStart(fromDay);
    const to = dayEnd(toDay);
    const modes = paytmModes();
    // Look a little outside the range so a payment just after midnight still finds its entry
    const pad = 2 * 60 * MIN;
    const [crmAll, paytmAll, checks, state] = await Promise.all([
        loadCrmEntries(new Date(from - pad), new Date(+to + pad), modes),
        PaytmPayment.find({ paidAt: { $gte: new Date(from - pad), $lte: new Date(+to + pad) } }).lean(),
        PaytmCheck.find({}).lean(),
        PaytmState.findOne({ key: 'sync' }).lean()
    ]);
    const checked = new Map(checks.map(c => [c.key, c]));

    const payments = paytmAll.filter(p => p.kind === 'Payment');
    const crmByRef = new Map(crmAll.map(c => [c.ref, c]));
    const usedCrm = new Set();
    const matchOf = new Map(); // paytm txnId -> { crm, how }

    const take = (p, c, how) => { matchOf.set(p.txnId, { crm: c, how }); usedCrm.add(c.ref); };

    // 1. manual links
    for (const p of payments) {
        const ref = p.manualLink?.ref;
        if (ref && crmByRef.has(ref) && !usedCrm.has(ref)) take(p, crmByRef.get(ref), 'Linked by hand');
    }
    // 2. exact: order id carries the booking ref
    for (const p of payments) {
        if (matchOf.has(p.txnId) || !p.orderId) continue;
        const oid = String(p.orderId).toLowerCase();
        const c = crmAll.find(c => !usedCrm.has(c.ref) && c.bookingId && (oid.includes(c.bookingId.toLowerCase()) || oid.includes(c.bookingRef.toLowerCase()))
            && Math.abs(c.amount - p.amount) < 0.5);
        if (c) take(p, c, 'Exact (booking reference)');
    }
    // 3 + 4. same amount: closest in time first
    const pairs = [];
    for (const p of payments) {
        if (matchOf.has(p.txnId)) continue;
        for (const c of crmAll) {
            if (usedCrm.has(c.ref) || Math.abs(c.amount - p.amount) >= 0.5) continue;
            const gap = Math.abs(new Date(c.at) - new Date(p.paidAt));
            const sameDay = istDay(c.at) === istDay(p.paidAt);
            if (gap <= STRONG_WINDOW || sameDay) pairs.push({ p, c, gap, strong: gap <= STRONG_WINDOW });
        }
    }
    pairs.sort((a, b) => (b.strong - a.strong) || (a.gap - b.gap));
    for (const { p, c, strong } of pairs) {
        if (matchOf.has(p.txnId) || usedCrm.has(c.ref)) continue;
        take(p, c, strong ? 'Same amount, close in time' : 'Same amount, same day (likely)');
    }
    // amount differs: unmatched pairs close in time
    const diffPairs = [];
    for (const p of payments) {
        if (matchOf.has(p.txnId)) continue;
        for (const c of crmAll) {
            if (usedCrm.has(c.ref)) continue;
            const gap = Math.abs(new Date(c.at) - new Date(p.paidAt));
            if (gap <= DIFF_WINDOW) diffPairs.push({ p, c, gap });
        }
    }
    diffPairs.sort((a, b) => a.gap - b.gap);
    const diffOf = new Map();
    for (const { p, c } of diffPairs) {
        if (diffOf.has(p.txnId) || usedCrm.has(c.ref)) continue;
        diffOf.set(p.txnId, c); usedCrm.add(c.ref);
    }

    const inRange = d => d >= from && d <= to;
    // Paytm data is only complete up to the last pull/upload; newer CRM entries are "waiting", not red.
    // A 10 minute grace covers a payment recorded just before the guest's UPI went through.
    const latest = await PaytmPayment.findOne().sort({ paidAt: -1 }).select('paidAt').lean();
    const dataUpTo = Math.max(state?.coveredTo ? +new Date(state.coveredTo) : 0, latest ? +new Date(latest.paidAt) : 0) - 10 * MIN;

    const flags = [];
    const addFlag = (f) => {
        const c = checked.get(f.key);
        flags.push({ ...f, checked: c ? { note: c.note, by: c.by, at: c.at } : null });
    };

    const paytmRows = [];
    for (const p of paytmAll) {
        if (!inRange(new Date(p.paidAt))) continue;
        const m = matchOf.get(p.txnId);
        const d = diffOf.get(p.txnId);
        const row = {
            txnId: p.txnId, orderId: p.orderId, amount: p.amount, paidAt: p.paidAt, kind: p.kind,
            payMode: p.payMode, rrn: p.rrn, payerName: p.payerName, payerVpa: p.payerVpa, source: p.source,
            manual: !!p.manualLink?.ref,
            match: m ? { how: m.how, ...m.crm } : null,
            differs: d ? { ...d } : null,
            hint: m ? nameHint(p, m.crm) : ''
        };
        paytmRows.push(row);
        if (p.kind !== 'Payment') {
            addFlag({
                key: `pk:${p.txnId}`, type: p.kind === 'Refund' ? 'refund' : 'chargeback', severity: 'high', at: p.paidAt, amount: p.amount,
                title: p.kind === 'Refund' ? 'Refund sent from Paytm' : 'Chargeback on Paytm',
                detail: `${inr(p.amount)} ${p.kind.toLowerCase()} (Paytm ${p.txnId}). Check this was approved and the booking bill was adjusted.`,
                paytm: row
            });
        } else if (d) {
            addFlag({
                key: `pd:${p.txnId}:${d.ref}`, type: 'amount_differs', severity: 'high', at: p.paidAt, amount: p.amount,
                title: 'Amount differs',
                detail: `Paytm received ${inr(p.amount)} but ${inr(d.amount)} was recorded${d.guest ? ` for ${d.guest}` : ''} at about the same time. Difference ${inr(Math.round(Math.abs(d.amount - p.amount) * 100) / 100)}.`,
                paytm: row, crm: d
            });
        } else if (!m) {
            addFlag({
                key: `pu:${p.txnId}`, type: 'paytm_not_in_crm', severity: 'medium', at: p.paidAt, amount: p.amount,
                title: 'Paytm received money, nothing recorded in the CRM',
                detail: `${inr(p.amount)} came in on Paytm but no UPI/Card payment of that amount was recorded on any booking or in Finance that day.`,
                paytm: row
            });
        } else if (m.how.includes('likely')) {
            addFlag({
                key: `pl:${p.txnId}:${m.crm.ref}`, type: 'likely_match', severity: 'low', at: p.paidAt, amount: p.amount,
                title: 'Matched on amount only, please confirm',
                detail: `${inr(p.amount)} on Paytm matched to ${m.crm.guest || m.crm.kind} recorded ${Math.round(Math.abs(new Date(m.crm.at) - new Date(p.paidAt)) / MIN)} minutes apart.`,
                paytm: row, crm: m.crm
            });
        }
    }

    const crmRows = [];
    for (const c of crmAll) {
        if (!inRange(new Date(c.at))) continue;
        const matched = [...matchOf.values()].find(x => x.crm.ref === c.ref);
        const differs = [...diffOf.values()].some(x => x.ref === c.ref);
        const waiting = !matched && !differs && +new Date(c.at) > dataUpTo;
        crmRows.push({ ...c, status: matched ? 'matched' : differs ? 'amount_differs' : waiting ? 'waiting' : 'missing' });
        if (!matched && !differs && !waiting) {
            addFlag({
                key: `cm:${c.ref}`, type: 'crm_not_in_paytm', severity: 'high', at: c.at, amount: c.amount,
                title: `Recorded as ${c.mode} but Paytm has no payment`,
                detail: `${inr(c.amount)} ${c.mode} recorded by ${c.staff || 'staff'}${c.guest ? ` for ${c.guest} (#${c.bookingRef})` : ''}, but Paytm shows no payment of that amount. Check the screenshot or ask the guest for the UPI reference.`,
                crm: c
            });
        }
    }

    // Per day totals
    const days = {};
    const day = d => (days[d] = days[d] || { day: d, crm: 0, paytm: 0, refunds: 0 });
    for (const c of crmRows) day(istDay(c.at)).crm += c.amount;
    for (const p of paytmRows) {
        if (p.kind === 'Payment') day(istDay(p.paidAt)).paytm += p.amount;
        else day(istDay(p.paidAt)).refunds += p.amount;
    }
    const daily = Object.values(days).sort((a, b) => b.day.localeCompare(a.day))
        .map(d => ({ ...d, crm: Math.round(d.crm * 100) / 100, paytm: Math.round(d.paytm * 100) / 100, diff: Math.round((d.paytm - d.crm) * 100) / 100 }));

    const order = { high: 0, medium: 1, low: 2 };
    flags.sort((a, b) => (!!a.checked - !!b.checked) || (order[a.severity] - order[b.severity]) || (new Date(b.at) - new Date(a.at)));

    const sum = (arr, f) => Math.round(arr.reduce((s, x) => s + f(x), 0) * 100) / 100;
    return {
        range: { fromDay, toDay },
        modes,
        dataUpTo: dataUpTo > 0 ? new Date(dataUpTo + 10 * MIN) : null,
        totals: {
            crm: sum(crmRows, c => c.amount),
            paytm: sum(paytmRows.filter(p => p.kind === 'Payment'), p => p.amount),
            refunds: sum(paytmRows.filter(p => p.kind !== 'Payment'), p => p.amount),
            waiting: crmRows.filter(c => c.status === 'waiting').length,
            openFlags: flags.filter(f => !f.checked && f.severity !== 'low').length,
            toConfirm: flags.filter(f => !f.checked && f.severity === 'low').length
        },
        daily,
        flags,
        paytm: paytmRows.sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt)),
        crm: crmRows.sort((a, b) => new Date(b.at) - new Date(a.at))
    };
};

module.exports = { reconcile, loadCrmEntries, paytmModes, istDay };
