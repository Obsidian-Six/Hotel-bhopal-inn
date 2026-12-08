// Staging test: OTA email import (bookings, cancellations, Booking.com details, reviews, duplicates, room map). Throwaway DB only.
const mongoose = require('mongoose');
const User = require('./models/User');
const Booking = require('./models/Booking');
const Room = require('./models/Room');
const RoomUnit = require('./models/RoomUnit');
const OtaEmail = require('./models/OtaEmail');
const MailLink = require('./models/MailLink');
const GuestReview = require('./models/GuestReview');
const B = 'http://localhost:8000/api';
const out = [];
const ok = (name, cond, extra = '') => out.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = n => new Date(Date.now() + n * 86400000 + 5.5 * 3600000); // IST-ish
const ymd = d => d.toISOString().slice(0, 10);
const mmtD = d => `${String(d.getUTCDate()).padStart(2, '0')} ${MON[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;
const longD = d => `${MONL[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
const bdcD = d => `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()]}, ${d.getUTCDate()} ${MONL[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const shortD = d => `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
let n = 0;
const mail = (platform, subject, html, minsAgo, text = '') => ({ messageId: `m${++n}@t`, platform, subject, html, text, from: platform, date: new Date(Date.now() - minsAgo * 60000) });
const mmtHtml = (name, id, ci, co, nights, status, room, pay = 'Paid Online') => `<div>Hotelier Voucher</div><div>PRIMARY GUEST DETAILS</div><div>${name}</div><td>CHECK-IN</td><td>CHECK-OUT</td><td>${mmtD(ci)}</td><td>10:30 AM</td><td>${mmtD(co)} (${nights} Night${nights > 1 ? 's' : ''})</td><td>10:30 AM</td><div>TOTAL NO. OF GUEST(S)</div><div>2 Adults</div><div>Booking ID</div><div>${id}</div><div>Booking Status</div><div>${status}</div><div>Payment Status</div><div>${pay}</div><div>Booked Via</div><div>MakeMyTrip</div><div>1 Room(s)</div><div>1 x ${room}</div><div>2 Adults</div><div>•</div><div>Room Only</div><div>Cancellation Policy</div><div>Payment</div><div>Property Gross Charges</div><div>&#8377; 1,861.5</div><div>Payable to Property</div><div>&#8377; 1,420.33</div>`;

(async () => {
    if (!/hotel-stg-mongo/.test(process.env.MONGO_URI || '')) { console.log('ABORT: not a staging database'); process.exit(1); }
    await mongoose.connect(process.env.MONGO_URI);
    await mongoose.connection.db.dropDatabase();
    await User.create({ firstName: 'Stg', lastName: 'Super', email: 'stg@test.local', password: 'StgPass#123', role: 'superadmin' });
    const DD = await Room.create({ category: 'Double Deluxe', title: 'Double Deluxe Room', description: 'x', details: { startingPrice: 1999 } });
    const BD = await Room.create({ category: 'Balcony Deluxe', title: 'Balcony Deluxe Room', description: 'x', details: { startingPrice: 2499 } });
    const SD = await Room.create({ category: 'Super Deluxe', title: 'Super Deluxe Room', description: 'x', details: { startingPrice: 2999 } });
    const u101 = await RoomUnit.create({ roomNumber: '101', category: DD._id, status: 'Available' });
    await MailLink.create({ email: 'x@test.local', enabled: false });
    const j = async (method, path, body, token) => {
        const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
        let d = null; try { d = await r.json(); } catch (e) {}
        return { s: r.status, d };
    };
    const T = (await j('POST', '/auth/super-admin-login', { email: 'stg@test.local', password: 'StgPass#123' })).d.token;

    // Hand-entered MMT booking (how staff work today) for a guest whose email also arrives
    await Booking.create({ guestDetails: { firstName: 'rahul', lastName: 'kumar', phone: '9199792110' }, roomCategory: DD._id, status: 'Confirmed', source: 'MakeMyTrip',
        checkInDate: day(3), checkOutDate: day(4), financials: { totalAmount: 1390, amountPaid: 0, balance: 1390 } });

    await Booking.create({ guestDetails: { firstName: 'Vipul       .', lastName: 'sharma', phone: '9111111111' }, roomCategory: DD._id, status: 'Checked-In', source: 'Walk-in',
        checkInDate: day(0), checkOutDate: day(1), financials: { totalAmount: 1426, amountPaid: 1426, balance: 0 } });
    await OtaEmail.insertMany([
        mail('Agoda', `Agoda Booking ID 2071489530 - CONFIRMED Hotel Country: India Check-in ${longD(day(0))} / Language_English`, '', 600,
            `Booking ID 2071489530 Reservation Information PREPAID Booking confirmation Customer First Name Vipul Customer Last Name Agrawal Country of Residence India Check-in ${longD(day(0))} Check-out ${longD(day(1))} Other Guests Room Type No. of Rooms Occupancy No. of Extra Bed Deluxe Room with Balcony 1 2 Adults 0 Net rate (incl. taxes & fees) INR 1,424.00 ${'x'.repeat(200)}`),
        mail('MakeMyTrip', 'New Booking Received for Hotel Bhopal Inn by Ten On Ten Stays on GoIbibo - GH70000000000009', mmtHtml('Late Read', 'GH70000000000009', day(-1), day(1), 2, 'Confirmed', 'Deluxe Standard Rooms'), 60 * 30),
        mail('MakeMyTrip', 'New Booking Received for Hotel Bhopal Inn by Ten On Ten Stays on MakeMyTrip - NH70000000000001', mmtHtml('Sabyasachi Banerjee', 'NH70000000000001', day(2), day(4), 2, 'Confirmed', 'Deluxe Room with Balcony'), 300),
        mail('MakeMyTrip', 'New Booking Received for Hotel Bhopal Inn by Ten On Ten Stays on MakeMyTrip - NH70000000000002', mmtHtml('Suzain Ahmad', 'NH70000000000002', day(5), day(6), 1, 'Confirmed', 'Deluxe Standard Rooms'), 290),
        mail('MakeMyTrip', 'Cancellation received for Booking ID : NH70000000000002', mmtHtml('Suzain Ahmad', 'NH70000000000002', day(5), day(6), 1, 'CANCELLED', 'Deluxe Standard Rooms'), 280),
        mail('MakeMyTrip', 'New Booking Received for Hotel Bhopal Inn by Ten On Ten Stays on MakeMyTrip - NH70000000000003', mmtHtml('Old Guest', 'NH70000000000003', day(-10), day(-9), 1, 'Confirmed', 'Deluxe Standard Rooms'), 270),
        mail('MakeMyTrip', 'New Booking Received for Hotel Bhopal Inn by Ten On Ten Stays on GoIbibo - GH70000000000004', mmtHtml('Rahul Kumar', 'GH70000000000004', day(3), day(4), 1, 'Confirmed', 'Deluxe Standard Rooms'), 265),
        mail('Agoda', `Agoda Booking ID 2064056182 - CONFIRMED Hotel Country: India Check-in ${longD(day(1))} / Language_English`, '',
            260, `Booking ID 2064056182 Reservation Information\nPREPAID Booking confirmation\nCustomer First Name Mahendra Customer Last Name Devnda Check-in ${longD(day(1))}\nCheck-out ${longD(day(2))} Other Guests\nRoom Type No. of Rooms Occupancy No. of Extra Bed Superior Deluxe Room 1 2\nAdults 0\nRate Plan name: MAP ()\nFrom - To Rates INR 1,837.76 Reference sell rate (incl.\ntaxes & fees) INR 2,683.80 Compensation\nNet rate (incl. taxes & fees)\nINR 1,837.76\n Booked and Payable by Agoda Company Pte, Ltd. ${'x'.repeat(200)}`),
        mail('Booking.com', `Booking.com - New booking! (5408824947, ${bdcD(day(6))})`, '', 250, `Booking confirmation — 5408824947 You just received a new booking from a Booking.com guest. Reservation without credit card details A guest booked a stay with you without the need to fill in credit card details, so payment will be arranged upon arrival. ${'x'.repeat(200)}`),
        mail('Booking.com', 'We received this message from Nivesh Yadav', '', 240, `Confirmation number: 5408824947 You have a new message from a guest Nivesh Yadav said: i'll be there at 1:30 Reply --> Reservation details Guest name: Nivesh Yadav Check-in: ${shortD(day(6))} Check-out: ${shortD(day(8))} Property name: Hotel Bhopal Inn by Ten On Ten Stays Booking number: 5408824947 Total guests: 2 Total rooms: 1 ${'x'.repeat(200)}`),
        mail('Booking.com', `Booking.com - New last-minute booking (5381233933, ${bdcD(day(0))})`, '', 235, `Booking confirmation — 5381233933 ${'x'.repeat(220)}`),
        mail('Booking.com', `Booking.com - Cancelled booking! (5381233933, ${bdcD(day(0))})`, '', 230, `Booking cancellation — 5381233933 ${'x'.repeat(220)}`),
        mail('Airbnb', 'A recent guest left a 1-star review', `<p>A RECENT GUEST RATED THEIR STAY 1 STAR</p><p>FEEDBACK FROM THEIR STAY</p><p>Luxury rooms at Bhopal Inn</p><p>${MON[day(-3).getUTCMonth()]} ${day(-3).getUTCDate()} – ${day(-2).getUTCDate()}, ${day(-2).getUTCFullYear()}</p><p>Issue reported</p><p>OVERALL RATING 1</p><p>Dirty room, stains on mattress, hairs on bed</p><p>WHAT TO WORK ON</p><p>Hair or pet hair</p><p>Read full review</p>`, 120),
        mail('Airbnb', 'Sanket left a 5-star review!', `<p>SANKET RATED THEIR STAY 5 STARS!</p><p>FEEDBACK FROM THEIR STAY</p><p>Luxury rooms at Bhopal Inn</p><p>Oct 9 – 10, 2026</p><p>OVERALL RATING 5</p><p>All ok</p><p>SPECIAL THANKS</p>`, 110),
        { ...mail('MakeMyTrip', 'Reference No. 2446 : Hotel Stay Issues', '', 60 * 24 * 30, `Dear Business Partner,This email is regarding booking ID: NH72029528221516.Upon investigation, we have received a stay issues complaint from the guest end. Issues that the guest is facing:1. Room with balcony was needed but not providedBooking ID: NH72029528221516PNR (vendor booking ID): 0191451590 (Room 1)Guest Name: Aman DubeyHotel Name: Hotel Bhopal Inn ${'x'.repeat(100)}`) },
        mail('MakeMyTrip', "Today's check-ins list at Hotel Hotel Bhopal Inn by Ten On Ten Stays from Go-MMT", '<p>list</p>', 50)
    ]);

    const p = await j('POST', '/mail/process', {}, T);
    ok('import ran', p.s === 200, JSON.stringify(p.d));
    const mmt1 = await Booking.findOne({ otaReferenceId: 'NH70000000000001' }).populate('roomCategory');
    ok('MMT booking imported, Confirmed', mmt1 && mmt1.status === 'Confirmed' && mmt1.source === 'MakeMyTrip');
    ok('MMT name + dates right', mmt1 && mmt1.guestDetails.firstName === 'Sabyasachi' && ymd(mmt1.checkOutDate) === ymd(day(4)), mmt1 && ymd(mmt1.checkInDate));
    ok('MMT prepaid, total = hotel gets', mmt1 && mmt1.otaImport.prepaid && mmt1.financials.totalAmount === 1420 && mmt1.financials.amountPaid === 0);
    ok('"Deluxe Room with Balcony" → Balcony Deluxe Room (guess)', mmt1 && mmt1.roomCategory.title === 'Balcony Deluxe Room' && !mmt1.otaImport.roomMapped);
    ok('phone placeholder', mmt1 && mmt1.guestDetails.phone === 'Not given');
    const mmt2 = await Booking.findOne({ otaReferenceId: 'NH70000000000002' });
    ok('MMT cancellation email cancels booking', mmt2 && mmt2.status === 'Cancelled');
    ok('past booking not imported', !(await Booking.findOne({ otaReferenceId: 'NH70000000000003' })));
    const hand = await Booking.findOne({ 'guestDetails.firstName': 'rahul' });
    ok('Goibibo email linked to hand-entered booking (no duplicate)', hand.otaReferenceId === 'GH70000000000004' && (await Booking.countDocuments({ 'guestDetails.firstName': /^rahul$/i })) === 1);
    const ag = await Booking.findOne({ otaReferenceId: '2064056182' });
    ok('Agoda prepaid imported', ag && ag.otaImport.prepaid && ag.guestDetails.lastName === 'Devnda' && ag.financials.totalAmount === 1838, ag && String(ag.financials.totalAmount));
    const bk = await Booking.findOne({ otaReferenceId: '5408824947' });
    ok('Booking.com booking filled from guest message', bk && bk.guestDetails.firstName === 'Nivesh' && ymd(bk.checkOutDate) === ymd(day(8)) && !bk.otaImport.needsDetails, bk && `${bk.guestDetails.firstName} ${ymd(bk.checkOutDate)}`);
    ok('Booking.com pay at hotel, not prepaid', bk && !bk.otaImport.prepaid && /Pay at hotel/.test(bk.otaImport.paymentNote));
    const bl = await Booking.findOne({ otaReferenceId: '5381233933' });
    ok('Booking.com last-minute then cancelled', bl && bl.status === 'Cancelled');
    const neg = await GuestReview.findOne({ platform: 'Airbnb', rating: 1 });
    ok('Airbnb 1-star → open red flag', neg && neg.negative && neg.status === 'Open', neg && neg.status);
    const pos = await GuestReview.findOne({ platform: 'Airbnb', rating: 5 });
    ok('Airbnb 5-star saved, not flagged', pos && !pos.negative);
    const cmp = await GuestReview.findOne({ platform: 'MakeMyTrip' });
    ok('old MMT complaint saved as negative but closed (older than 7 days)', cmp && cmp.negative && cmp.status === 'Closed' && cmp.complaint);
    ok('emails marked processed', (await OtaEmail.countDocuments({ processed: true })) === 16);
    const vip = await Booking.find({ 'guestDetails.firstName': /vipul/i });
    ok('Agoda guest typed in as Walk-in → linked, not duplicated', vip.length === 1 && vip[0].otaReferenceId === '2071489530', String(vip.length));
    ok('stay already started, email read late → not imported', !(await Booking.findOne({ otaReferenceId: 'GH70000000000009' })));
    // An earlier wrong import of a started stay gets cancelled when everything is re-read
    const wrong = await Booking.create({ guestDetails: { firstName: 'Old', lastName: 'Import', phone: 'Not given' }, roomCategory: DD._id, status: 'Confirmed', source: 'Goibibo',
        otaReferenceId: 'GH70000000000009', checkInDate: day(-1), checkOutDate: day(1), financials: { totalAmount: 1000, balance: 1000 }, otaImport: { importedAt: new Date(), prepaid: true } });
    await j('POST', '/mail/process', { all: true }, T);
    ok('re-read all: earlier import of a started stay cancelled', (await Booking.findById(wrong._id)).status === 'Cancelled');
    ok('re-read all: no new duplicates', (await Booking.countDocuments({ otaReferenceId: 'NH70000000000001' })) === 1 && (await GuestReview.countDocuments()) === 3);
    const p2 = await j('POST', '/mail/process', {}, T);
    ok('running again imports nothing new', p2.s === 200 && Object.keys(p2.d).length === 0, JSON.stringify(p2.d));

    // Staff try to type the MMT guest in by hand → warned
    const dupBody = { guestDetails: { firstName: 'Sabyasachi', lastName: 'B', phone: '9000000001' }, roomCategory: BD._id, checkInDate: ymd(day(2)), checkOutDate: ymd(day(4)),
        source: 'MakeMyTrip', otaPlatform: 'MakeMyTrip', financials: { totalAmount: 1420 } };
    const d1 = await j('POST', '/bookings/walk-in', dupBody, T);
    ok('hand entry of imported OTA guest → warning (409)', d1.s === 409 && d1.d.otaDuplicate, String(d1.s));
    const d2 = await j('POST', '/bookings/walk-in', { ...dupBody, force: true }, T);
    ok('…unless staff confirm', d2.s === 201 || d2.s === 200, String(d2.s));
    if (d2.d && d2.d._id) await Booking.deleteOne({ _id: d2.d._id });

    // Room map: confirm "Superior Deluxe Room" = Super Deluxe → upcoming Agoda booking moves
    const rm = await j('GET', '/mail/room-map', null, T);
    ok('room map lists OTA room names', rm.s === 200 && rm.d.map.some(m => m.text === 'superior deluxe room'), String(rm.d && rm.d.map.length));
    const put = await j('PUT', '/mail/room-map', { text: 'Superior Deluxe Room', category: String(SD._id) }, T);
    const ag2 = await Booking.findById(ag._id);
    ok('room map saved + booking moved', put.s === 200 && String(ag2.roomCategory) === String(SD._id) && ag2.otaImport.roomMapped);

    // Check-in needs the guest phone when the OTA did not give it
    const nb = await Booking.findOne({ otaReferenceId: 'NH70000000000001' });
    const c1 = await j('POST', `/bookings/${nb._id}/check-in`, { roomUnit: String(u101._id), idProof: 'AADHAAR1' }, T);
    ok('check-in without phone refused', c1.s === 400);
    const c2 = await j('POST', `/bookings/${nb._id}/check-in`, { roomUnit: String(u101._id), idProof: 'AADHAAR1', phone: '9876543210' }, T);
    ok('check-in with phone works', c2.s === 200 && c2.d.guestDetails.phone === '9876543210' && c2.d.status === 'Checked-In');
    const pay = await j('POST', `/bookings/${nb._id}/collect-payment`, { amount: 1420, mode: 'OTA', staff: 'Stg' }, T);
    ok('OTA payment recorded → balance 0', pay.s === 200 && pay.d.financials.balance === 0);
    ok('mail routes need login', (await j('POST', '/mail/process', {})).s === 401);

    console.log(out.join('\n'));
    console.log(out.some(l => l.startsWith('FAIL')) ? 'RESULT: SOME TESTS FAILED' : 'RESULT: ALL PASSED');
    await mongoose.disconnect(); process.exit(0);
})().catch(e => { console.log(out.join('\n')); console.log('ERROR', e.stack); process.exit(1); });
