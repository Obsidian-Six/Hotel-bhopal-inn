// Staging test: staff admin can back-date / edit stays from the last 2 days only. Throwaway DB only.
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
    await User.create({ firstName: 'Stg', lastName: 'Super', email: 'stg@test.local', password: 'StgPass#123', role: 'superadmin' });
    await User.create({ firstName: 'Night', lastName: 'Desk', email: 'staff@test.local', password: 'StaffPass#123', role: 'admin' });
    const DD = await Room.create({ category: 'Double Deluxe', title: 'Double Deluxe Room', description: 'x', details: { startingPrice: 1500 } });
    const u1 = await RoomUnit.create({ roomNumber: '101', category: DD._id, status: 'Available' });
    const u2 = await RoomUnit.create({ roomNumber: '102', category: DD._id, status: 'Available' });
    const j = async (method, path, body, token) => {
        const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
        let d = null; try { d = await r.json(); } catch (e) {}
        return { s: r.status, d };
    };
    const S = (await j('POST', '/auth/login', { email: 'staff@test.local', password: 'StaffPass#123' })).d.token;
    const T = (await j('POST', '/auth/super-admin-login', { email: 'stg@test.local', password: 'StgPass#123' })).d.token;
    ok('staff login', !!S);
    const body = (ci, co, unit, extra = {}) => ({ guestDetails: { firstName: 'Late', lastName: 'Night', phone: '9000000000' }, roomCategory: String(DD._id), roomUnit: String(unit),
        checkInDate: ci, checkOutDate: co, source: 'Walk-in', isHistorical: true, status: 'Checked-In', paymentDate: ci,
        financials: { roomTariff: 1500, totalAmount: 1500, amountPaid: 1500, paymentMode: 'Cash' }, ...extra });
    const a = await j('POST', '/bookings/walk-in', body(ist(-1), ist(1), u1._id), S);
    ok('staff: add check-in from yesterday', a.s === 201 || a.s === 200, String(a.s) + ' ' + (a.d && a.d.message || ''));
    const b2 = await j('POST', '/bookings/walk-in', body(ist(-2), ist(0), u2._id, { status: 'Checked-Out' }), S);
    ok('staff: add stay from 2 days ago', b2.s === 201 || b2.s === 200, String(b2.s) + ' ' + (b2.d && b2.d.message || ''));
    const c = await j('POST', '/bookings/walk-in', body(ist(-3), ist(-1), u2._id, { status: 'Checked-Out' }), S);
    ok('staff: 3 days ago refused', c.s === 403, String(c.s));
    const c2 = await j('POST', '/bookings/walk-in', body(ist(-3), ist(-1), u2._id, { status: 'Checked-Out' }), T);
    ok('super admin: 3 days ago allowed', c2.s === 201 || c2.s === 200, String(c2.s));
    const id = a.d._id || (a.d.booking && a.d.booking._id);
    const e1 = await j('PUT', `/bookings/${id}`, { guestDetails: { firstName: 'Rahul' }, financials: { totalAmount: 1800, amountPaid: 99999 } }, S);
    ok('staff: edit yesterday booking', e1.s === 200 && e1.d.guestDetails.firstName === 'Rahul' && e1.d.financials.totalAmount === 1800, String(e1.s));
    ok('staff: cannot change amount paid', e1.d && e1.d.financials.amountPaid === 1500, e1.d && String(e1.d.financials.amountPaid));
    ok('edit is logged', e1.d && e1.d.editLog && e1.d.editLog.length === 1 && e1.d.editLog[0].role === 'admin');
    const old = await Booking.create({ guestDetails: { firstName: 'Old', lastName: 'One', phone: '9' }, roomCategory: DD._id, status: 'Checked-Out',
        checkInDate: new Date(Date.now() - 5 * 86400000), checkOutDate: new Date(Date.now() - 4 * 86400000) });
    ok('staff: 5-day-old booking edit refused', (await j('PUT', `/bookings/${old._id}`, { guestDetails: { firstName: 'X' } }, S)).s === 403);
    ok('staff: cannot move check-in to 3 days ago', (await j('PUT', `/bookings/${id}`, { checkInDate: ist(-3) }, S)).s === 403);
    ok('super admin: old booking edit ok', (await j('PUT', `/bookings/${old._id}`, { guestDetails: { firstName: 'Y' } }, T)).s === 200);
    ok('not logged in: refused', (await j('PUT', `/bookings/${id}`, { guestDetails: { firstName: 'Z' } })).s === 401);
    console.log(out.join('\n'));
    console.log(out.some(l => l.startsWith('FAIL')) ? 'RESULT: SOME TESTS FAILED' : 'RESULT: ALL PASSED');
    await mongoose.disconnect(); process.exit(0);
})().catch(e => { console.log(out.join('\n')); console.log('ERROR', e.stack); process.exit(1); });
