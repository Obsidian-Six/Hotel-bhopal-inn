const mongoose = require('mongoose');

const enquirySchema = new mongoose.Schema({
    fullName: { type: String, required: true },
    mobileNumber: { type: String, required: true },
    emailAddress: { type: String }, // optional: the website celebrations form asks only for name and mobile
    eventType: { type: String, required: true },
    preferredDate: { type: Date, required: true },
    noOfGuests: { type: Number, required: true },
    mealRequirement: { type: String, default: 'Veg Only' },
    specialRequirements: { type: String },
    status: { type: String, default: 'Pending' }
}, { timestamps: true });

module.exports = mongoose.model('Enquiry', enquirySchema);
