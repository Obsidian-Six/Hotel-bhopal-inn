const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
    name: { type: String, required: true },
    image: { type: String, required: true },
    order: { type: Number, default: 9999 } // position on the menu, lowest first
}, { timestamps: true });

module.exports = mongoose.model('Category', categorySchema);
