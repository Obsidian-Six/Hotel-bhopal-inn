const mongoose = require('mongoose');
// Every email from an OTA (MakeMyTrip/Goibibo, Booking.com, Agoda, Airbnb) found in the hotel inbox.
const otaEmailSchema = new mongoose.Schema({
    messageId: { type: String, required: true, unique: true },
    uid: Number,
    platform: { type: String, default: 'Other' },      // MakeMyTrip | Booking.com | Agoda | Airbnb | Other
    kind: { type: String, default: 'unknown' },        // booking | modification | cancellation | review | message | other | unknown
    from: String,
    to: String,
    subject: String,
    date: Date,
    text: String,   // plain text, trimmed
    html: String,   // html, trimmed
    processed: { type: Boolean, default: false },
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    error: { type: String, default: '' }
}, { timestamps: true });
otaEmailSchema.index({ platform: 1, date: -1 });
otaEmailSchema.index({ processed: 1, date: 1 });
otaEmailSchema.index({ date: 1 });
module.exports = mongoose.model('OtaEmail', otaEmailSchema);
