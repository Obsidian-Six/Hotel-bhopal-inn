// Staging test: auto checkout, late inspection, room move. Runs INSIDE a throwaway backend container + throwaway Mongo.
const mongoose = require('mongoose');
const User = require('./models/User');
const Room = require('./models/Room');
const RoomUnit = require('./models/RoomUnit');
const Booking = require('./models/Booking');
const { runAutoCheckout } = require('./utils/autoCheckout');
const B = 'http://localhost:8000/api';
const out = [];
const ok = (name, cond, extra = '') => out.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
const ist = (day, hm) => new Date(`${day}T${hm}:00+05:30`);
const D = n => { const d = new Date(Date.now() + 5.5 * 3600000); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

(async () => {
  if (!/hotel-stg-mongo/.test(process.env.MONGO_URI || '')) { console.log('ABORT: not a staging database'); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.db.dropDatabase();
  await User.create({ firstName: 'Stg', lastName: 'Super', email: 'stg@test.local', password: 'StgPass#123', role: 'superadmin' });
  const j = async (method, path, body, token) => {
    const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    let d = null; try { d = await r.json(); } catch (e) {}
    return { s: r.status, d };
  };
  const T = (await j('POST', '/auth/super-admin-login', { email: 'stg@test.local', password: 'StgPass#123' })).d.token;
  const DD = await Room.create({ category: 'Double Deluxe', title: 'Double Deluxe Room', description: 'x', details: { startingPrice: 1500 } });
  const SD = await Room.create({ category: 'Super Deluxe', title: 'Super Deluxe Room', description: 'x', details: { startingPrice: 2200 } });
  const u = {};
  for (const [n, c] of [['101', DD], ['102', DD], ['103', DD], ['201', SD], ['202', SD]]) u[n] = await RoomUnit.create({ roomNumber: n, category: c._id, status: 'Available' });
  const TODAY = D(0), YEST = D(-1), TOM = D(1), D3 = D(3);
  const mk = async (unit, cin, cout, total, paid) => {
    await RoomUnit.findByIdAndUpdate(unit._id, { status: 'Occupied' });
    return Booking.create({ guestDetails: { firstName: 'G' + unit.roomNumber, lastName: 'T', phone: '9000000000' }, roomCategory: unit.category, roomUnit: unit._id, status: 'Checked-In',
      checkInDate: new Date(cin + 'T12:00:00+05:30'), checkOutDate: new Date(cout + 'T12:00:00+05:30'),
      financials: { roomTariff: 1500, totalAmount: total, amountPaid: paid, balance: total - paid } });
  };

  // ---- Auto checkout ----
  const multi = await mk(u['101'], YEST, TODAY, 1500, 1500);      // 1 night, paid
  const same = await mk(u['102'], TODAY, TODAY, 800, 800);         // same-day, paid
  const owing = await mk(u['103'], YEST, TODAY, 1500, 1000);       // ₹500 due
  let r = await runAutoCheckout(null, ist(TODAY, '09:59'));
  ok('09:59 → nobody checked out yet', r.checkedOut.length === 0, JSON.stringify(r));
  r = await runAutoCheckout(null, ist(TODAY, '10:01'));
  const m1 = await Booking.findById(multi._id), s1 = await Booking.findById(same._id), o1 = await Booking.findById(owing._id);
  ok('10:01 → overnight guest auto checked out', m1.status === 'Checked-Out' && m1.autoCheckedOut === true);
  ok('auto checkout → inspection pending, room 101 Dirty', m1.roomInspection.pending === true && (await RoomUnit.findById(u['101']._id)).status === 'Dirty');
  ok('10:01 → same-day guest still in-house (9 PM rule)', s1.status === 'Checked-In');
  ok('guest with ₹500 due NOT checked out, flagged overdue', o1.status === 'Checked-In' && o1.checkoutOverdue === true);
  r = await runAutoCheckout(null, ist(TODAY, '21:01'));
  ok('21:01 → same-day guest auto checked out', (await Booking.findById(same._id)).status === 'Checked-Out');

  // Staff checkout clears the overdue flag
  await j('POST', `/bookings/${owing._id}/collect-payment`, { amount: 500, mode: 'Cash' }, T);
  const co = await j('POST', `/bookings/${owing._id}/check-out`, { inspection: { inspected: true, inspectedBy: 'Vishal', issueFound: false } }, T);
  const o2 = await Booking.findById(owing._id);
  ok('staff checkout clears overdue flag', co.s === 200 && o2.status === 'Checked-Out' && o2.checkoutOverdue === false && o2.autoCheckedOut === false);

  // ---- Late inspection ----
  ok('inspection refused without name', (await j('POST', `/bookings/${multi._id}/inspection`, { inspection: { inspectedBy: '' } }, T)).s === 400);
  const ins = await j('POST', `/bookings/${multi._id}/inspection`, { inspection: { inspectedBy: 'Housekeeping', issueFound: 'Yes', issueDescription: 'Towel missing', damageCharge: 200, remarks: 'ok' }, addDamageCharge: true }, T);
  ok('late inspection saved, pending cleared', ins.s === 200 && ins.d.roomInspection.inspected && !ins.d.roomInspection.pending && ins.d.roomInspection.inspectedBy === 'Housekeeping');
  ok('damage ₹200 added to bill as due', ins.d.financials.totalAmount === 1700 && ins.d.financials.balance === 200);

  // ---- Room move ----
  await RoomUnit.updateMany({}, { status: 'Available' });
  const g = await mk(u['101'], TODAY, D3, 4500, 0); // 3 nights at 1500
  ok('move refused without reason', (await j('POST', `/bookings/${g._id}/change-room`, { roomUnitId: u['102']._id, details: 'x y z' }, T)).s === 400);
  ok('move refused without details', (await j('POST', `/bookings/${g._id}/change-room`, { roomUnitId: u['102']._id, reason: 'AC / fan problem', details: '' }, T)).s === 400);
  await RoomUnit.findByIdAndUpdate(u['103']._id, { status: 'Dirty' });
  ok('move to a Dirty room refused', (await j('POST', `/bookings/${g._id}/change-room`, { roomUnitId: u['103']._id, reason: 'Other', details: 'test test' }, T)).s === 400);
  const mv = await j('POST', `/bookings/${g._id}/change-room`, { roomUnitId: u['102']._id, reason: 'AC / fan problem', details: 'AC not cooling', rateMode: 'same', oldRoomStatus: 'Maintenance' }, T);
  ok('move 101 → 102 (same rate)', mv.s === 200 && mv.d.roomUnit.roomNumber === '102' && mv.d.financials.totalAmount === 4500, String(mv.s) + ' ' + (mv.d && mv.d.message));
  ok('room 101 → Maintenance, 102 → Occupied', (await RoomUnit.findById(u['101']._id)).status === 'Maintenance' && (await RoomUnit.findById(u['102']._id)).status === 'Occupied');
  ok('move logged with reason', mv.d.roomMoves.length === 1 && mv.d.roomMoves[0].fromRoom === '101' && mv.d.roomMoves[0].reason === 'AC / fan problem' && mv.d.roomMoves[0].details === 'AC not cooling');
  const g2 = await mk(u['202'], YEST, TOM, 3000, 0); // in-house, 1 night left
  ok('move into an occupied room refused', (await j('POST', `/bookings/${g._id}/change-room`, { roomUnitId: u['202']._id, reason: 'Upgrade', details: 'upgrade please' }, T)).s === 400);
  const up = await j('POST', `/bookings/${g._id}/change-room`, { roomUnitId: u['201']._id, reason: 'Upgrade', details: 'Paid upgrade', rateMode: 'new', newRate: 2200 }, T);
  ok('upgrade 102 → 201 at ₹2200: +₹2100 for 3 nights', up.s === 200 && up.d.financials.totalAmount === 6600 && up.d.financials.roomTariff === 2200, up.d && String(up.d.financials && up.d.financials.totalAmount));
  ok('room type changed to Super Deluxe', String(up.d.roomCategory._id) === String(SD._id));
  ok('old room 102 → Dirty by default', (await RoomUnit.findById(u['102']._id)).status === 'Dirty');
  ok('two moves logged', up.d.roomMoves.length === 2);
  ok('cannot move a checked-out guest', (await j('POST', `/bookings/${multi._id}/change-room`, { roomUnitId: u['103']._id, reason: 'Other', details: 'abc' }, T)).s === 400);

  // Extend clears overdue
  await Booking.findByIdAndUpdate(g2._id, { checkoutOverdue: true });
  await j('POST', `/bookings/${g2._id}/extend-stay`, { newCheckOutDate: D3, additionalTariff: 0 }, T);
  ok('extend stay clears overdue flag', (await Booking.findById(g2._id)).checkoutOverdue === false);

  console.log(out.join('\n'));
  console.log(out.some(l => l.startsWith('FAIL')) ? 'RESULT: SOME TESTS FAILED' : 'RESULT: ALL PASSED');
  await mongoose.disconnect();
  process.exit(0);
})().catch(e => { console.log(out.join('\n')); console.log('ERROR', e.stack); process.exit(1); });
