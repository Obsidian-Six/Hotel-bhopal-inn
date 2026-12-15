const mongoose = require('mongoose');

// Smart pricing: the website's room price for each night follows the lowest price the
// booking platforms show for the hotel, adjusted for how full the hotel is.

// One row only (key "main"): the owner's rules.
const PricingSettingsSchema = new mongoose.Schema({
    key: { type: String, default: 'main', unique: true },
    enabled: { type: Boolean, default: false },
    // Beat the lowest platform price by this many rupees per night.
    beatBy: { type: Number, default: 100 },
    // At or above this % booked, the price never goes below the standard rate.
    busyAt: { type: Number, default: 60 },
    // Never sell below this, per room type (rupees per night, taxes included). Missing = 70% of the standard rate.
    floors: [{ roomCategory: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' }, price: Number, _id: false }],
    // Crossed-out "MRP" shown next to the price: this % above the selling price, rounded up to ₹100. 0 hides it.
    mrpMarkup: { type: Number, default: 50 },
    // Google Hotels listing of the hotel (from the SerpApi Google Hotels search).
    propertyToken: { type: String, default: '' },
    propertyName: { type: String, default: '' },
    // SerpApi key saved from the admin (encrypted). SERPAPI_KEY in .env wins.
    apiKeyEnc: { type: String, default: '' },
    // How many nights ahead to read each platform one by one (one search per night), and how far the
    // one-search price calendar covers after that.
    detailDays: { type: Number, default: 14 },
    calendarDays: { type: Number, default: 90 },
    lastRun: {
        at: Date,
        ok: Boolean,
        searches: Number,
        nights: Number,
        message: String,
    },
    updatedBy: { type: String, default: '' },
}, { timestamps: true });

// The lowest platform price found for one night (one-night stay, 2 adults, taxes included).
const MarketRateSchema = new mongoose.Schema({
    date: { type: String, required: true, unique: true }, // YYYY-MM-DD (India)
    lowest: { type: Number, default: null },
    lowestSource: { type: String, default: '' },
    sources: [{ name: String, price: Number, _id: false }],
    via: { type: String, enum: ['platforms', 'calendar', 'manual'], default: 'platforms' },
    fetchedAt: { type: Date, default: Date.now },
    by: { type: String, default: '' },
}, { timestamps: true });

module.exports = {
    PricingSettings: mongoose.model('PricingSettings', PricingSettingsSchema),
    MarketRate: mongoose.model('MarketRate', MarketRateSchema),
};
