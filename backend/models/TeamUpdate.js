const mongoose = require('mongoose');

// One update sent from the shared staff link (by section, not by login): room status, supervisor round,
// front desk update, end-of-shift daily paper, food bill, food day close.
const TeamUpdateSchema = new mongoose.Schema({
    clientId: { type: String, required: true, unique: true },
    category: { type: String, required: true },   // fd_am, fd_pm, supervisor, housekeeping, kitchen
    kind: { type: String, required: true },       // rooms, round, desk, sheet, food_bill, food_close
    date: { type: String, required: true, index: true }, // YYYY-MM-DD (India date)
    byName: { type: String, required: true },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    photos: [String],
    filledAt: { type: Date, required: true },     // when the person pressed Send (phone time, may be offline)
    kotNo: String,                                // food bill added to a guest's room bill
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' }
}, { timestamps: true });

module.exports = mongoose.model('TeamUpdate', TeamUpdateSchema);
