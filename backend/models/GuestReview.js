const mongoose = require('mongoose');
// OTA guest reviews (MakeMyTrip, Booking.com, Agoda, Airbnb, Google, other). Negative ones get a red flag + action tracker.
const guestReviewSchema = new mongoose.Schema({
    platform: { type: String, default: 'Other' },
    otaRef: { type: String, default: '' },
    guestName: { type: String, default: '' },
    rating: { type: Number, default: null },
    outOf: { type: Number, default: 5 },
    title: { type: String, default: '' },
    text: { type: String, default: '' },
    reviewDate: { type: Date, default: Date.now },
    negative: { type: Boolean, default: false },
    flags: [String],                       // why it was flagged (low score, keywords)
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
    status: { type: String, default: 'Open' }, // Open | Called | Fixing | Replied | Closed
    actions: [{ step: String, note: String, by: String, at: { type: Date, default: Date.now } }],
    dueAt: { type: Date },
    sourceEmail: { type: mongoose.Schema.Types.ObjectId, ref: 'OtaEmail', default: null },
    complaint: { type: Boolean, default: false },   // OTA complaint ticket (e.g. MMT "Hotel Stay Issues")
    stayDates: { type: String, default: '' },
    manual: { type: Boolean, default: false },
    addedBy: { type: String, default: '' },
    // Staff responsibility (Super Admin only): which room/stay, what went wrong, who was on duty, penalty
    room: { type: String, default: '' },
    stayFrom: { type: String, default: '' },   // YYYY-MM-DD check-in
    stayTo: { type: String, default: '' },     // YYYY-MM-DD check-out
    categories: [String],                      // Cleaning / bedsheet, Service, Water, Food, Maintenance, Other
    trace: [{ date: String, at: String, by: String, role: String, what: String, room: Boolean, photos: Number }],
    tracedAt: { type: Date, default: null },
    traceNote: { type: String, default: '' },
    responsible: [{
        role: String,          // housekeeping | supervisor | front_desk
        name: String,          // person's name as written on the daily paper / update
        why: String,           // the rule + the paper it came from
        penalty: { type: Number, default: 0 },   // ₹ (0 = warning)
        status: { type: String, default: 'Proposed' }, // Proposed | Applied | Waived
        note: { type: String, default: '' },
        decidedBy: { type: String, default: '' },
        decidedAt: { type: Date, default: null }
    }]
}, { timestamps: true });
guestReviewSchema.index({ negative: 1, status: 1, reviewDate: -1 });
guestReviewSchema.index({ 'responsible.name': 1 });
guestReviewSchema.index({ platform: 1, otaRef: 1, guestName: 1, rating: 1 });
module.exports = mongoose.model('GuestReview', guestReviewSchema);
