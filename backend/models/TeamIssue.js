const mongoose = require('mongoose');

// A problem reported from the staff link (maintenance, water, room...). Anyone can mark it fixed.
const TeamIssueSchema = new mongoose.Schema({
    clientId: { type: String, required: true, unique: true },
    category: { type: String, required: true },
    date: { type: String, required: true, index: true },
    byName: { type: String, required: true },
    type: { type: String, required: true },
    room: String,
    place: String,
    details: String,
    urgent: { type: Boolean, default: false },
    photos: [String],
    filledAt: { type: Date, required: true },
    status: { type: String, enum: ['open', 'fixed'], default: 'open', index: true },
    fixedAt: Date,
    fixedBy: String,
    fixNote: String,
    fixPhotos: [String]
}, { timestamps: true });

module.exports = mongoose.model('TeamIssue', TeamIssueSchema);
