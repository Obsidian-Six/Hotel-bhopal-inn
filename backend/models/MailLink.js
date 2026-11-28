const mongoose = require('mongoose');
// The hotel inbox the software reads for OTA bookings and reviews (one record).
// appPassword is a Google App Password, stored encrypted and never sent back to the browser.
const mailLinkSchema = new mongoose.Schema({
    email: { type: String, default: '' },
    appPassword: { type: String, default: '' }, // encrypted
    enabled: { type: Boolean, default: false },
    lastCheckAt: { type: Date },
    lastOkAt: { type: Date },
    lastError: { type: String, default: '' },
    lastSeenUid: { type: Number, default: 0 },
    uidValidity: { type: String, default: '' },
    backfillDone: { type: Boolean, default: false },
    // OTA room name (lower case) → hotel room type
    roomMap: [{ text: String, category: { type: mongoose.Schema.Types.ObjectId, ref: 'Room' } }]
}, { timestamps: true });
module.exports = mongoose.model('MailLink', mailLinkSchema);
