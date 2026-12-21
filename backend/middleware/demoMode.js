// Demo copy only (DEMO_MODE=on): sample data, anyone can log in, so block actions that could cause harm or confusion.
const BLOCK = [
    [/^\/api\/auth\/change-password/, 'Password change is turned off in the demo.'],
    [/^\/api\/mail\/(link|sync-now)/, 'In the demo, the booking email is not linked. Sample OTA emails are already loaded: try "Import bookings & reviews now".'],
    [/^\/api\/bookings\/phonepe/, 'Online payment is turned off in the demo.'],
    [/^\/api\/paytm\/(sync|webhook|keys|scan-inbox)/, 'Paytm is not connected in the demo.'],
    [/^\/api\/pricing\/(key|run|listing)/, 'Reading platform prices is turned off in the demo. You can still type platform prices by hand.'],
    [/^\/api\/(hero-images|event-gallery|testimonials|reels|posts|offers|newsletter|banquet|blog)\b/, 'Website content editing is turned off in the demo.']
];

module.exports = function demoMode(req, res, next) {
    if (process.env.DEMO_MODE !== 'on') return next();
    res.setHeader('X-Demo', 'on');
    if (req.method === 'GET' || req.method === 'OPTIONS' || req.method === 'HEAD') return next();
    // Room types can be added/edited (with photos); other uploads are off
    if (/multipart\/form-data/i.test(req.headers['content-type'] || '') && !/^\/api\/rooms\b/.test(req.originalUrl)) {
        return res.status(403).json({ message: 'Photo and file uploads are turned off in the demo.' });
    }
    for (const [re, message] of BLOCK) if (re.test(req.originalUrl)) return res.status(403).json({ message, demo: true });
    next();
};
