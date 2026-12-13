const mongoose = require('mongoose');
// Guest reviews (MakeMyTrip, Booking.com, Agoda, Airbnb, Google, other). Negative ones get a red flag + action tracker.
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
    complaint: { type: Boolean, default: false },
    needsCheck: { type: Boolean, default: false },  // review notice with no score or text: staff open the platform and decide
    link: { type: String, default: '' },            // where to read / reply (e.g. Google Maps review page)   // OTA complaint ticket (e.g. MMT "Hotel Stay Issues")
    stayDates: { type: String, default: '' },
    manual: { type: Boolean, default: false },
    addedBy: { type: String, default: '' }
}, { timestamps: true });
guestReviewSchema.index({ negative: 1, status: 1, reviewDate: -1 });
guestReviewSchema.index({ platform: 1, otaRef: 1, guestName: 1, rating: 1 });
module.exports = mongoose.model('GuestReview', guestReviewSchema);
