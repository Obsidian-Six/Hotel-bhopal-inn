const mongoose = require('mongoose');

// Website visitor counts: one number per day, kind and key. Totals only, so nothing here identifies a visitor.
const siteStatSchema = new mongoose.Schema({
    day: { type: String, required: true },   // YYYY-MM-DD, India time
    kind: { type: String, required: true },  // 'event' | 'source' | 'page' | 'landing'
    key: { type: String, required: true },
    n: { type: Number, default: 0 }
});

siteStatSchema.index({ day: 1, kind: 1, key: 1 }, { unique: true });

module.exports = mongoose.model('SiteStat', siteStatSchema);
