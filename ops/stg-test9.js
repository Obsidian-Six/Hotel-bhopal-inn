// Staging test: group booking with its own dates per room line + Inventory "who booked" and upcoming list. Throwaway DB only.
const mongoose = require('mongoose');
const User = require('./models/User');
const Booking = require('./models/Booking');
const Room = require('./models/Room');
const RoomUnit = require('./models/RoomUnit');
const B = 'http://localhost:8000/api';
const out = [];
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  ' + x : ''}`);
const ist = n => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
(async () => {
    if (!/hotel-stg-mongo/.test(process.env.MONGO_URI || '')) { console.log('ABORT'); process.exit(1); }
    await mongoose.connect(process.env.MONGO_URI);
    await mongoose.connection.db.dropDatabase();
    await User.create({ firstName: 'Night', lastName: 'Desk', email: 'staff@test.local', password: 'StaffPass#123', role: 'admin' });
    const DD = await Room.create({ category: 'Double Deluxe', title: 'Double Deluxe Room', description: 'x', details: { startingPrice: 1500 } });
    const BD = await Room.create({ category: 'Balcony Deluxe', title: 'Balcony Deluxe Room', description: 'x', details: { startingPrice: 1800 } });
    for (const n of ['101', '102', '103']) await RoomUnit.create({ roomNumber: n, category: DD._id, status: 'Available' });
    for (const n of ['201', '202']) await RoomUnit.create({ roomNumber: n, category: BD._id, status: 'Available' });
    const j = async (method, path, body, token) => {
        const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
        let d = null; try { d = await r.json(); } catch (e) {}
        return { s: r.status, d };
    };
    const S = (await j('POST', '/auth/login', { email: 'staff@test.local', password: 'StaffPass#123' })).d.token;
    ok('staff login', !!S);
    const g = (rooms, extra = {}) => ({ groupName: 'Sharma Wedding', guestDetails: { firstName: 'Ravi', lastName: 'Sharma', phone: '9000000001' },
        checkInDate: ist(3), checkOutDate: ist(4), rooms, source: 'Walk-in', amountPaid: 2000, paymentMode: 'Cash', ...extra });
    const r1 = await j('POST', '/bookings/group', g([
        { roomCategory: String(DD._id), count: 2, rate: 1000, checkInDate: ist(3), checkOutDate: ist(5) },
        { roomCategory: String(DD._id), count: 1, rate: 1200, checkInDate: ist(5), checkOutDate: ist(6) },
        { roomCategory: String(BD._id), count: 1, rate: 1500 }
    ]), S);
    ok('group with per-line dates created', r1.s === 201, String(r1.s) + ' ' + (r1.d && r1.d.message || ''));
    ok('4 rooms booked', r1.d && r1.d.rooms === 4, String(r1.d && r1.d.rooms));
    ok('bill uses each line nights (2x1000x2 + 1200 + 1500 = 6700)', r1.d && r1.d.total === 6700, String(r1.d && r1.d.total));
    const bs = await Booking.find({ groupId: r1.d.groupId }).lean();
    const d = x => new Date(x).toISOString().slice(0, 10);
    ok('line 1 dates kept', bs.filter(b => d(b.checkInDate) === ist(3) && d(b.checkOutDate) === ist(5)).length === 2);
    ok('line 2 dates kept', bs.filter(b => d(b.checkInDate) === ist(5) && d(b.checkOutDate) === ist(6)).length === 1);
    ok('line without dates uses group dates', bs.filter(b => String(b.roomCategory) === String(BD._id) && d(b.checkInDate) === ist(3) && d(b.checkOutDate) === ist(4)).length === 1);
    ok('one leader carries the bill', bs.filter(b => b.groupLeader).length === 1 && bs.find(b => b.groupLeader).financials.balance === 4700);
    const past = await j('POST', '/bookings/group', g([{ roomCategory: String(DD._id), count: 1, rate: 1000, checkInDate: ist(-1), checkOutDate: ist(1) }]), S);
    ok('line starting in the past refused', past.s === 400, String(past.s));
    const bad = await j('POST', '/bookings/group', g([{ roomCategory: String(DD._id), count: 1, rate: 1000, checkInDate: ist(8), checkOutDate: ist(7) }]), S);
    ok('line with check-out before check-in refused', bad.s === 400, String(bad.s));
    const short = await j('POST', '/bookings/group', g([{ roomCategory: String(DD._id), count: 2, rate: 1000, checkInDate: ist(4), checkOutDate: ist(5) }]), S);
    ok('not enough rooms warned on that line only', short.s === 409 && (short.d.shortages || []).some(x => x.includes(ist(4))), String(short.s));
    const okNight = await j('POST', '/bookings/group', g([{ roomCategory: String(DD._id), count: 2, rate: 1000, checkInDate: ist(6), checkOutDate: ist(7) }]), S);
    ok('free night books fine', okNight.s === 201, String(okNight.s));
    const old = await j('POST', '/bookings/group', g([{ roomCategory: String(BD._id), count: 1, rate: 1800 }], { checkInDate: ist(10), checkOutDate: ist(12) }), S);
    ok('old style (group dates only) still works', old.s === 201 && old.d.total === 3600, String(old.s) + ' ' + (old.d && old.d.total));
    const cal = await j('GET', `/inventory/extranet-calendar?startDate=${ist(3)}&endDate=${ist(6)}`, null, S);
    const onNight = (cal.d.bookings || []).filter(b => String(b.roomCategory) === String(DD._id) && d(b.checkInDate) <= ist(4) && d(b.checkOutDate) > ist(4));
    ok('calendar gives the guests for a booked night', cal.s === 200 && onNight.length === 2 && onNight[0].guestDetails.firstName === 'Ravi');
    const up = await j('GET', '/inventory/upcoming-advance', null, S);
    ok('upcoming list loads', up.s === 200 && Array.isArray(up.d), String(up.s));
    const first = (up.d || []).find(x => x.groupId === r1.d.groupId);
    ok('upcoming shows the group with 4 rooms and 3 lines', first && first.rooms === 4 && first.lines.length === 3, JSON.stringify(first && { r: first.rooms, l: first.lines.length }));
    ok('upcoming total and due', first && first.total === 6700 && first.balance === 4700);
    ok('upcoming sorted earliest first', (up.d || []).length === 3 && up.d[0].groupId === r1.d.groupId);
    ok('upcoming needs login', (await j('GET', '/inventory/upcoming-advance')).s === 401);
    console.log(out.join('\n'));
    console.log(out.some(l => l.startsWith('FAIL')) ? 'RESULT: SOME TESTS FAILED' : 'RESULT: ALL PASSED');
    await mongoose.disconnect(); process.exit(0);
})().catch(e => { console.log(out.join('\n')); console.log('ERROR', e.stack); process.exit(1); });
