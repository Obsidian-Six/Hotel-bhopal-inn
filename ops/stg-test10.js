// Staging test: Room Availability screen data. Throwaway DB only.
const mongoose = require('mongoose');
const User = require('./models/User');
const Booking = require('./models/Booking');
const Room = require('./models/Room');
const RoomUnit = require('./models/RoomUnit');
const DailyInventory = require('./models/DailyInventory');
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
    const OLD = await Room.create({ category: 'Deluxe Room', title: 'Deluxe Room', description: 'x', details: { startingPrice: 1000 }, isActive: false });
    const u101 = await RoomUnit.create({ roomNumber: '101', category: DD._id, status: 'Occupied' });
    await RoomUnit.create({ roomNumber: '102', category: DD._id, status: 'Dirty' });
    await RoomUnit.create({ roomNumber: '103', category: DD._id, status: 'Maintenance' });
    await RoomUnit.create({ roomNumber: 'TEST-1', category: DD._id, status: 'Available' });
    await RoomUnit.create({ roomNumber: '201', category: BD._id, status: 'Available' });
    await RoomUnit.create({ roomNumber: '202', category: BD._id, status: 'Available' });
    const g = { firstName: 'Asha', lastName: 'Rao', phone: '9000000002' };
    const mk = (cat, ci, co, status, unit) => Booking.create({ guestDetails: g, roomCategory: cat, roomUnit: unit || null, checkInDate: ci, checkOutDate: co, status, source: 'Walk-in',
        financials: { roomTariff: 1500, totalAmount: 1500, amountPaid: 0, balance: 1500 } });
    await mk(DD._id, ist(0), ist(2), 'Checked-In', u101._id);
    await mk(DD._id, ist(1), ist(2), 'Confirmed');
    await mk(BD._id, ist(0), ist(1), 'Cancelled');
    await mk(BD._id, ist(-3), ist(-1), 'Checked-Out');
    await DailyInventory.create({ roomCategory: BD._id, date: new Date(ist(1) + 'T00:00:00.000Z'), blockedCount: 1 });
    const j = async (path, token) => {
        const r = await fetch(B + path, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
        let d = null; try { d = await r.json(); } catch (e) {}
        return { s: r.status, d };
    };
    const S = (await (await fetch(B + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'staff@test.local', password: 'StaffPass#123' }) })).json()).token;
    const r = await j('/inventory/availability?days=3', S);
    ok('loads for staff admin', r.s === 200 && r.d.nights.length === 3, String(r.s));
    ok('needs login', (await j('/inventory/availability')).s === 401);
    const n0 = r.d.nights[0], n1 = r.d.nights[1], n2 = r.d.nights[2];
    ok('starts tonight', n0.date === ist(0), n0.date);
    ok('only active types shown', n0.types.length === 2 && !n0.types.some(t => t.name === 'Deluxe Room'));
    const dd0 = n0.types.find(t => t.name === 'Double Deluxe Room'), bd0 = n0.types.find(t => t.name === 'Balcony Deluxe Room');
    ok('test rooms not counted', dd0.total === 3 && !dd0.rooms.some(x => /test/i.test(x.number)));
    ok('tonight: 101 booked with guest name', dd0.rooms.find(x => x.number === '101').state === 'booked' && dd0.rooms.find(x => x.number === '101').booking.guest === 'Asha Rao');
    ok('tonight: 103 under repair, not sellable', dd0.rooms.find(x => x.number === '103').state === 'repair' && dd0.free === 1, 'free ' + dd0.free);
    ok('tonight: 102 free but marked for cleaning', dd0.rooms.find(x => x.number === '102').cleaning === true);
    ok('cancelled booking ignored', bd0.free === 2);
    ok('tonight totals', n0.totalRooms === 5 && n0.totalFree === 3 && n0.totalBooked === 1, JSON.stringify([n0.totalRooms, n0.totalFree, n0.totalBooked]));
    const dd1 = n1.types.find(t => t.name === 'Double Deluxe Room'), bd1 = n1.types.find(t => t.name === 'Balcony Deluxe Room');
    ok('tomorrow: booking without room number counted', dd1.noRoomYet.length === 1 && dd1.booked === 2 && dd1.free === 1, 'free ' + dd1.free);
    ok('tomorrow: repair only counts tonight', dd1.rooms.find(x => x.number === '103').state === 'open');
    ok('tomorrow: blocked room taken off', bd1.blocked === 1 && bd1.free === 1);
    ok('day after: checkout day is free', n2.types.find(t => t.name === 'Double Deluxe Room').free === 3);
    await mk(DD._id, ist(1), ist(2), 'Confirmed'); await mk(DD._id, ist(1), ist(2), 'Confirmed');
    const r2 = await j(`/inventory/availability?from=${ist(1)}&days=1`, S);
    ok('overbooking shown', r2.d.nights[0].overbooked === true && r2.d.nights[0].types.find(t => t.name === 'Double Deluxe Room').free === -1);
    console.log(out.join('\n'));
    console.log(out.some(l => l.startsWith('FAIL')) ? 'RESULT: SOME TESTS FAILED' : 'RESULT: ALL PASSED');
    await mongoose.disconnect(); process.exit(0);
})().catch(e => { console.log(out.join('\n')); console.log('ERROR', e.stack); process.exit(1); });
