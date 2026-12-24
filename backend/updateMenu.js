// Puts the printed menu (content/foodMenu.js) into the database.
//   node updateMenu.js            shows what would change, changes nothing
//   node updateMenu.js --apply    saves a copy of the current menu, then updates it
//   node updateMenu.js --restore  puts back the copy saved by the last --apply
// Dishes that are not on the printed menu, and repeated copies of a dish, are hidden, never deleted.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const crypto = require('crypto');
const fs = require('fs');
const mongoose = require('mongoose');
const Category = require('./models/Category');
const MenuItem = require('./models/MenuItem');
const MENU = require('./content/foodMenu');

// The grey "Photo coming soon" picture. Dishes using it are shown without a photo instead.
const PLACEHOLDER_MD5 = '95cbf797043e84074286f76bea86f064';
const BACKUPS = 'menubackups';

const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const filePath = (url) => path.join(__dirname, String(url || ''));
const isPlaceholder = (url) => {
    if (!String(url || '').startsWith('/uploads/')) return false;
    try { return crypto.createHash('md5').update(fs.readFileSync(filePath(url))).digest('hex') === PLACEHOLDER_MD5; } catch { return false; }
};

async function restore(db) {
    const last = await db.collection(BACKUPS).find().sort({ at: -1 }).limit(1).next();
    if (!last) throw new Error('There is no saved menu to restore.');
    for (const [Model, docs, created] of [[Category, last.categories, last.createdCategories], [MenuItem, last.items, last.createdItems]]) {
        for (const d of docs) await Model.collection.replaceOne({ _id: d._id }, d, { upsert: true });
        if (created && created.length) await Model.collection.deleteMany({ _id: { $in: created } });
    }
    await db.collection(BACKUPS).deleteOne({ _id: last._id });
    console.log(`Restored the menu saved on ${last.at.toISOString()}: ${last.items.length} dishes.`);
}

async function update(db, apply) {
    const categories = await Category.collection.find().toArray();
    const items = await MenuItem.collection.find().toArray();
    const createdCategories = [];
    const createdItems = [];
    const used = new Set();
    const lines = [];
    let backupId = null;
    if (apply) {
        const r = await db.collection(BACKUPS).insertOne({ at: new Date(), categories, items, createdCategories, createdItems });
        backupId = r.insertedId;
    }
    const noteCreated = () => db.collection(BACKUPS).updateOne({ _id: backupId }, { $set: { createdCategories, createdItems } });

    let order = 0;
    for (const [si, section] of MENU.entries()) {
        const matches = section.items.map(([name]) => {
            // Of repeated copies keep the one with a description, then the newest.
            const copies = items.filter((i) => key(i.name) === key(name) && !used.has(String(i._id)))
                .sort((a, b) => (b.description ? 1 : 0) - (a.description ? 1 : 0) || String(b._id).localeCompare(String(a._id)));
            const best = copies[0] || null;
            if (best) used.add(String(best._id));
            return best;
        });

        let cat = categories.find((c) => c.name === section.name) || categories.find((c) => section.was && c.name === section.was);
        if (!cat) {
            lines.push(`new section: ${section.name}`);
            cat = { _id: new mongoose.Types.ObjectId() };
            if (apply) {
                // Own copy of a dish photo, because deleting a section also deletes its picture file.
                const photo = matches.find((m) => m && m.picture && !isPlaceholder(m.picture) && fs.existsSync(filePath(m.picture)));
                let image = '';
                if (photo) {
                    image = `/uploads/section-${cat._id}${path.extname(photo.picture)}`;
                    fs.copyFileSync(filePath(photo.picture), filePath(image));
                }
                createdCategories.push(cat._id);
                await noteCreated();
                await Category.collection.insertOne({ _id: cat._id, name: section.name, image, order: si + 1, createdAt: new Date(), updatedAt: new Date() });
            }
        } else {
            if (cat.name !== section.name) lines.push(`section renamed: ${cat.name} -> ${section.name}`);
            if (apply) await Category.updateOne({ _id: cat._id }, { name: section.name, order: si + 1 });
        }

        for (const [n, [name, cost, description = '']] of section.items.entries()) {
            order += 1;
            const old = matches[n];
            const set = { name, cost, description, category: cat._id, isVeg: true, hidden: false, order };
            if (!old) {
                lines.push(`new dish: ${name} Rs ${cost}`);
                if (apply) {
                    const _id = new mongoose.Types.ObjectId();
                    createdItems.push(_id);
                    await noteCreated();
                    await MenuItem.create({ _id, ...set });
                }
                continue;
            }
            if (old.cost !== cost) lines.push(`price: ${name} Rs ${old.cost ?? '-'} -> Rs ${cost}`);
            if (isPlaceholder(old.picture)) set.picture = '';
            if (apply) await MenuItem.updateOne({ _id: old._id }, set);
        }
    }

    const extra = items.filter((i) => !used.has(String(i._id)) && !i.hidden);
    for (const i of extra) lines.push(`hidden: ${i.name.trim()}${i.cost ? ` (repeated, Rs ${i.cost})` : ' (no price)'}`);
    if (apply && extra.length) await MenuItem.updateMany({ _id: { $in: extra.map((i) => i._id) } }, { hidden: true });

    console.log(lines.join('\n') || 'No name, price or section changes.');
    console.log(`\n${order} dishes in ${MENU.length} sections, ${extra.length} hidden. ${apply ? 'Saved. Undo with: node updateMenu.js --restore' : 'Nothing changed yet. Run again with --apply.'}`);
}

(async () => {
    await mongoose.connect(process.env.MONGO_URI);
    const db = mongoose.connection.db;
    if (process.argv.includes('--restore')) await restore(db);
    else await update(db, process.argv.includes('--apply'));
    await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
