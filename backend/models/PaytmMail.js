const mongoose = require('mongoose');

// A Paytm report email read from the hotel inbox (so each one is imported once)
const PaytmMailSchema = new mongoose.Schema({
    messageId: { type: String, required: true, unique: true },
    from: { type: String, default: '' },
    subject: { type: String, default: '' },
    date: Date,
    files: [String],
    read: { type: Number, default: 0 },
    added: { type: Number, default: 0 },
    note: { type: String, default: '' }   // why nothing was imported, if so
}, { timestamps: true });

module.exports = mongoose.model('PaytmMail', PaytmMailSchema);
