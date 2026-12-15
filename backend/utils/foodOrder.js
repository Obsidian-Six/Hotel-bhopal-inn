const Booking = require('../models/Booking');
const Transaction = require('../models/Transaction');
const { encrypt } = require('./crypto');

const PAY_MODES = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Online'];

// Clean the item lines of a food order: name, whole qty, rate in rupees (2 decimals).
const cleanItems = (raw) => (Array.isArray(raw) ? raw : []).map(i => ({
    name: String(i.name || '').trim().slice(0, 80),
    qty: Math.round(Number(i.qty) || 0),
    rate: Math.round((Number(i.rate) || 0) * 100) / 100
})).filter(i => i.name && i.qty > 0 && i.rate >= 0);

const orderTotal = (items) => Math.round(items.reduce((s, i) => s + i.qty * i.rate, 0) * 100) / 100;

// KOT number: running count for today across all guests, e.g. KOT-1511-04
const nextKotNo = async (now = new Date()) => {
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const agg = await Booking.aggregate([
        { $unwind: '$financials.extraCharges' },
        { $match: { 'financials.extraCharges.kotNo': { $nin: ['', null] }, 'financials.extraCharges.date': { $gte: dayStart, $lte: dayEnd } } },
        { $count: 'n' }
    ]);
    const seq = ((agg[0] && agg[0].n) || 0) + 1;
    return `KOT-${String(now.getDate()).padStart(2, '0')}${String(now.getMonth() + 1).padStart(2, '0')}-${String(seq).padStart(2, '0')}`;
};

// Puts one food order on a guest's room bill: an itemised F&B line with a KOT number.
// If paidNowMode is given, the guest paid on the spot: a payment entry + F&B income is recorded too.
// Used by the front desk Food Bill and by room service orders from the website / room QR code.
// Throws an Error with .status = 400 for bad input.
const addFoodOrderToBooking = async (booking, { items: rawItems, notes = '', paidNowMode = '', staffName = 'FrontDesk', io = null }) => {
    const fail = (m) => { const e = new Error(m); e.status = 400; throw e; };
    if (booking.status === 'Cancelled') fail('This booking is cancelled');

    const items = cleanItems(rawItems);
    if (!items.length) fail('Add at least one food item');
    if (items.length > 60) fail('Too many items in one order');
    const amount = orderTotal(items);
    if (amount <= 0) fail('Order total must be more than ₹0');

    const cleanNotes = String(notes || '').trim().slice(0, 200);
    const paidNow = PAY_MODES.includes(paidNowMode) ? paidNowMode : '';
    const now = new Date();
    const kotNo = await nextKotNo(now);

    const itemsText = items.map(i => `${i.name} x${i.qty}`).join(', ');
    booking.financials.extraCharges.push({
        description: `Food Bill ${kotNo}: ${itemsText}`.slice(0, 500),
        amount,
        source: 'F&B',
        date: now,
        items,
        kotNo,
        notes: cleanNotes,
        paidMode: paidNow,
        staff: staffName
    });
    booking.financials.totalAmount = (booking.financials.totalAmount || 0) + amount;

    let payEntry = null;
    if (paidNow) {
        booking.financials.paymentHistory.push({ amount, mode: paidNow, staff: staffName, note: `Food bill ${kotNo} paid`, timestamp: now });
        payEntry = booking.financials.paymentHistory[booking.financials.paymentHistory.length - 1];
        booking.financials.amountPaid = (booking.financials.amountPaid || 0) + amount;
    }
    booking.financials.balance = (booking.financials.totalAmount || 0) - (booking.financials.amountPaid || 0);
    await booking.save();

    if (payEntry) {
        await new Transaction({
            type: 'Income',
            category: 'F&B',
            amount: encrypt(String(amount)),
            description: encrypt(`Food Bill ${kotNo} (${paidNow}) - ${booking.guestDetails?.firstName || ''} ${booking.guestDetails?.lastName || ''} - Ref #${booking._id.toString().slice(-8)}`),
            paymentMode: paidNow,
            recordedBy: staffName,
            approved: true,
            date: now,
            booking: booking._id,
            paymentId: payEntry._id
        }).save();
    }

    if (io) {
        io.emit('booking_updated', { type: 'charge', bookingId: booking._id });
        if (payEntry) io.emit('finance_updated', { bookingId: booking._id });
    }
    return { kotNo, amount, items };
};

module.exports = { addFoodOrderToBooking, cleanItems, orderTotal, PAY_MODES };
