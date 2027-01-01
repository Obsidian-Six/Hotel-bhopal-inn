const mongoose = require('mongoose');

// A short period in which the staff admin login may correct old bookings, payments and expenses.
// It ends by itself at endsAt; the owner can also stop it early (stoppedAt).
const StaffAccessSchema = new mongoose.Schema({
    key: { type: String, unique: true, sparse: true }, // set only on a grant made by the software itself
    fromDay: { type: String, required: true },         // 'YYYY-MM-DD', first hotel day that may be changed
    toDay: { type: String, required: true },           // last hotel day that may be changed
    startsAt: { type: Date, default: Date.now },
    endsAt: { type: Date, required: true },
    stoppedAt: { type: Date, default: null },
    grantedBy: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('StaffAccess', StaffAccessSchema);
