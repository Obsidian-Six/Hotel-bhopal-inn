// Plain html → text, one visual line per line. Same function is used to build test fixtures.
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—', bull: '•', zwnj: '', rarr: '→', middot: '·', hellip: '…' };
function htmlToText(html) {
    let s = String(html || '');
    s = s.replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<(style|script|head|title)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|tr|td|th|li|h[1-6]|table|section|center|ul|ol|blockquote)>/gi, '\n')
        .replace(/<(p|div|tr|li|h[1-6]|table)[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
        .replace(/&([a-z]+);/gi, (m, n) => (n.toLowerCase() in ENT ? ENT[n.toLowerCase()] : m))
        .replace(/[​-‍͏­﻿]/g, '')
        .replace(/[ \t ]+/g, ' ');
    return s.split('\n').map(l => l.trim()).filter(Boolean).join('\n');
}
module.exports = { htmlToText };
