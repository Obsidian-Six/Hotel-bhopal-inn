const mongoose = require('mongoose');

// A food order a staying guest places from the website menu (or the room QR code).
// It waits here as "New" until the front desk accepts it. Accepting puts it on the
// guest's room bill as a normal Food Bill line with a KOT number (see utils/foodOrder.js),
// so it shows up everywhere staff-entered food orders do.
const RoomServiceOrderSchema = new mongoose.Schema({
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null }, // empty until the order is matched to a checked-in guest
    roomUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'RoomUnit', default: null },
    roomNumber: { type: String, required: true },
    guestName: { type: String, default: '' }, // as the guest typed it
    phone: { type: String, default: '' }, // 10-digit mobile the guest typed
    items: [{
        ref: { type: String, default: '' }, // menu item id, or special:<specialId>:<itemId>
        name: String,
        qty: Number,
        rate: Number,
        isVeg: { type: Boolean, default: true }
    }],
    amount: { type: Number, default: 0 },
    notes: { type: String, default: '' },
    via: { type: String, enum: ['Website', 'Room QR'], default: 'Website' },
    status: { type: String, enum: ['New', 'Accepted', 'Rejected'], default: 'New', index: true },
    billed: { type: Boolean, default: true }, // false = accepted for the kitchen before staff entered the check-in, still to go on a room bill
    kotNo: { type: String, default: '' },
    rejectReason: { type: String, default: '' },
    handledBy: { type: String, default: '' },
    handledAt: { type: Date },
    // Secret the guest's browser keeps to check the order status without logging in
    trackToken: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model('RoomServiceOrder', RoomServiceOrderSchema);
