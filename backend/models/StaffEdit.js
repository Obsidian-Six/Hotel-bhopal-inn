const mongoose = require('mongoose');

// One line for every change staff made while they had temporary access, for the owner to check later.
const StaffEditSchema = new mongoose.Schema({
    at: { type: Date, default: Date.now, index: true },
    by: { type: String, default: '' },
    email: { type: String, default: '' },
    action: { type: String, required: true },   // e.g. 'Booking changed', 'Expense added'
    subject: { type: String, default: '' },     // guest name, or the ledger entry's category
    day: { type: String, default: '' },         // hotel day of the booking / entry
    details: { type: String, default: '' },     // encrypted: old value → new value
    booking: { type: mongoose.Schema.Types.ObjectId, default: null },
    transaction: { type: mongoose.Schema.Types.ObjectId, default: null }
});

module.exports = mongoose.model('StaffEdit', StaffEditSchema);
