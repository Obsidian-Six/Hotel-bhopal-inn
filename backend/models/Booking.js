const mongoose = require('mongoose');

const BookingSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    guestDetails: {
        title: { type: String, default: '' },
        firstName: { type: String, required: true },
        lastName: { type: String, required: true },
        phone: { type: String, required: true },
        email: { type: String },
        idProof: { type: String, default: '' },
        adults: { type: Number, default: 1 },
        children: { type: Number, default: 0 },
        specialRequests: { type: String, default: '' }
    },
    roomCategory: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Room',
        required: true
    },
    roomUnit: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'RoomUnit',
        default: null
    },
    checkInDate: {
        type: Date,
        required: true
    },
    checkOutDate: {
        type: Date,
        required: true
    },
    actualCheckInTime: { type: Date },
    actualCheckOutTime: { type: Date },
    status: {
        type: String,
        enum: ['Pending', 'Confirmed', 'Checked-In', 'Checked-Out', 'Cancelled'],
        default: 'Pending'
    },
    financials: {
        roomTariff: { type: Number, default: 0 },
        extraCharges: [{
            description: String,
            amount: Number,
            date: { type: Date, default: Date.now },
            source: { type: String, default: 'Other' },
            // Food bill orders (source 'F&B'): itemised lines + kitchen order ticket number
            items: [{ name: String, qty: Number, rate: Number }],
            kotNo: { type: String, default: '' },
            notes: { type: String, default: '' },
            paidMode: { type: String, default: '' }, // set when the guest paid for this order on the spot
            staff: { type: String, default: '' }
        }],
        totalAmount: { type: Number, default: 0 },
        amountPaid: { type: Number, default: 0 },
        balance: { type: Number, default: 0 },
        paymentHistory: [{
            amount: Number,
            mode: { type: String, enum: ['Cash', 'UPI', 'Card', 'Online', 'Online / UPI', 'Bank Transfer', 'OTA', 'Other'], default: 'Cash' },
            staff: { type: String, default: 'System' },
            note: { type: String, default: '' },
            timestamp: { type: Date, default: Date.now }
        }],
        paymentMode: { type: String, default: 'Pending' },
        // Website PhonePe orders: the amount is fixed by the server when the order starts,
        // and only credited once PhonePe confirms that exact order was paid in full.
        phonepeOrders: [{
            merchantOrderId: { type: String, default: '' },
            amount: { type: Number, default: 0 }, // rupees
            state: { type: String, default: 'PENDING' }, // PENDING | COMPLETED | FAILED
            credited: { type: Boolean, default: false },
            createdAt: { type: Date, default: Date.now }
        }]
    },
    source: {
        type: String,
        enum: ['Website', 'Walk-in', 'Booking.com', 'MakeMyTrip', 'Goibibo', 'Agoda', 'Expedia', 'Airbnb', 'OTA', 'Other', 'Offline'],
        default: 'Website'
    },
    otaPlatform: {
        type: String,
        default: ''
    },
    roomPlan: {
        type: String,
        enum: ['EP', 'CP', 'MAP', 'AP'],
        default: 'EP'
    },
    otaReferenceId: {
        type: String,
        default: ''
    },
    bookingType: {
        type: String,
        enum: ['Immediate', 'Advance', 'Walk-in', 'Online'],
        default: 'Walk-in'
    },
    numberOfRooms: {
        type: Number,
        default: 1
    },
    // Group booking: one booking per room, all sharing groupId. The group's
    // whole bill (total + payments) sits on the leader booking.
    groupId: { type: String, default: '', index: true },
    groupName: { type: String, default: '' },
    groupLeader: { type: Boolean, default: false },
    groupSize: { type: Number, default: 0 },
    voucherUrl: {
        type: String,
        default: ''
    },
    roomInspection: {
        inspected: { type: Boolean, default: false },
        inspectedBy: { type: String, default: '' },
        issueFound: { type: Boolean, default: false },
        issueDescription: { type: String, default: '' },
        damageCharge: { type: Number, default: 0 },
        remarks: { type: String, default: '' },
        inspectedAt: { type: Date },
        pending: { type: Boolean, default: false } // auto checkout: inspection still to be filled
    },
    // Who edited the booking from the Edit screen (staff admin edits are limited to the last 2 days)
    editLog: [{ by: String, role: String, at: Date, changes: String }],
    // Filled when the booking came from an OTA email (MakeMyTrip/Goibibo, Booking.com, Agoda, Airbnb)
    otaImport: {
        email: { type: mongoose.Schema.Types.ObjectId, ref: 'OtaEmail' },
        prepaid: { type: Boolean, default: false },   // guest already paid the OTA: don't charge the guest for the room
        paymentNote: { type: String, default: '' },
        guestPaid: { type: Number, default: 0 },      // what the guest paid the OTA
        hotelGets: { type: Number, default: 0 },      // what the OTA pays the hotel
        roomTypeText: { type: String, default: '' },  // room name as the OTA wrote it
        roomMapped: { type: Boolean, default: false },
        needsDetails: { type: Boolean, default: false }, // Booking.com: details only in the extranet
        cancelRequested: { type: Boolean, default: false },
        hourly: { type: Boolean, default: false },
        linked: { type: Boolean, default: false },    // matched to a booking staff had typed in
        note: { type: String, default: '' },
        lastMessage: { type: String, default: '' },
        cancelledAt: { type: Date },
        importedAt: { type: Date }
    },
    // Booking.com no-show: guest never arrived, so the booking was closed as Cancelled and kept for records
    noShow: {
        marked: { type: Boolean, default: false },
        auto: { type: Boolean, default: false },   // closed by the automatic rule, not by staff
        by: { type: String, default: '' },
        at: { type: Date },
        previousStatus: { type: String, default: '' }
    },
    // Auto checkout (10 AM on checkout day; 9 PM for same-day stays)
    autoCheckedOut: { type: Boolean, default: false },
    checkoutOverdue: { type: Boolean, default: false }, // past checkout time but balance due, so not auto checked out
    // Room changes during the stay, with the reason
    roomMoves: [{
        fromUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'RoomUnit' },
        fromRoom: String,
        fromType: String,
        toUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'RoomUnit' },
        toRoom: String,
        toType: String,
        reason: String,
        details: String,
        oldRoomStatus: String,
        rateMode: { type: String, default: 'same' },
        oldRate: Number,
        newRate: Number,
        rateDiff: { type: Number, default: 0 },
        by: String,
        at: { type: Date, default: Date.now }
    }],
    // Website bookings: random key that lets the guest see their own confirmation page without signing in.
    publicToken: { type: String, default: '', select: false },
    // Set when the "New Booking Alert" email was sent, so it goes out only once.
    adminNotifiedAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('Booking', BookingSchema);
