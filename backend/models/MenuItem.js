const mongoose = require('mongoose');

const menuItemSchema = new mongoose.Schema({
    name: { type: String, required: true },
    picture: { type: String, default: '' },
    description: { type: String },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    isVeg: { type: Boolean, default: true },
    quantity: { type: String },
    cost: { type: Number },
    hidden: { type: Boolean, default: false }, // off the menu for now: guests and staff can't order it
    order: { type: Number, default: 9999 } // position on the menu, lowest first
}, { timestamps: true });

module.exports = mongoose.model('MenuItem', menuItemSchema);
