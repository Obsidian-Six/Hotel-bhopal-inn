// Negative review → which room and stay → who cleaned / inspected / was on duty (from the Daily Ops papers)
// → who is responsible by the owner's rules → proposed penalty.
//   Service          → front desk + supervisor
//   Water, Food      → supervisor
//   Maintenance      → supervisor
//   Cleaning/bedsheet→ housekeeping
const Booking = require('../models/Booking');
const GuestReview = require('../models/GuestReview');

const CATS = ['Cleaning / bedsheet', 'Service', 'Water', 'Food', 'Maintenance', 'Other'];
const WORDS = {
    'Cleaning / bedsheet': ['dirty', 'unclean', 'not clean', 'clean', 'stain', 'bedsheet', 'bed sheet', 'sheet', 'linen', 'pillow', 'blanket', 'mattress', 'towel',
        'hair', 'dust', 'smell', 'stink', 'odour', 'odor', 'cockroach', 'bed bug', 'bedbug', 'insect', 'mosquito', 'washroom', 'bathroom', 'toilet', 'filthy',
        'hygien', 'housekeeping', 'gandi', 'ganda', 'safai'],
    Service: ['rude', 'staff', 'service', 'reception', 'receptionist', 'front desk', 'check-in', 'check in', 'checkin', 'behav', 'misbehav', 'manager',
        'wait', 'response', 'not respond', 'overcharg', 'refund', 'cheat', 'fraud', 'attitude', 'unprofessional', 'ignored', 'help'],
    Water: ['water', 'hot water', 'geyser', 'shower', 'tap', 'leak', 'flush', 'drain', 'pani'],
    Food: ['food', 'breakfast', 'meal', 'dinner', 'lunch', 'taste', 'tasteless', 'kitchen', 'room service', 'tea', 'coffee', 'khana', 'menu'],
    Maintenance: ['ac ', 'a/c', 'air condition', 'tv', 'wifi', 'wi-fi', 'internet', 'light', 'bulb', 'fan', 'broken', 'not working', 'lift', 'lock',
        'door', 'noise', 'noisy', 'socket', 'power', 'electric']
};
const RULES = {
    'Cleaning / bedsheet': ['housekeeping'],
    Service: ['front_desk', 'supervisor'],
    Water: ['supervisor'],
    Food: ['supervisor'],
    Maintenance: ['supervisor'],
    Other: []
};
const ROLE_LABEL = { housekeeping: 'Housekeeping', supervisor: 'Supervisor', front_desk: 'Front desk' };
const PENALTY = () => Math.max(0, Number(process.env.REVIEW_PENALTY_AMOUNT) || 500);
const WARNING_DAYS = () => Math.max(1, Number(process.env.REVIEW_WARNING_DAYS) || 30);

// Words match at the start of a word; short words (tv, fan, tea, tap…) must be whole words
const esc = (w) => w.trim().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const PATTERNS = Object.fromEntries(Object.entries(WORDS).map(([c, ws]) => [c, ws.map(w => new RegExp('\\b' + esc(w) + (w.trim().length <= 4 ? '\\b' : ''), 'i'))]));
const guessCategories = (text) => {
    const s = String(text || '').toLowerCase();
    const out = CATS.filter(c => (PATTERNS[c] || []).some(re => re.test(s)));
    return out.length ? out : ['Other'];
};

const ymdIST = (d) => {
    if (!d) return '';
    const t = new Date(new Date(d).getTime() + 330 * 60000);
    return t.toISOString().slice(0, 10);
};

// Read who did what for this room and these dates from Daily Ops (read-only, shared key)
const fetchTrace = async (room, from, to) => {
    const key = process.env.DAILY_OPS_KEY || '';
    const base = process.env.DAILY_OPS_URL || 'https://ops.hotelbhopalinn.com/api.php';
    if (key.length < 24) throw new Error('Daily Ops is not linked (DAILY_OPS_KEY missing)');
    const url = `${base}?a=review_trace&room=${encodeURIComponent(room)}&from=${from}&to=${to}`;
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20000);
    try {
        const r = await fetch(url, { headers: { 'X-Integration-Key': key, Accept: 'application/json' }, signal: ctl.signal });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j) throw new Error((j && j.error) || `Daily Ops answered ${r.status}`);
        return Array.isArray(j.events) ? j.events : [];
    } finally { clearTimeout(tm); }
};

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const nice = (d, at) => { const [, m, dd] = String(d || '').split('-'); return m ? `${Number(dd)} ${MON[Number(m) - 1]}${at ? ' ' + String(at).slice(11, 16) : ''}` : String(d || ''); };
const clean = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 60);
const splitNames = (n) => clean(n).split(/\s*(?:,|&|\/|\band\b)\s*/i).map(clean).filter(x => x.length >= 2);

// Pick the people for each responsible role from the papers
const pickPeople = (events, role, checkIn) => {
    const ev = events.filter(e => e.role === role);
    if (role === 'housekeeping') {
        // who cleaned THIS room last before (or on) check-in, else anyone who cleaned it during the stay, else whoever filled housekeeping papers
        // "Rooms I cleaned" beats a plain "room is clean" status report
        const cleanedEv = ev.filter(e => e.room && /^Cleaned room/.test(e.what || ''));
        const roomEv = cleanedEv.length ? cleanedEv : ev.filter(e => e.room);
        const before = roomEv.filter(e => e.date <= checkIn);
        const pick = before.length ? [before[before.length - 1]] : roomEv.length ? [roomEv[0]] : ev.slice(-1);
        return pick.map(e => ({ names: splitNames(e.by), why: `${e.what} on ${nice(e.date, e.at)}`, exact: !!e.room }));
    }
    if (role === 'supervisor') {
        const roomEv = ev.filter(e => e.room);
        const use = roomEv.length ? roomEv : ev;
        const seen = new Map();
        use.forEach(e => splitNames(e.by).forEach(n => { if (!seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), { names: [n], why: `${e.what} on ${nice(e.date)}`, exact: !!e.room }); }));
        return [...seen.values()].slice(0, 3);
    }
    // front desk: on duty on the check-in day
    const day = ev.filter(e => e.date === checkIn);
    const use = day.length ? day : ev;
    const seen = new Map();
    use.forEach(e => splitNames(e.by).forEach(n => { if (!seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), { names: [n], why: `${e.what} on ${nice(e.date)}`, exact: e.date === checkIn }); }));
    return [...seen.values()].slice(0, 3);
};

// Warning the first time in WARNING_DAYS for a person, then the fine
const proposePenalty = async (name, excludeId) => {
    const since = new Date(Date.now() - WARNING_DAYS() * 86400000);
    const prior = await GuestReview.countDocuments({
        _id: { $ne: excludeId }, reviewDate: { $gte: since },
        responsible: { $elemMatch: { name: new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'), status: { $in: ['Proposed', 'Applied'] } } }
    });
    return prior > 0 ? PENALTY() : 0;
};

// Fill room / stay from the linked booking, read the papers, and propose who is responsible.
// Keeps decisions already made (Applied / Waived) for the same person and role.
const traceReview = async (rev, opts = {}) => {
    if (!rev.room || !rev.stayFrom) {
        const b = rev.booking ? await Booking.findById(rev.booking).populate('roomUnit') : null;
        if (b) {
            if (!rev.room && b.roomUnit && b.roomUnit.roomNumber) rev.room = String(b.roomUnit.roomNumber);
            if (!rev.stayFrom) rev.stayFrom = ymdIST(b.checkInDate);
            if (!rev.stayTo) rev.stayTo = ymdIST(b.checkOutDate);
        }
    }
    if (!rev.categories || !rev.categories.length) rev.categories = guessCategories(`${rev.title} ${rev.text} ${(rev.flags || []).join(' ')}`);
    if (!rev.room || !rev.stayFrom) {
        rev.traceNote = 'Link the booking or write the room and stay dates, then press "Find staff".';
        rev.tracedAt = new Date();
        return rev;
    }
    let events = [];
    try {
        events = await fetchTrace(rev.room, rev.stayFrom, rev.stayTo || rev.stayFrom);
        rev.traceNote = events.length ? '' : 'No daily papers or updates were uploaded for this room and these dates. That itself is a red flag.';
    } catch (e) {
        rev.traceNote = `Could not read Daily Ops: ${e.message}`;
        if (!opts.keepOnError) { rev.tracedAt = new Date(); return rev; }
    }
    rev.trace = events.slice(0, 120).map(e => ({ date: e.date, at: e.at, by: clean(e.by), role: e.role, what: String(e.what || '').slice(0, 200), room: !!e.room, photos: Number(e.photos) || 0 }));
    const roles = [...new Set(rev.categories.flatMap(c => RULES[c] || []))];
    const keep = (rev.responsible || []).filter(r => r.status !== 'Proposed');
    const next = [...keep];
    for (const role of roles) {
        const picks = pickPeople(rev.trace, role, rev.stayFrom);
        if (!picks.length) {
            if (!next.some(r => r.role === role && r.name === '?'))
                next.push({ role, name: '?', why: `No ${ROLE_LABEL[role].toLowerCase()} paper found for room ${rev.room} on these dates`, penalty: 0, status: 'Proposed' });
            continue;
        }
        for (const p of picks) for (const name of p.names) {
            if (next.some(r => r.role === role && r.name.toLowerCase() === name.toLowerCase())) continue;
            const cats = rev.categories.filter(c => (RULES[c] || []).includes(role)).join(', ');
            next.push({ role, name, why: `${cats}: ${p.why}${p.exact ? '' : ' (no paper names this room, so whoever was on duty)'}`,
                penalty: await proposePenalty(name, rev._id), status: 'Proposed' });
        }
    }
    rev.responsible = next;
    rev.tracedAt = new Date();
    return rev;
};

module.exports = { CATS, RULES, ROLE_LABEL, guessCategories, traceReview, fetchTrace, ymdIST, PENALTY, WARNING_DAYS };
