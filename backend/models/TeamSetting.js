const mongoose = require('mongoose');

// Single document: the secret key in the shared staff link. The owner can replace it (old link stops working).
const TeamSettingSchema = new mongoose.Schema({
    name: { type: String, default: 'team', unique: true },
    linkKey: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model('TeamSetting', TeamSettingSchema);
