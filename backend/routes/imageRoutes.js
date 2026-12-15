const express = require('express');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');

// Resized copies of uploaded photos for the public website.
// GET /api/img?src=/uploads/123.jpg&w=960  ->  WebP, at most w pixels wide, cached on disk.
// Old room photos were uploaded at 7000px / 18 MB; this keeps pages and photo sliders fast.
const router = express.Router();

const UPLOADS = path.resolve(__dirname, '..', 'uploads');
const CACHE = path.join(UPLOADS, '.resized');
const WIDTHS = [480, 960, 1600];
const working = new Map(); // one resize per file at a time

const pickWidth = (w) => WIDTHS.find((x) => x >= (Number(w) || 960)) || WIDTHS[WIDTHS.length - 1];

router.get('/', async (req, res) => {
    const src = String(req.query.src || '');
    if (!src.startsWith('/uploads/') || !/\.(jpe?g|png|webp|jfif)$/i.test(src)) {
        return res.status(400).json({ message: 'Unsupported image' });
    }
    const file = path.resolve(UPLOADS, src.slice('/uploads/'.length));
    if (!file.startsWith(UPLOADS + path.sep) || file.startsWith(CACHE) || !fs.existsSync(file)) {
        return res.status(404).json({ message: 'Image not found' });
    }

    const width = pickWidth(req.query.w);
    const out = path.join(CACHE, `${path.basename(file).replace(/\.[^.]+$/, '')}-${width}.webp`);

    try {
        if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(file).mtimeMs) {
            if (!working.has(out)) {
                fs.mkdirSync(CACHE, { recursive: true });
                const tmp = `${out}.${process.pid}.tmp`;
                working.set(out, sharp(file, { failOn: 'none' })
                    .rotate()
                    .resize({ width, withoutEnlargement: true })
                    .webp({ quality: 78 })
                    .toFile(tmp)
                    .then(() => fs.renameSync(tmp, out))
                    .finally(() => working.delete(out)));
            }
            await working.get(out);
        }
        res.set('Cache-Control', 'public, max-age=2592000');
        return res.type('image/webp').sendFile(out);
    } catch (err) {
        console.error('Image resize failed:', src, err.message);
        // Fall back to the original file so the page still shows a photo.
        return res.sendFile(file);
    }
});

module.exports = router;
