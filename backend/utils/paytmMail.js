// Paytm report emails in the hotel inbox: Paytm can email the Payments /
// Settlement report every day. When the hotel inbox is linked (Booking Email),
// the mail sync hands Paytm emails here and their CSV/Excel attachments are
// imported into the Paytm Cross-Check, the same as an upload.
//
// Only emails that really come from Paytm are used: the sender must be a Paytm
// domain AND Gmail must report that the sender passed DMARC, so a forged
// "report" can't add fake payments.
const PaytmMail = require('../models/PaytmMail');
const paytm = require('./paytm');

const PAYTM_DOMAIN = /@([a-z0-9-]+\.)*(paytm\.com|paytmpayments\.com|paytmbank\.com|paytm\.in|paytmmail\.com)$/i;
const isPaytmSender = (addr) => PAYTM_DOMAIN.test(String(addr || '').trim());

// Only the topmost Authentication-Results header counts: Gmail adds it on
// arrival, while lower ones could have been written by the sender.
const authenticated = (parsed) => {
    const first = (parsed.headerLines || []).find(h => h.key === 'authentication-results');
    const text = first ? String(first.line).replace(/^authentication-results:\s*/i, '').replace(/\s+/g, ' ') : '';
    if (!/^mx\.google\.com\b/i.test(text)) return false;
    const m = text.match(/dmarc=pass[^;]*header\.from=([^\s;]+)/i);
    return !!(m && /(^|\.)(paytm\.com|paytmpayments\.com|paytmbank\.com|paytm\.in|paytmmail\.com)$/i.test(m[1]));
};

// parsed: mailparser result. Returns { read, added, note }
const importPaytmEmail = async (messageId, parsed) => {
    if (await PaytmMail.exists({ messageId })) return { skipped: true };
    const fromAddr = parsed.from?.value?.[0]?.address || '';
    const rec = { messageId, from: fromAddr, subject: String(parsed.subject || '').slice(0, 200), date: parsed.date || new Date(), files: [], read: 0, added: 0, note: '' };
    if (!isPaytmSender(fromAddr) || !authenticated(parsed)) {
        rec.note = 'Not verified as sent by Paytm, ignored';
    } else {
        const files = (parsed.attachments || []).filter(a => /\.(csv|xlsx)$/i.test(a.filename || ''));
        rec.files = (parsed.attachments || []).map(a => a.filename || '').filter(Boolean).slice(0, 10);
        if (!files.length) rec.note = (parsed.attachments || []).length ? 'Attachment is not CSV/Excel (zip or password protected files cannot be read)' : 'No report attached';
        for (const f of files) {
            try {
                const { rows } = await paytm.rowsFromReport(f.content, f.filename);
                rec.read += rows.length;
                rec.added += await paytm.saveRows(rows, 'email');
            } catch (e) { rec.note = `${f.filename}: ${e.message}`.slice(0, 300); }
        }
    }
    await PaytmMail.create(rec);
    return rec;
};

// Look back through the inbox for Paytm emails (e.g. ones that arrived before
// this feature, or that the regular sync already passed). Returns a summary.
const scanInbox = async ({ days = 7 } = {}) => {
    const { ImapFlow } = require('imapflow');
    const { simpleParser } = require('mailparser');
    const MailLink = require('../models/MailLink');
    const { decrypt } = require('./crypto');
    const link = await MailLink.findOne();
    if (!link || !link.enabled || !link.email || !link.appPassword) throw new Error('The hotel inbox is not linked (Booking Email).');
    const client = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: link.email, pass: decrypt(link.appPassword) }, logger: false, socketTimeout: 60000 });
    const out = { found: 0, imported: 0, added: 0, notes: [] };
    await client.connect();
    try {
        const lock = await client.getMailboxLock('[Gmail]/All Mail').catch(() => client.getMailboxLock('INBOX'));
        try {
            const since = new Date(Date.now() - Math.min(Math.max(days, 1), 31) * 86400000);
            const uids = (await client.search({ since, from: 'paytm' }, { uid: true })) || [];
            for (const uid of uids.slice(-200)) {
                const msg = await client.fetchOne(String(uid), { source: true, envelope: true }, { uid: true });
                if (!msg) continue;
                const fromAddr = (msg.envelope.from || [])[0]?.address || '';
                if (!isPaytmSender(fromAddr)) continue;
                out.found++;
                const mid = msg.envelope.messageId || `uid-${link.uidValidity}-${uid}`;
                const r = await importPaytmEmail(mid, await simpleParser(msg.source));
                if (r.skipped) continue;
                out.imported++; out.added += r.added || 0;
                if (r.note) out.notes.push(`${r.subject}: ${r.note}`);
            }
        } finally { lock.release(); }
    } finally { try { await client.logout(); } catch (e) { /* ignore */ } }
    return out;
};

module.exports = { isPaytmSender, importPaytmEmail, authenticated, scanInbox };
