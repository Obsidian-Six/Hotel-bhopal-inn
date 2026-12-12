const mongoose = require('mongoose');

// One payment (or refund) the hotel's Paytm account received, saved from the
// Paytm API, the Paytm webhook, or a Paytm report uploaded by the owner.
// The Paytm cross-check compares these with the UPI/Card payments staff
// recorded in the CRM.
const PaytmPaymentSchema = new mongoose.Schema({
    txnId: { type: String, required: true, unique: true }, // Paytm transaction id (or a stable key built from the report row)
    orderId: { type: String, default: '' },
    amount: { type: Number, required: true },
    paidAt: { type: Date, required: true, index: true },
    kind: { type: String, enum: ['Payment', 'Refund', 'Chargeback'], default: 'Payment' },
    payMode: { type: String, default: '' },      // UPI, CC, DC, PPI, NB ...
    rrn: { type: String, default: '' },          // UPI / bank reference
    payerName: { type: String, default: '' },    // only when Paytm gives it (reports sometimes do)
    payerVpa: { type: String, default: '' },
    source: { type: String, enum: ['api', 'webhook', 'report', 'email'], default: 'api' },
    // Set by the owner when they link this payment to a CRM entry by hand
    manualLink: {
        ref: { type: String, default: '' },      // CRM entry key, e.g. "bp:<paymentId>"
        by: { type: String, default: '' },
        at: { type: Date }
    }
}, { timestamps: true });

module.exports = mongoose.model('PaytmPayment', PaytmPaymentSchema);
