// Demo copy only: fills an EMPTY database with made-up hotel data (guests, bookings, money, stock, OTA emails, reviews).
// Uses the same API routes the front desk uses, so every screen shows real-looking, connected numbers.
// Runs on start when the demo database is empty, and again every night at 4 AM India time (wipes and refills).
const mongoose = require('mongoose');
const User = require('../models/User');
const Room = require('../models/Room');
const RoomUnit = require('../models/RoomUnit');
const Booking = require('../models/Booking');
const OtaEmail = require('../models/OtaEmail');
const MailLink = require('../models/MailLink');
const Category = require('../models/Category');
const MenuItem = require('../models/MenuItem');

const DEMO_USERS = [
    { firstName: 'Demo', lastName: 'Owner', email: 'owner@demo.hotel', role: 'superadmin' },
    { firstName: 'Demo', lastName: 'Reception', email: 'frontdesk@demo.hotel', role: 'admin' }
];
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo@2026';

// Small fixed random generator so every reset looks alike
let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = a => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));

const FIRST = ['Rahul', 'Priya', 'Amit', 'Neha', 'Vikas', 'Pooja', 'Sandeep', 'Anjali', 'Rohit', 'Kavita', 'Manish', 'Sneha', 'Arjun', 'Divya', 'Karan', 'Ritu', 'Saurabh', 'Meera', 'Nitin', 'Swati', 'Deepak', 'Shweta', 'Gaurav', 'Payal', 'Harsh', 'Komal', 'Varun', 'Isha', 'Tarun', 'Nidhi', 'Ankit', 'Sakshi', 'Mohit', 'Riya', 'Abhishek', 'Simran'];
const LAST = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Patel', 'Jain', 'Yadav', 'Mishra', 'Tiwari', 'Agrawal', 'Chouhan', 'Rathore', 'Saxena', 'Dubey', 'Pandey', 'Malviya', 'Khan', 'Thakur', 'Soni', 'Joshi'];
const phone = () => `9${int(100000000, 999999999)}`;
const IST = n => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const D = ymd => { const [y, m, d] = ymd.split('-').map(Number); return { y, m: m - 1, d }; };
const mmtD = ymd => { const x = D(ymd); return `${String(x.d).padStart(2, '0')} ${MON[x.m]} '${String(x.y).slice(2)}`; };
const longD = ymd => { const x = D(ymd); return `${MONL[x.m]} ${x.d}, ${x.y}`; };
const shortD = ymd => { const x = D(ymd); return `${new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short' })} ${x.d} ${MON[x.m]} ${x.y}`; };
const bdcD = ymd => { const x = D(ymd); return `${new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long' })}, ${x.d} ${MONL[x.m]} ${x.y}`; };

async function seedDemo(port, log = console.log) {
    if (process.env.DEMO_MODE !== 'on') throw new Error('demo seed refused: DEMO_MODE is not on');
    if (!/demo/i.test(process.env.MONGO_URI || '')) throw new Error('demo seed refused: database name must contain "demo"');
    seed = 42;
    await mongoose.connection.db.dropDatabase();
    for (const u of DEMO_USERS) await User.create({ ...u, password: DEMO_PASSWORD, phone: '9000000000' });

    const B = `http://127.0.0.1:${port}/api`;
    const login = await fetch(`${B}/auth/super-admin-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: DEMO_USERS[0].email, password: DEMO_PASSWORD }) }).then(r => r.json());
    const T = login.token;
    const api = async (method, path, body) => {
        const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${T}` }, body: body ? JSON.stringify(body) : undefined });
        let d = null; try { d = await r.json(); } catch (e) { }
        if (r.status >= 400) log(`[demo] ${method} ${path} → ${r.status} ${d && d.message}`);
        return d;
    };

    // Rooms: borrow photos from the live hotel site (read-only), fall back to none
    let photos = {};
    try {
        const live = await fetch('https://api.hotelbhopalinn.com/api/rooms').then(r => r.json());
        for (const r of live || []) photos[(r.title || '').toLowerCase()] = (r.images || []).map(i => /^https?:/.test(i) ? i : `https://api.hotelbhopalinn.com${i.startsWith('/') ? '' : '/'}${i}`);
    } catch (e) { }
    const TYPES = [
        { title: 'Deluxe Room', category: 'Deluxe', price: 1499, units: ['101', '102', '103', '104', '105', '106'], bed: 'Queen Bed', photo: 'double deluxe room' },
        { title: 'Balcony Deluxe Room', category: 'Balcony Deluxe', price: 1999, units: ['201', '202', '203', '204', '205'], bed: 'King Bed', photo: 'balcony deluxe room' },
        { title: 'Super Deluxe Room', category: 'Super Deluxe', price: 2799, units: ['301', '302', '303', '304'], bed: 'King Bed', photo: 'super deluxe room' }
    ];
    const units = [];
    for (const t of TYPES) {
        t.doc = await Room.create({ category: t.category, title: t.title, description: `Sample ${t.title.toLowerCase()} for the demo hotel. AC, Wi-Fi, LED TV, hot water.`,
            images: photos[t.photo] || [], amenities: ['AC', 'Free Wi-Fi', 'LED TV', 'Hot Water', 'Room Service'],
            details: { noOfRooms: t.units.length, maxOccupancy: '2 Adults + 1 Child', bedType: t.bed, startingPrice: t.price, cutPrice: Math.round(t.price * 1.3), extraPersonCharge: 400 } });
        for (const n of t.units) units.push({ ...(await RoomUnit.create({ roomNumber: n, category: t.doc._id, status: 'Available' })).toObject(), type: t });
    }
    const free = () => RoomUnit.updateMany({}, { status: 'Available' });

    // Food menu
    const cats = {};
    for (const c of ['Breakfast', 'Main Course', 'Snacks', 'Beverages']) cats[c] = await Category.create({ name: c, image: 'https://placehold.co/400x300?text=' + encodeURIComponent(c) });
    const MENU = [['Aloo Paratha', 'Breakfast', 90], ['Poha', 'Breakfast', 60], ['Masala Dosa', 'Breakfast', 120], ['Paneer Butter Masala', 'Main Course', 220], ['Dal Tadka', 'Main Course', 150],
        ['Veg Thali', 'Main Course', 199], ['Jeera Rice', 'Main Course', 120], ['Butter Roti', 'Main Course', 20], ['Veg Sandwich', 'Snacks', 90], ['French Fries', 'Snacks', 110],
        ['Maggi', 'Snacks', 70], ['Masala Chai', 'Beverages', 30], ['Cold Coffee', 'Beverages', 110], ['Fresh Lime Soda', 'Beverages', 70]];
    for (const [name, c, cost] of MENU) await MenuItem.create({ name, category: cats[c]._id, cost, isVeg: true, picture: 'https://placehold.co/400x300?text=' + encodeURIComponent(name) });

    const guest = () => ({ firstName: pick(FIRST), lastName: pick(LAST), phone: phone(), adults: int(1, 3), children: rnd() < 0.2 ? 1 : 0 });
    const SOURCES = [['Walk-in', '', 'Cash'], ['Walk-in', '', 'UPI'], ['Walk-in', '', 'UPI'], ['MakeMyTrip', 'MakeMyTrip', 'OTA'], ['Goibibo', 'Goibibo', 'OTA'], ['Booking.com', 'Booking.com', 'UPI'], ['Agoda', 'Agoda', 'OTA'], ['Airbnb', 'Airbnb', 'OTA'], ['Walk-in', '', 'Card']];
    const walkIn = (g, u, ci, co, status, extra = {}) => {
        const [source, ota, mode] = extra.src || pick(SOURCES);
        const nights = Math.max(1, Math.round((new Date(co) - new Date(ci)) / 86400000));
        const tariff = Math.round(u.type.price * (0.8 + rnd() * 0.3) / 10) * 10;
        const total = tariff * nights;
        const paid = extra.paid !== undefined ? extra.paid : total;
        return api('POST', '/bookings/walk-in', {
            guestDetails: g, roomCategory: String(u.type.doc._id), roomUnit: String(u._id), checkInDate: ci, checkOutDate: co, source, otaPlatform: ota,
            roomPlan: rnd() < 0.3 ? 'CP' : 'EP', paymentMode: mode, status, isHistorical: true, paymentDate: extra.payDate || ci, bookingDate: ci,
            bookingType: 'Walk-in', numberOfRooms: 1, force: true, financials: { roomTariff: tariff, totalAmount: total, amountPaid: paid, paymentMode: mode }
        });
    };

    // 1) Past 30 days: completed stays
    for (let day = -30; day <= -2; day++) {
        const n = int(4, 9);
        for (let i = 0; i < n; i++) {
            const u = units[int(0, units.length - 1)];
            await walkIn(guest(), u, IST(day), IST(day + int(1, 2)), 'Checked-Out');
        }
        await free();
    }
    // 2) In house now (checked in yesterday or today)
    const inHouse = [];
    for (let i = 0; i < 9; i++) {
        const u = units[i * 2 % units.length];
        const ci = IST(i < 4 ? -1 : 0), co = IST(i % 3 === 0 ? 0 : int(1, 2));
        const due = i === 2 || i === 5 || i === 7;
        const b = await walkIn(guest(), u, ci, co, 'Checked-In', due ? { paid: 500, src: ['Walk-in', '', 'Cash'] } : {});
        if (b && b._id) inHouse.push(b);
        await RoomUnit.findByIdAndUpdate(u._id, { status: 'Occupied' });
    }
    // Food bills on three rooms
    for (const b of inHouse.slice(0, 3)) {
        await api('POST', `/bookings/${b._id}/food-order`, { items: [{ name: 'Masala Chai', qty: 2, rate: 30 }, { name: 'Aloo Paratha', qty: 2, rate: 90 }, { name: 'Veg Thali', qty: 1, rate: 199 }], notes: 'Less spicy' });
    }
    // A room move with reason
    const usedIds = inHouse.map(b => String(b.roomUnit?._id || b.roomUnit));
    const spare = units.find(u => u.type.title === 'Balcony Deluxe Room' && !usedIds.includes(String(u._id)));
    if (inHouse[1] && spare) await api('POST', `/bookings/${inHouse[1]._id}/change-room`, { roomUnitId: String(spare._id), reason: 'AC / fan problem', details: 'AC not cooling, guest shifted', oldRoomStatus: 'Maintenance', rateMode: 'same' });
    // Two rooms dirty after checkout, one under maintenance
    const freeNow = (await RoomUnit.find({ status: 'Available' })).slice(0, 2);
    for (const u of freeNow) await RoomUnit.updateOne({ _id: u._id }, { status: 'Dirty' });

    // 3) Upcoming bookings the reception took by phone (advance)
    for (let i = 0; i < 4; i++) {
        const t = TYPES[i % 3]; const ci = IST(int(2, 12));
        await api('POST', '/bookings/walk-in', { guestDetails: guest(), roomCategory: String(t.doc._id), checkInDate: ci, checkOutDate: IST(Math.round((new Date(ci) - Date.now()) / 86400000) + 2),
            source: 'Walk-in', paymentMode: 'UPI', bookingType: 'Advance', numberOfRooms: 1, force: true, financials: { roomTariff: t.price, totalAmount: t.price * 2, amountPaid: 1000, paymentMode: 'UPI' } });
    }

    // 4) OTA emails in the "hotel inbox" → imported by the same code as the live hotel
    await MailLink.create({ email: 'bookings@demo.hotel', enabled: false, lastOkAt: new Date(), lastCheckAt: new Date() });
    const mmt = (name, id, ci, nights, status, room, via = 'MakeMyTrip') => `<div>Hotelier Voucher</div><div>Demo Hotel</div><div>PRIMARY GUEST DETAILS</div><div>${name}</div><td>CHECK-IN</td><td>CHECK-OUT</td><td>${mmtD(ci)}</td><td>12:00 PM</td><td>${mmtD(IST(Math.round((new Date(ci) - Date.now()) / 86400000) + nights + 0))} (${nights} Night${nights > 1 ? 's' : ''})</td><td>11:00 AM</td><div>TOTAL NO. OF GUEST(S)</div><div>2 Adults</div><div>Booking ID</div><div>${id}</div><div>Booking Status</div><div>${status}</div><div>Payment Status</div><div>Paid Online</div><div>Booked Via</div><div>${via}</div><div>1 Room(s)</div><div>1 x ${room}</div><div>2 Adults</div><div>•</div><div>Room Only</div><div>Cancellation Policy</div><div>Payment</div><div>Property Gross Charges</div><div>&#8377; ${(1700 * nights).toLocaleString('en-IN')}.0</div><div>Payable to Property</div><div>&#8377; ${(1310 * nights).toLocaleString('en-IN')}.0</div>`;
    const ago = h => new Date(Date.now() - h * 3600000);
    const off = ymd => Math.round((new Date(ymd) - new Date(IST(0))) / 86400000);
    const fix = ymd => IST(off(ymd)); // normalise
    const emails = [];
    const add = (platform, from, subject, html, text, hoursAgo) => emails.push({ messageId: `demo-${emails.length}@demo`, platform, from, to: 'bookings@demo.hotel', subject, html, text, date: ago(hoursAgo) });
    const ci1 = IST(1), ci3 = IST(3), ci5 = IST(5), ci6 = IST(6), ci9 = IST(9);
    add('MakeMyTrip', 'MakeMyTrip <no-reply@go-mmt.com>', 'New Booking Received for Demo Hotel on MakeMyTrip - NH71000000000101', mmt('Ravi Malhotra', 'NH71000000000101', ci1, 2, 'Confirmed', 'Deluxe Room with Balcony'), '', 30);
    add('MakeMyTrip', 'Goibibo <no-reply@goibibo.com>', 'New Booking Received for Demo Hotel on GoIbibo - GH71000000000102', mmt('Sonal Kapoor', 'GH71000000000102', ci3, 1, 'Confirmed', 'Deluxe Standard Rooms', 'GoIbibo'), '', 20);
    add('MakeMyTrip', 'MakeMyTrip <no-reply@go-mmt.com>', 'New Booking Received for Demo Hotel on MakeMyTrip - NH71000000000103', mmt('Imran Qureshi', 'NH71000000000103', ci5, 3, 'Confirmed', 'Deluxe Standard Rooms'), '', 18);
    add('MakeMyTrip', 'MakeMyTrip <no-reply@go-mmt.com>', 'Cancellation received for Booking ID : NH71000000000103', mmt('Imran Qureshi', 'NH71000000000103', ci5, 3, 'CANCELLED', 'Deluxe Standard Rooms'), '', 6);
    add('Agoda', 'agoda.com <no-reply@agoda.com>', `Agoda Booking ID 2071000104 - CONFIRMED Hotel Country: India Check-in ${longD(ci6)} / Language_English`, '',
        `Booking ID 2071000104 Reservation Information PREPAID Booking confirmation Customer First Name Elena Customer Last Name Rossi Country of Residence Italy Check-in ${longD(ci6)} Check-out ${longD(IST(8))} Other Guests Room Type No. of Rooms Occupancy No. of Extra Bed Superior Deluxe Room 1 2 Adults 0 Rate Plan name: Room Only Net rate (incl. taxes & fees) INR 3,640.00 Reference sell rate (incl. taxes & fees) INR 4,980.00 Booked and Payable by Agoda Company Pte, Ltd. ${'.'.repeat(200)}`, 15);
    add('Airbnb', 'Airbnb <automated@airbnb.com>', `Reservation confirmed - Kabir Mehta arrives ${MON[D(ci9).m]} ${D(ci9).d}`,
        `<p>NEW BOOKING CONFIRMED! KABIR ARRIVES.</p><p>Kabir Mehta</p><p>Send Kabir a Message</p><p>LUXURY ROOMS AT DEMO HOTEL</p><p>Check-in Checkout</p><p>${shortD(ci9).slice(0, 3)}, ${MON[D(ci9).m]} ${D(ci9).d} ${shortD(IST(11)).slice(0, 3)}, ${MON[D(IST(11)).m]} ${D(IST(11)).d}</p><p>GUESTS 2 adults</p><p>CONFIRMATION CODE HMDEMO1234</p><p>TOTAL (INR) ₹4,200.00</p><p>YOU EARN ₹3,549.00</p>`, '', 12);
    add('Booking.com', 'noreply@booking.com', `Booking.com - New booking! (5400000105, ${bdcD(IST(4))})`, '', `Booking confirmation — 5400000105 You just received a new booking from a Booking.com guest. Reservation without credit card details. Payment will be arranged upon arrival. ${'.'.repeat(200)}`, 26);
    add('Booking.com', 'Arjun Nair through Booking.com <5400000105-x@guest.booking.com>', 'We received this message from Arjun Nair', '',
        `Confirmation number: 5400000105 You have a new message from a guest Arjun Nair said: Can we get early check-in around 9 AM? Reply --> Reservation details Guest name: Arjun Nair Check-in: ${shortD(IST(4))} Check-out: ${shortD(IST(6))} Property name: Demo Hotel Booking number: 5400000105 Total guests: 2 Total rooms: 1 ${'.'.repeat(200)}`, 9);
    add('Booking.com', 'noreply@booking.com', `Booking.com - New last-minute booking (5400000106, ${bdcD(IST(0))})`, '', `Booking confirmation — 5400000106 You just received a new booking from a Booking.com guest. ${'.'.repeat(200)}`, 4);
    add('Booking.com', 'Demo Hotel via Booking.com <5400000106-x@property.booking.com>', 'Your guest would like to cancel for free', '',
        `Booking.com Booking number: 5400000106 You have a guest that would like to cancel for free Please respond within the next 12 hours Manoj Tiwari would like to cancel the following: 1 night ${'.'.repeat(200)}`, 2);
    // Reviews and complaints
    add('Airbnb', 'Airbnb <automated@airbnb.com>', 'A recent guest left a 2-star review',
        `<p>A RECENT GUEST RATED THEIR STAY 2 STAR</p><p>FEEDBACK FROM THEIR STAY</p><p>Luxury rooms at Demo Hotel</p><p>${MON[D(IST(-3)).m]} ${D(IST(-3)).d} – ${D(IST(-2)).d}, ${D(IST(-2)).y}</p><p>Issue reported</p><p>OVERALL RATING 2</p><p>Room smelled damp and there was no hot water in the morning. Staff were polite but slow.</p><p>WHAT TO WORK ON</p><p>Cleanliness Hot water</p><p>Read full review</p>`, '', 5);
    add('Airbnb', 'Airbnb <automated@airbnb.com>', 'Kunal left a 5-star review!',
        `<p>KUNAL RATED THEIR STAY 5 STARS!</p><p>FEEDBACK FROM THEIR STAY</p><p>Luxury rooms at Demo Hotel</p><p>${MON[D(IST(-6)).m]} ${D(IST(-6)).d} – ${D(IST(-5)).d}, ${D(IST(-5)).y}</p><p>OVERALL RATING 5</p><p>Very clean room, quick check-in and great breakfast.</p><p>SPECIAL THANKS</p>`, '', 40);
    add('MakeMyTrip', 'MMT Service Support <servicesupport@makemytrip.com>', 'Reference No. 24400000000001 : Hotel Stay Issues', '',
        `Dear Business Partner,Warm greetings from MakeMyTrip!This email is regarding booking ID: NH71000000000099.Upon investigation, we have received a stay issues complaint from the guest end. Issues that the guest is facing:1. Room was not cleaned before check-in2. TV remote not workingBooking ID: NH71000000000099PNR (vendor booking ID): 0190000001 (Room 1)Guest Name: Pankaj SrivastavaHotel Name: Demo HotelCheck-in: ${IST(-1)}Check-out: ${IST(1)}Best Regards,MakeMyTrip ${'.'.repeat(50)}`, 3);
    add('MakeMyTrip', 'MakeMyTrip <no-reply@go-mmt.com>', "Today's check-ins list at Demo Hotel from Go-MMT", '<p>Check-ins list</p>', '', 1);
    await OtaEmail.insertMany(emails.map(e => ({ ...e, kind: 'other' })));
    await api('POST', '/mail/process', {});

    // 5) Reviews entered by hand (OTAs that don't email the text)
    const r1 = await api('POST', '/guest-reviews', { platform: 'Booking.com', guestName: 'Nikhil Arora', rating: 5, outOf: 10, title: 'Disappointing', text: 'Bathroom was dirty and the towels smelled. Breakfast was cold.', reviewDate: IST(-1) });
    if (r1 && r1._id) await api('POST', `/guest-reviews/${r1._id}/action`, { step: 'Called guest', note: 'Spoke to guest, apologised, offered 20% off next stay.' });
    await api('POST', '/guest-reviews', { platform: 'Google', guestName: 'Shalini Verma', rating: 5, outOf: 5, title: 'Great stay', text: 'Clean rooms and very helpful reception.', reviewDate: IST(-4) });
    await api('POST', '/guest-reviews', { platform: 'MakeMyTrip', guestName: 'Ajay Rawat', rating: 4.2, outOf: 5, title: 'Good value', text: 'Good location, rooms as shown.', reviewDate: IST(-8) });

    // 6) Expenses over the month
    const EXP = [['Electricity', 'Bank Transfer', 9800, -25, 'Electricity bill'], ['Laundry', 'Cash', 1450, -21, 'Linen wash'], ['Groceries', 'Cash', 2300, -18, 'Kitchen groceries'],
        ['Maintenance', 'UPI', 1800, -14, 'AC gas refill room 204'], ['Staff Salary', 'Bank Transfer', 14000, -10, 'Housekeeping salary'], ['Laundry', 'Cash', 1320, -7, 'Linen wash'],
        ['Groceries', 'Cash', 2650, -4, 'Kitchen groceries'], ['Toiletries', 'UPI', 1250, -2, 'Soaps, shampoo'], ['Maintenance', 'Cash', 450, -1, 'Geyser repair room 103'], ['Groceries', 'Cash', 780, 0, 'Milk, bread, eggs']];
    for (const [category, paymentMode, amount, day, description] of EXP) {
        await api('POST', '/finance/transactions', { type: 'Expense', category, amount, description, paymentMode, recordedBy: 'Demo Reception', approved: true, approvedBy: 'Demo Owner', date: IST(day) });
    }
    // 7) Cash handover for the last 3 days
    for (const day of [-3, -2, -1]) {
        const s = await api('GET', `/finance/daily-report?date=${IST(day)}`);
        if (!s) continue;
        const closing = Math.max(0, Math.round(s.closingBalance || 0));
        const left = Math.min(closing, 500 + int(0, 10) * 100);
        await api('POST', '/finance/cash-handover', { date: IST(day), shiftEndTime: '22:00', staffName: 'Demo Reception', handoverTo: 'Owner',
            openingBalance: s.openingBalance || 0, totalCashIncome: s.todayCashIncome || 0, totalCashExpense: s.todayCashExpense || 0, closingBalance: closing,
            netDayTotal: s.netCashDay || 0, handedOver: closing - left, countedCash: left, note: 'Demo handover' });
    }
    // 8) Stock: starter list, then a few movements so some items run low
    await api('POST', '/stock/seed', {});
    const stock = await api('GET', '/stock');
    const list = Array.isArray(stock) ? stock : (stock && stock.items) || [];
    for (const it of list.slice(0, 6)) await api('POST', `/stock/${it._id}/move`, { type: 'used', quantity: Math.max(1, Math.floor((it.quantity || 10) * 0.85)), note: 'Used in rooms' });
    // 9) A pending correction request from reception (shows the Amendments flow)
    const recent = await Booking.findOne({ status: 'Checked-Out' }).sort({ checkInDate: -1 });
    if (recent) await api('POST', '/amendments/request', { bookingId: String(recent._id), reason: 'Guest name spelled wrong and tariff entered as 1,500 instead of 1,350. Please correct.' });

    const counts = { bookings: await Booking.countDocuments(), inHouse: await Booking.countDocuments({ status: 'Checked-In' }), upcoming: await Booking.countDocuments({ status: 'Confirmed' }) };
    log('[demo] data ready', JSON.stringify(counts));
    return counts;
}

// Wipe and refill once a night (4 AM India time), and on start if the database is empty
function startDemo(port) {
    const run = () => seedDemo(port).catch(e => console.error('[demo] seed failed:', e.message));
    setTimeout(async () => { if (!(await User.countDocuments())) run(); }, 5000);
    let lastDay = '';
    setInterval(() => {
        const now = new Date();
        const day = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const hour = Number(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }));
        if (hour === 4 && day !== lastDay) { lastDay = day; run(); }
    }, 10 * 60 * 1000);
}

module.exports = { seedDemo, startDemo, DEMO_USERS, DEMO_PASSWORD };
