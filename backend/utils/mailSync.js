// Reads the hotel inbox (Gmail over IMAP with an App Password) and saves every OTA email.
// Runs every 3 minutes. First run starts from today (no old emails).
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const MailLink = require('../models/MailLink');
const OtaEmail = require('../models/OtaEmail');
const { decrypt } = require('./crypto');
const { kindFromSubject } = require('./otaParsers');
const { isPaytmSender, importPaytmEmail } = require('./paytmMail');
const PaytmMail = require('../models/PaytmMail');

const PLATFORMS = [
    ['MakeMyTrip', /makemytrip|goibibo|go-mmt|ingoibibo|mmt\.com/i],
    ['Booking.com', /booking\.com/i],
    ['Agoda', /agoda/i],
    ['Airbnb', /airbnb/i],
    // Google Business Profile review notices (only these Google senders, not all Google mail)
    ['Google', /businessprofile-noreply@google\.com|google-my-business-noreply@google\.com|business-noreply@google\.com|googlemybusiness-noreply@google\.com|Google Business Profile/i]
];
const MARKETING = /newsletter|emailcampaign|promo|marketing|offers?@|deals?@/i;
const platformOf = from => { for (const [n, re] of PLATFORMS) if (re.test(from || '')) return n; return null; };
const kindOf = (subject = '', text = '') => {
    const s = `${subject}\n${(text || '').slice(0, 1500)}`.toLowerCase();
    if (/review|rated|rating|feedback|guest score|left you a/.test(s)) return 'review';
    if (/cancel/.test(s)) return 'cancellation';
    if (/modif|amend|change[sd]? (to|in) (the )?(booking|reservation)|date change/.test(s)) return 'modification';
    if (/new (booking|reservation)|booking confirm|reservation confirm|confirmed booking|you have a new|instant book|booking id|reservation (number|id)/.test(s)) return 'booking';
    if (/message|asked|question|special request/.test(s)) return 'message';
    return 'other';
};

let running = false;
let processors = []; // functions(otaEmailDoc) run after a new email is saved (bookings / reviews parsers)
const onNewEmail = fn => processors.push(fn);

const syncNow = async ({ io, full = false } = {}) => {
    if (running) return { skipped: 'already running' };
    running = true;
    const link = await MailLink.findOne();
    if (!link || !link.enabled || !link.email || !link.appPassword) { running = false; return { skipped: 'not linked' }; }
    const client = new ImapFlow({
        host: 'imap.gmail.com', port: 993, secure: true,
        auth: { user: link.email, pass: decrypt(link.appPassword) },
        logger: false, socketTimeout: 60000
    });
    const out = { scanned: 0, saved: 0, paytm: 0 };
    link.lastCheckAt = new Date();
    try {
        await client.connect();
        const lock = await client.getMailboxLock('[Gmail]/All Mail').catch(() => client.getMailboxLock('INBOX'));
        try {
            const mb = client.mailbox;
            if (String(mb.uidValidity) !== link.uidValidity) { link.uidValidity = String(mb.uidValidity); link.lastSeenUid = 0; link.backfillDone = false; }
            let range;
            if (!link.backfillDone || full) {
                const since = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) + 'T00:00:00+05:30'); // owner's choice: start from today, no old emails
                const uids = await client.search({ since }, { uid: true });
                range = uids && uids.length ? uids : [];
            } else {
                range = await client.search({ uid: `${link.lastSeenUid + 1}:*` }, { uid: true }) || [];
                range = range.filter(u => u > link.lastSeenUid);
            }
            // Look at headers first, then download only OTA emails we don't have yet (newest first)
            const wanted = [];
            const paytmWanted = []; // Paytm report emails (see utils/paytmMail.js)
            let maxUid = link.lastSeenUid;
            for (let i = 0; i < range.length; i += 200) {
                const chunk = range.slice(i, i + 200);
                const batch = [];
                for await (const m of client.fetch(chunk, { uid: true, envelope: true }, { uid: true })) {
                    out.scanned++;
                    if (m.uid > maxUid) maxUid = m.uid;
                    const fromAddr = (m.envelope.from || []).map(a => a.address || '').join(',');
                    const fromName = (m.envelope.from || []).map(a => a.name || '').join(',');
                    if (isPaytmSender(fromAddr)) { paytmWanted.push({ uid: m.uid, mid: m.envelope.messageId || `uid-${link.uidValidity}-${m.uid}` }); continue; }
                    if (!platformOf(fromAddr + ' ' + fromName) || MARKETING.test(fromAddr)) continue;
                    batch.push({ uid: m.uid, mid: m.envelope.messageId || `uid-${link.uidValidity}-${m.uid}` });
                }
                if (batch.length) {
                    const have = new Set((await OtaEmail.find({ messageId: { $in: batch.map(x => x.mid) } }).select('messageId').lean()).map(x => x.messageId));
                    batch.forEach(x => { if (!have.has(x.mid)) wanted.push(x); });
                }
            }
            wanted.sort((a, b) => b.uid - a.uid);
            for (const { uid, mid } of wanted) {
                const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
                if (!msg) continue;
                if (await OtaEmail.exists({ messageId: mid })) continue;
                const p = await simpleParser(msg.source);
                const from = p.from?.text || '';
                const platform = platformOf(from) || 'Other';
                const text = String(p.text || '').slice(0, 30000);
                await OtaEmail.create({
                    messageId: mid, uid, platform, kind: kindFromSubject(platform, p.subject), from, to: p.to?.text || '',
                    subject: p.subject || '', date: p.date || new Date(), text, html: String(p.html || '').slice(0, 120000)
                });
                out.saved++;
            }
            for (const { uid, mid } of paytmWanted) {
                if (await PaytmMail.exists({ messageId: mid })) continue;
                const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
                if (!msg) continue;
                const r = await importPaytmEmail(mid, await simpleParser(msg.source));
                if (r && r.added) { out.paytm += r.added; if (io) io.emit('paytm_updated', { added: r.added }); }
            }
            link.lastSeenUid = maxUid;
            link.backfillDone = true;
        } finally { lock.release(); }
        await client.logout();
        link.lastOkAt = new Date();
        link.lastError = '';
    } catch (e) {
        link.lastError = (e.responseText || e.message || String(e)).slice(0, 300);
        try { await client.logout(); } catch (x) {}
    } finally {
        await link.save();
        running = false;
    }
    return out;
};

// Look back through the inbox for review notices only (all platforms + Google), e.g. ones from before
// a platform was supported. Booking emails are never pulled in this way (owner's rule: bookings from today only).
const scanReviewEmails = async ({ days = 30 } = {}) => {
    const { REVIEW_SUBJECT, NOT_A_REVIEW } = require('./otaParsers');
    const link = await MailLink.findOne();
    if (!link || !link.enabled || !link.email || !link.appPassword) throw new Error('The hotel inbox is not linked (Super Admin → Booking Email).');
    const client = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: link.email, pass: decrypt(link.appPassword) }, logger: false, socketTimeout: 60000 });
    const out = { scanned: 0, found: 0, saved: 0 };
    await client.connect();
    try {
        const lock = await client.getMailboxLock('[Gmail]/All Mail').catch(() => client.getMailboxLock('INBOX'));
        try {
            const since = new Date(Date.now() - Math.min(Math.max(Number(days) || 30, 1), 60) * 86400000);
            const uids = (await client.search({ since }, { uid: true })) || [];
            const wanted = [];
            for (let i = 0; i < uids.length; i += 200) {
                for await (const m of client.fetch(uids.slice(i, i + 200), { uid: true, envelope: true }, { uid: true })) {
                    out.scanned++;
                    const fromAddr = (m.envelope.from || []).map(a => a.address || '').join(',');
                    const fromName = (m.envelope.from || []).map(a => a.name || '').join(',');
                    if (!platformOf(fromAddr + ' ' + fromName) || MARKETING.test(fromAddr)) continue;
                    const subj = m.envelope.subject || '';
                    const looksLikeReview = /left a \d-star review|wrote you a review|Hotel Stay Issues/i.test(subj) || (REVIEW_SUBJECT.test(subj) && !NOT_A_REVIEW.test(subj));
                    if (!looksLikeReview) continue;
                    out.found++;
                    wanted.push({ uid: m.uid, mid: m.envelope.messageId || `uid-${link.uidValidity}-${m.uid}` });
                }
            }
            for (const { uid, mid } of wanted.slice(-300)) {
                if (await OtaEmail.exists({ messageId: mid })) continue;
                const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
                if (!msg) continue;
                const p = await simpleParser(msg.source);
                const from = p.from?.text || '';
                const platform = platformOf(from) || 'Other';
                await OtaEmail.create({
                    messageId: mid, uid, platform, kind: kindFromSubject(platform, p.subject), from, to: p.to?.text || '',
                    subject: p.subject || '', date: p.date || new Date(), text: String(p.text || '').slice(0, 30000), html: String(p.html || '').slice(0, 120000)
                });
                out.saved++;
            }
        } finally { lock.release(); }
    } finally { try { await client.logout(); } catch (e) { /* ignore */ } }
    return out;
};

const testLogin = async (email, password) => {
    const client = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: email, pass: password }, logger: false, socketTimeout: 30000 });
    await client.connect();
    await client.logout();
    return true;
};

const startMailSync = (app) => {
    const { processPending } = require('./otaImport');
    const tick = () => syncNow({ io: app.get('socketio') })
        .then(r => { if (r && r.saved) console.log(`[mail] saved ${r.saved} OTA emails`); })
        .then(() => processPending(app.get('socketio')))
        .then(t => { if (t && Object.keys(t).length && !t.skipped) console.log('[mail] processed', JSON.stringify(t)); })
        .catch(e => console.error('[mail]', e.message));
    // Once after start: read recent emails again for review notices the older version did not understand
    const catchUp = () => require('./otaImport').reprocessMissedReviews(app.get('socketio'))
        .then(t => { if (t.checked) console.log('[mail] review catch-up', JSON.stringify(t)); })
        .catch(e => console.error('[mail] review catch-up', e.message));
    setTimeout(() => { tick(); setTimeout(catchUp, 60 * 1000); }, 45 * 1000);
    setInterval(tick, 3 * 60 * 1000);
};

module.exports = { scanReviewEmails, syncNow, testLogin, startMailSync, onNewEmail, platformOf, kindOf };
