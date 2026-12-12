const mongoose = require('mongoose');

// The owner's "checked" mark on a Paytm cross-check red flag, with a note.
// key is the flag's stable key (see utils/paytmReconcile.js).
const PaytmCheckSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    note: { type: String, default: '' },
    by: { type: String, default: '' },
    at: { type: Date, default: Date.now }
});

// Last sync state (one document, key "sync")
const PaytmStateSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    lastSyncAt: Date,
    lastSyncOk: Boolean,
    coveredTo: Date,       // Paytm data is complete up to this time (end of the latest successful pull)
    lastError: { type: String, default: '' },
    lastAdded: { type: Number, default: 0 },
    // key "creds": Paytm keys saved from the admin (Merchant Key encrypted)
    mid: { type: String, default: '' },
    keyEnc: { type: String, default: '' },
    by: { type: String, default: '' },
    at: Date
});

module.exports = {
    PaytmCheck: mongoose.model('PaytmCheck', PaytmCheckSchema),
    PaytmState: mongoose.model('PaytmState', PaytmStateSchema)
};
