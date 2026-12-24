const express = require('express');
const router = express.Router();
const { protect, admin } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const Category = require('../models/Category');
const MenuItem = require('../models/MenuItem');
const Special = require('../models/Special');
const fs = require('fs');

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});

const upload = multer({ storage });

// Categories
router.get('/categories', async (req, res) => {
    try {
        const categories = await Category.find().sort({ order: 1, _id: 1 });
        res.json(categories);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

const { optimizeImage } = require('../utils/imageOptimizer');

router.post('/categories', protect, admin, upload.single('image'), async (req, res) => {
    if (req.file) await optimizeImage(req.file.path);
    const category = new Category({
        name: req.body.name,
        image: `/uploads/${req.file.filename}`
    });
    try {
        const saved = await category.save();
        res.status(201).json(saved);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

router.delete('/categories/:id', protect, admin, async (req, res) => {
    try {
        const cat = await Category.findById(req.params.id);
        if (cat && fs.existsSync(path.join(__dirname, '..', cat.image))) {
            fs.unlinkSync(path.join(__dirname, '..', cat.image));
        }
        await MenuItem.deleteMany({ category: req.params.id });
        await Category.findByIdAndDelete(req.params.id);
        res.json({ message: 'Category and its items deleted' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Items
// Hidden dishes are left out unless ?all=1 (the admin's menu page).
router.get('/items', async (req, res) => {
    try {
        const items = await MenuItem.find(req.query.all === '1' ? {} : { hidden: { $ne: true } }).sort({ order: 1, _id: 1 }).populate('category');
        res.json(items);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.post('/items', protect, admin, upload.single('picture'), async (req, res) => {
    if (req.file) await optimizeImage(req.file.path);
    const item = new MenuItem({
        ...req.body,
        picture: `/uploads/${req.file.filename}`
    });
    try {
        const saved = await item.save();
        res.status(201).json(saved);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

router.put('/items/:id', protect, admin, upload.single('picture'), async (req, res) => {
    try {
        const update = { ...req.body };
        if (req.file) {
            await optimizeImage(req.file.path);
            update.picture = `/uploads/${req.file.filename}`;
        }
        const updated = await MenuItem.findByIdAndUpdate(req.params.id, update, { new: true });
        res.json(updated);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

router.delete('/items/:id', protect, admin, async (req, res) => {
    try {
        const item = await MenuItem.findById(req.params.id);
        if (item && item.picture && fs.existsSync(path.join(__dirname, '..', item.picture))) {
            fs.unlinkSync(path.join(__dirname, '..', item.picture));
        }
        await MenuItem.findByIdAndDelete(req.params.id);
        res.json({ message: 'Item deleted' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Specials
router.get('/specials', async (req, res) => {
    try {
        const specials = await Special.find();
        res.json(specials);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

router.post('/specials', protect, admin, upload.single('image'), async (req, res) => {
    try {
        let items = [];
        if (req.body.items) {
            try { items = JSON.parse(req.body.items); } catch(e) {}
        }
        const special = new Special({
            heading: req.body.heading,
            image: `/uploads/${req.file.filename}`,
            items: items
        });
        const saved = await special.save();
        res.status(201).json(saved);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

router.put('/specials/:id', protect, admin, upload.single('image'), async (req, res) => {
    try {
        const update = { heading: req.body.heading };
        if (req.file) {
            update.image = `/uploads/${req.file.filename}`;
        }
        if (req.body.items) {
            try { update.items = JSON.parse(req.body.items); } catch(e) {}
        }
        const updated = await Special.findByIdAndUpdate(req.params.id, update, { new: true });
        res.json(updated);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

router.delete('/specials/:id', protect, admin, async (req, res) => {
    try {
        const special = await Special.findById(req.params.id);
        if (special && fs.existsSync(path.join(__dirname, '..', special.image))) {
            fs.unlinkSync(path.join(__dirname, '..', special.image));
        }
        await Special.findByIdAndDelete(req.params.id);
        res.json({ message: 'Special deleted' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Special Items
router.post('/specials/:id/items', protect, admin, upload.single('picture'), async (req, res) => {
    try {
        const special = await Special.findById(req.params.id);
        if (!special) return res.status(404).json({ message: 'Special not found' });
        
        const newItem = {
            name: req.body.name,
            description: req.body.description,
            isVeg: req.body.isVeg === 'true',
            quantity: req.body.quantity,
            price: req.body.price,
            picture: req.file ? `/uploads/${req.file.filename}` : ''
        };
        
        special.items.push(newItem);
        await special.save();
        res.json(special);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

router.delete('/specials/:specialId/items/:itemId', protect, admin, async (req, res) => {
    try {
        const special = await Special.findById(req.params.specialId);
        if (!special) return res.status(404).json({ message: 'Special not found' });
        
        const item = special.items.id(req.params.itemId);
        if (item && item.picture && fs.existsSync(path.join(__dirname, '..', item.picture))) {
            fs.unlinkSync(path.join(__dirname, '..', item.picture));
        }
        
        special.items = special.items.filter(i => i._id.toString() !== req.params.itemId);
        await special.save();
        res.json(special);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;
