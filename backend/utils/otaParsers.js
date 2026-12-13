// Reads OTA emails (MakeMyTrip/Goibibo, Booking.com, Agoda, Airbnb, Google Business Profile review notices) and turns them into plain facts.
// Each parser returns null when the email is not one it understands.
const { htmlToText } = require('./htmlText');

const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const num = s => (s == null ? null : Number(String(s).replace(/[^\d.]/g, '')) || 0);
const ymd = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const monIdx = s => MON[String(s || '').slice(0, 3).toLowerCase()];
const title = s => String(s || '').trim().toLowerCase().replace(/\b\p{L}/gu, c => c.toUpperCase());
const splitName = full => { const p = String(full || '').trim().split(/\s+/); return { firstName: p[0] || 'Guest', lastName: p.slice(1).join(' ') || '-' }; };

// "09 Dec '26" | "December 9, 2026" | "9 December 2026" | "Sat 7 Nov 2026"
function parseDate(s, refYear) {
    if (!s) return null;
    let m = s.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s*'(\d{2})/);
    if (m && monIdx(m[2]) != null) return ymd(2000 + +m[3], monIdx(m[2]), +m[1]);
    m = s.match(/([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/);
    if (m && monIdx(m[1]) != null) return ymd(+m[3], monIdx(m[1]), +m[2]);
    m = s.match(/(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(\d{4})/);
    if (m && monIdx(m[2]) != null) return ymd(+m[3], monIdx(m[2]), +m[1]);
    m = s.match(/([A-Za-z]{3,9})\s+(\d{1,2})\b/);
    if (m && monIdx(m[1]) != null && refYear) return ymd(refYear, monIdx(m[1]), +m[2]);
    return null;
}
// Airbnb dates come without a year: pick the year that puts the date closest after the email date
function nearYear(monDay, emailDate) {
    const ref = new Date(emailDate || Date.now());
    const y = ref.getUTCFullYear();
    const d0 = parseDate(monDay, y);
    if (!d0) return null;
    return (new Date(d0) < new Date(ref.getTime() - 60 * 86400000)) ? parseDate(monDay, y + 1) : d0;
}

const bodyOf = e => {
    const t = String(e.text || '').trim();
    const raw = t.length > 200 ? t : htmlToText(e.html || '') || t;
    return raw.replace(/\[?https?:\/\/[^\s\]]+\]?/g, ' ').replace(/[͏­​-‍﻿]/g, '').replace(/\s+/g, ' ').trim();
};

// ---------- MakeMyTrip / Goibibo ----------
function mmt(e, b) {
    const s = e.subject || '';
    const isNew = /^New Booking Received/i.test(s);
    const isCx = /^Cancellation received for Booking ID/i.test(s);
    if (!isNew && !isCx) return null;
    const id = (s.match(/\b([NG]H\d{8,})\b/) || b.match(/Booking ID\s*([NG]H\d{8,})/) || [])[1];
    if (!id) return null;
    const name = (b.match(/PRIMARY GUEST DETAILS\s+(.+?)\s+CHECK-IN/i) || [])[1];
    const dates = b.match(/CHECK-OUT\s+(\d{1,2} [A-Za-z]{3} '\d{2}).*?(\d{1,2} [A-Za-z]{3} '\d{2})\s*\((\d+) (Nights?|Hours?|Hrs?)\)/i);
    const hourly = /\(Hourly\)|Hourly \d/i.test(b);
    const rooms = num((b.match(/(\d+)\s*Room\(s\)/i) || [])[1]) || 1;
    const roomType = ((b.match(/Room\(s\)\s*\d+\s*x\s*(.+?)\s+\d+\s*Adults?/i) || [])[1] || '').trim();
    const adults = num((b.match(/TOTAL NO\. OF GUEST\(S\)\s*(\d+)\s*Adult/i) || [])[1]) || 1;
    const children = num((b.match(/TOTAL NO\. OF GUEST\(S\)\s*\d+\s*Adults?,?\s*(\d+)\s*Child/i) || [])[1]) || 0;
    const via = (b.match(/Booked Via\s+(\w+)/i) || [])[1] || (/goibibo/i.test(s) ? 'GoIbibo' : 'MakeMyTrip');
    const paidOnline = /Payment Status\s+Paid Online/i.test(b);
    const payAtHotel = /Pay at Hotel|Payment Status\s+(?:Pay|Unpaid|Not Paid)/i.test(b);
    const gross = num((b.match(/Property Gross Charges\s*(?:\(1\+2\+3\+4\))?\s*₹\s*([\d,.]+)/) || [])[1]);
    const net = num((b.match(/Payable to Property\s*(?:\(A-B-C\))?\s*₹\s*([\d,.]+)/) || [])[1]);
    const meal = (b.match(/Adults?\s*•\s*(Room Only|Breakfast|[A-Za-z ]{3,30}?)\s+(?:Inclusions|Cancellation Policy)/i) || [])[1] || '';
    return {
        type: 'booking', action: isCx ? 'cancel' : 'new', platform: /goibibo/i.test(via) ? 'Goibibo' : 'MakeMyTrip',
        otaRef: id, guestName: name ? title(name) : '', checkIn: dates && parseDate(dates[1]), checkOut: dates && parseDate(dates[2]),
        nights: dates ? (/^n/i.test(dates[4]) ? +dates[3] : 0) : null, hourly: hourly || !!(dates && !/^n/i.test(dates[4])), rooms, roomType, adults, children,
        prepaid: paidOnline && !payAtHotel, paymentNote: paidOnline ? 'Paid Online' : (payAtHotel ? 'Pay at hotel' : ''),
        guestPaid: gross, hotelGets: net, meal: meal.trim(), phone: ''
    };
}
function mmtIssue(e, b) {
    if (!/Hotel Stay Issues|stay issues complaint/i.test((e.subject || '') + ' ' + b.slice(0, 400))) return null;
    const id = (b.match(/booking ID:?\s*([NG]H\d{8,})/i) || [])[1] || '';
    const issues = (b.match(/Issues that the guest is facing:?\s*(.+?)\s*Booking ID/i) || [])[1] || '';
    const name = (b.match(/Guest Name:\s*(.+?)\s*Hotel Name/i) || [])[1] || '';
    return { type: 'review', platform: 'MakeMyTrip', otaRef: id, guestName: title(name), rating: null, outOf: null, complaint: true,
        title: 'MMT complaint: guest stay issue', text: issues.replace(/\s*\d+\.\s*/g, '\n• ').trim() || b.slice(0, 600), reviewDate: e.date };
}

// ---------- Booking.com ----------
function bdc(e, b) {
    const s = e.subject || '';
    let m = s.match(/^Booking\.com - (New booking!|New last-minute booking|Cancelled booking!|Modified booking!)\s*\((\d{6,}),\s*\w+,\s*(.+?)\)/i);
    if (m) {
        const action = /Cancelled/i.test(m[1]) ? 'cancel' : /Modified/i.test(m[1]) ? 'modify' : 'new';
        return { type: 'booking', action, platform: 'Booking.com', otaRef: m[2], checkIn: parseDate(m[3]), checkOut: null, nights: null,
            guestName: '', rooms: 1, roomType: '', adults: 1, children: 0,
            prepaid: false, paymentNote: /without credit card details|payment will be arranged upon arrival/i.test(b) ? 'Pay at hotel (no card)' : '',
            partial: true, phone: '' };
    }
    // Guest message emails carry full details: name, check-in, check-out, guests, rooms
    m = b.match(/Guest name:\s*(.+?)\s+Check-in:\s*(.+?)\s+Check-out:\s*(.+?)\s+Property name:.*?Booking number:\s*(\d{6,})(?:.*?Total guests:\s*(\d+))?(?:.*?Total rooms:\s*(\d+))?/i);
    if (m) {
        const said = (b.match(/said:\s*(.+?)\s+Reply\b/i) || [])[1] || '';
        return { type: 'details', platform: 'Booking.com', otaRef: m[4], guestName: title(m[1]), checkIn: parseDate(m[2]), checkOut: parseDate(m[3]),
            adults: num(m[5]) || null, rooms: num(m[6]) || null, message: said.slice(0, 500) };
    }
    m = b.match(/Booking number:\s*(\d{6,}).*?would like to cancel/i);
    if (m && /cancel for free/i.test(s)) {
        const who = (b.match(/hours\s+(.+?)\s+would like to cancel/i) || [])[1] || '';
        return { type: 'cancelRequest', platform: 'Booking.com', otaRef: m[1], guestName: title(who) };
    }
    if (/updated the status of this reservation/i.test(s)) {
        const id = (b.match(/Confirmation(?: number)?:?\s*(\d{6,})/i) || [])[1];
        const name = (b.match(/Guest name\s+(.+?)\s+Hotel Bhopal/i) || [])[1] || '';
        if (id) return { type: 'noShowReversed', platform: 'Booking.com', otaRef: id, guestName: title(name) };
    }
    return null;
}

// ---------- Agoda ----------
function agoda(e, b) {
    const s = e.subject || '';
    const m = s.match(/^Agoda Booking ID (\d{6,}) - (CONFIRMED|CANCELLED|AMENDED|MODIFIED)/i);
    if (!m) return null;
    const id = m[1];
    const cancel = /CANCELLED/i.test(m[2]);
    const first = (b.match(/Customer First Name\s*:?\s*(.+?)\s+Customer Last Name/i) || [])[1] || '';
    const last = (b.match(/Customer Last Name\s*:?\s*(.+?)\s+(?:Country of Residence|Check-in|City|Country)\b/i) || [])[1] || '';
    const ci = (b.match(/(?:Check-in|Arrival)\s*:?\s*([A-Za-z]+ \d{1,2}, \d{4})/i) || [])[1];
    const co = (b.match(/(?:Check-out|Departure)\s*:?\s*([A-Za-z]+ \d{1,2}, \d{4})/i) || [])[1];
    let roomType = '', rooms = 1, adults = 1;
    let r = b.match(/No\. of Extra Bed\s+(.+?)\s+(\d+)\s+(\d+)\s+Adults?/i);
    if (r) { roomType = r[1].trim(); rooms = +r[2]; adults = +r[3]; }
    else {
        roomType = ((b.match(/Room Type\s*:\s*(.+?)\s+(?:Parking|Breakfast|Number|[A-Z][a-z]+:)/i) || [])[1] || '').trim();
        rooms = num((b.match(/Number of Rooms\s*:\s*(\d+)/i) || [])[1]) || 1;
        adults = num((b.match(/Number of Adults\s*:\s*(\d+)/i) || [])[1]) || 1;
    }
    const net = num((b.match(/Net rate \(incl\. taxes & fees\)\s*INR\s*([\d,.]+)/i) || [])[1]);
    const sell = num((b.match(/Reference sell rate \(incl\.\s*taxes & fees\)\s*INR\s*([\d,.]+)/i) || [])[1]);
    const prepaid = /PREPAID Booking/i.test(b);
    const ciD = parseDate(ci), coD = parseDate(co);
    return { type: 'booking', action: cancel ? 'cancel' : 'new', platform: 'Agoda', otaRef: id, guestName: title(`${first} ${last}`),
        checkIn: ciD, checkOut: coD, nights: ciD && coD ? Math.round((new Date(coD) - new Date(ciD)) / 86400000) : null,
        rooms, roomType, adults, children: 0, prepaid, paymentNote: prepaid ? 'Prepaid to Agoda' : (/Pay at (?:the )?(?:hotel|property)/i.test(b) ? 'Pay at hotel' : ''),
        guestPaid: sell, hotelGets: net, phone: '' };
}

// ---------- Airbnb ----------
function airbnb(e, b) {
    const s = e.subject || '';
    let m = s.match(/^Reservation confirmed - (.+?) arrives ([A-Za-z]{3} \d{1,2})/i);
    if (m) {
        const code = (b.match(/CONFIRMATION CODE\s+([A-Z0-9]{8,12})/) || [])[1];
        if (!code) return null;
        const d = b.match(/Check-in\s+Checkout\s+\w{3},\s*([A-Za-z]{3} \d{1,2})\s+\w{3},\s*([A-Za-z]{3} \d{1,2})/i);
        const ci = d ? nearYear(d[1], e.date) : nearYear(m[2], e.date);
        let co = d ? nearYear(d[2], e.date) : null;
        if (co && ci && co < ci) co = parseDate(d[2], +ci.slice(0, 4) + 1);
        const listing = ((b.match(/([A-Z][A-Z0-9 '&,.\-]{4,}?)\s+(?:Room|Entire home|Private room|Shared room|Hotel room)?\s*Check-in Checkout/) || [])[1] || '').trim();
        const paid = num((b.match(/TOTAL \(INR\)\s*₹\s*([\d,.]+)/i) || b.match(/GUEST PAID TOTAL\s*₹\s*([\d,.]+)/i) || [])[1]);
        const earn = num((b.match(/YOU EARN\s*₹\s*([\d,.]+)/i) || [])[1]);
        const adults = num((b.match(/GUESTS\s+(\d+)\s+adult/i) || [])[1]) || 1;
        const kids = num((b.match(/GUESTS\s+\d+\s+adults?,\s*(\d+)\s+child/i) || [])[1]) || 0;
        return { type: 'booking', action: 'new', platform: 'Airbnb', otaRef: code, guestName: title(m[1]), checkIn: ci, checkOut: co,
            nights: ci && co ? Math.round((new Date(co) - new Date(ci)) / 86400000) : null, rooms: 1, roomType: title(listing), adults, children: kids,
            prepaid: true, paymentNote: 'Prepaid to Airbnb', guestPaid: paid, hotelGets: earn, phone: '' };
    }
    m = s.match(/^(?:Reservation|Booking) (?:\w+ )?cancell?ed/i) || s.match(/^Canceled: Reservation/i);
    if (m) {
        const code = (b.match(/\b(HM[A-Z0-9]{6,10})\b/) || [])[1];
        if (code) return { type: 'booking', action: 'cancel', platform: 'Airbnb', otaRef: code };
        return null;
    }
    // Reviews: "X left a N-star review!" / "A recent guest left a 1-star review"
    m = s.match(/^(.+?) left a (\d)-star review/i);
    if (m || /RATED THEIR STAY \d STAR/i.test(b)) {
        const rating = +(m ? m[2] : (b.match(/RATED THEIR STAY (\d) STAR/i) || [])[1]);
        const who = m && !/^a recent guest$/i.test(m[1]) ? m[1] : '';
        const f = b.match(/FEEDBACK FROM THEIR STAY\s+(.+?)\s+([A-Za-z]{3} \d{1,2}\s*[–-]\s*(?:[A-Za-z]{3} )?\d{1,2},\s*\d{4})\s+(?:Issue reported\s+)?OVERALL RATING\s*\d\s+(.+?)\s+(?:WHAT TO WORK ON|SPECIAL THANKS|WHAT THEY LOVED|Read full review)/i);
        const work = (b.match(/WHAT TO WORK ON\s+(.+?)\s+(?:\+\d+ more\s+)?Read full review/i) || [])[1] || '';
        const stay = f ? f[2] : '';
        const sd = stay ? parseDate(stay.replace(/\s*[–-]\s*.*?(\d{4})$/, ' $1')) : null;
        return { type: 'review', platform: 'Airbnb', otaRef: '', guestName: title(who), rating, outOf: 5,
            title: `${rating}-star review on Airbnb${f ? ' · ' + f[1] : ''}`, text: ((f ? f[3] : '') + (work ? `\nTo work on: ${work}` : '')).trim(),
            stayDates: stay, stayStart: sd, reviewDate: e.date };
    }
    return null;
}

// ---------- Any platform: "you got a new review" notices ----------
// MakeMyTrip/Goibibo, Booking.com, Agoda and Google each send a short notice when a guest reviews the hotel.
// Their layouts change often, so this reads them loosely: score if we can find one, guest name, a bit of the text.
// A notice with no score and no text is still saved, marked "open the platform to read it", so nothing is missed.
const REVIEW_SUBJECT = /\bnew (?:guest )?reviews?\b|\b(?:left|wrote|posted|gave) (?:you |your property |us )?(?:a |an )?(?:new )?(?:\d(?:\.\d)?[- ]?star )?(?:review|rating)|\breview(?:ed)? (?:received|from|for|of your)|\breviewed (?:your|you|hotel)|\brated (?:your|their|you)|\bguest (?:review|rating|feedback)|\bnew (?:rating|feedback)\b|\b(?:review|rating) alert\b|\bnegative (?:review|feedback)\b|\bcustomer review\b/i;
const NOT_A_REVIEW = /\b(?:tips?|how to|improve|boost|increase|webinar|newsletter|award|certificate|invitation|invite your guests|ask (?:your )?guests|get more reviews|request(?:ing)? reviews|reminder to review|review (?:your|the) (?:booking|reservation|policy|policies|listing|details|payout|invoice|rates?|terms)|weekly|monthly|summary|digest|performance|insights|report)\b/i;
const REVIEW_BODY = /\b(?:left (?:you )?a (?:\d-star )?review|wrote (?:you )?a review|has reviewed|new review|guest review|rated (?:your|their) stay|review score|overall (?:score|rating))\b/i;
const OUT_OF_10 = { 'Booking.com': true, Agoda: true };

function reviewScore(text, platform) {
    let m = text.match(/\b(\d{1,2}(?:\.\d)?)\s*(?:\/|out of)\s*(5|10)\b/i);
    if (m && +m[1] <= +m[2]) return { rating: +m[1], outOf: +m[2] };
    m = text.match(/\b([1-5])[- ]?stars?\b/i) || text.match(/\brated (?:your|their|you|us)?\s*(?:stay|property|hotel)?\s*(?:a |with )?([1-5])\b/i);
    if (m) return { rating: +m[1], outOf: 5 };
    m = text.match(/\b(?:review score|overall score|overall rating|guest score|score|rating)\s*(?:of|:|-|is)?\s*(\d{1,2}(?:\.\d)?)\b/i);
    if (m) {
        const r = +m[1];
        const outOf = r > 5 || OUT_OF_10[platform] ? 10 : 5;
        if (r > 0 && r <= outOf) return { rating: r, outOf };
    }
    const stars = (text.match(/★/g) || []).length;
    if (stars >= 1 && stars <= 5) {
        const empty = (text.match(/☆/g) || []).length;
        if (stars + empty === 5 || empty === 0) return { rating: stars, outOf: 5 };
    }
    return { rating: null, outOf: OUT_OF_10[platform] ? 10 : 5 };
}

function genericReview(e, b) {
    const s = String(e.subject || '');
    const isNotice = REVIEW_SUBJECT.test(s) || (!s.trim() || /\breview|\brating|feedback/i.test(s)) && REVIEW_BODY.test(b.slice(0, 1500));
    if (!isNotice || NOT_A_REVIEW.test(s)) return null;
    const platform = e.platform && e.platform !== 'Other' ? e.platform : 'Other';
    // Look for the score in the subject first, then in the top part of the email (before footers)
    const top = b.slice(0, 2500);
    let sc = reviewScore(s, platform);
    if (sc.rating == null) sc = reviewScore(top, platform);
    const who = (s.match(/^(.{2,60}?) (?:left|wrote|posted|gave|has (?:left|reviewed)|reviewed|rated)\b/i) || top.match(/\b([A-Z][\p{L}.'-]+(?: [A-Z][\p{L}.'-]+){0,2}) (?:left|wrote|posted|has left|reviewed|rated)\b/u) || [])[1] || '';
    const guestName = /^(?:a|an|your|new|the|one of your|a recent|someone|guest|customer)\b/i.test(who) ? '' : title(who.replace(/^(?:guest|customer)\s+/i, ''));
    const quoted = (top.match(/[“"]([^”"]{15,1200})[”"]/) || [])[1] || '';
    const said = quoted || (top.match(/\b(?:review|comment|feedback|said|wrote)s?\s*[:\-]\s*(.{15,800}?)(?:\s+(?:Reply|Respond|Read|View|See|Manage|Open)\b|$)/i) || [])[1] || '';
    const otaRef = (top.match(/\b(?:booking|reservation|confirmation)\s*(?:id|number|no\.?|#)\s*:?\s*([A-Z]{0,3}\d{6,})/i) || [])[1] || '';
    const text = said.trim();
    return { type: 'review', platform, otaRef, guestName, rating: sc.rating, outOf: sc.outOf,
        title: s.slice(0, 200), text, reviewDate: e.date, needsCheck: sc.rating == null && !text };
}

function parseOtaEmail(e) {
    const b = bodyOf(e);
    const p = e.platform;
    let r = null;
    if (p === 'MakeMyTrip') r = mmt(e, b) || mmtIssue(e, b);
    else if (p === 'Booking.com') r = bdc(e, b);
    else if (p === 'Agoda') r = agoda(e, b);
    else if (p === 'Airbnb') r = airbnb(e, b);
    return r || genericReview(e, b);
}

// Subject-based kind for the email list (replaces the old guess)
function kindFromSubject(platform, subject = '') {
    const s = subject;
    if (/left a \d-star review|wrote you a review|Hotel Stay Issues/i.test(s) || (REVIEW_SUBJECT.test(s) && !NOT_A_REVIEW.test(s))) return 'review';
    if (/^Cancellation received|Cancelled booking!|- CANCELLED|^(Reservation|Booking) .*cancell?ed|^Canceled:/i.test(s)) return 'cancellation';
    if (/would like to cancel for free/i.test(s)) return 'cancellation';
    if (/^New Booking Received|New booking!|New last-minute booking|- CONFIRMED|^Reservation confirmed/i.test(s)) return 'booking';
    if (/Modified booking!|- AMENDED|- MODIFIED|alter reservation/i.test(s)) return 'modification';
    if (/message|Inquiry|Special Request|request is subject|request has been confirmed|^RE: Reservation/i.test(s)) return 'message';
    if (/updated the status of this reservation|no-show/i.test(s)) return 'noshow';
    return 'other';
}

module.exports = { REVIEW_SUBJECT, NOT_A_REVIEW, genericReview, reviewScore, parseOtaEmail, kindFromSubject, bodyOf, parseDate, nearYear, splitName };
