// Staging test: guest reviews (negative detection, booking match, actions, summary). Throwaway DB only.
const mongoose = require('mongoose');
const User = require('./models/User');
const Booking = require('./models/Booking');
const { judge } = require('./utils/reviews');
const B = 'http://localhost:8000/api';
const out = [];
const ok = (name, cond, extra = '') => out.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
(async () => {
  if (!/hotel-stg-mongo/.test(process.env.MONGO_URI || '')) { console.log('ABORT: not a staging database'); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.db.dropDatabase();
  await User.create({ firstName: 'Stg', lastName: 'Super', email: 'stg@test.local', password: 'StgPass#123', role: 'superadmin' });
  const j = async (method, path, body, token, extra = {}) => {
    const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
    let d = null; try { d = await r.json(); } catch (e) {}
    return { s: r.status, d };
  };
  const T = (await j('POST', '/auth/super-admin-login', { email: 'stg@test.local', password: 'StgPass#123' })).d.token;
  const K = { 'X-Integration-Key': process.env.DAILY_OPS_KEY };

  ok('3/5 is negative', judge({ rating: 3, outOf: 5 }).negative);
  ok('4/5 is positive', !judge({ rating: 4, outOf: 5 }).negative);
  ok('6/10 is negative (Booking.com)', judge({ rating: 6, outOf: 10 }).negative);
  ok('7/10 is positive', !judge({ rating: 7, outOf: 10 }).negative);
  ok('5/5 with "cockroach" is negative', judge({ rating: 5, outOf: 5, text: 'Saw a cockroach in bathroom' }).negative);

  await Booking.create({ guestDetails: { firstName: 'Ravi', lastName: 'Kumar', phone: '9811111111' }, roomCategory: new mongoose.Types.ObjectId(), status: 'Checked-Out', source: 'MakeMyTrip', otaReferenceId: 'NH7300011122',
    checkInDate: new Date(Date.now() - 3 * 86400000), checkOutDate: new Date(Date.now() - 86400000), financials: { totalAmount: 2000, amountPaid: 2000, balance: 0 } });

  const neg = await j('POST', '/guest-reviews', { platform: 'MakeMyTrip', guestName: 'Ravi Kumar', rating: 2, outOf: 5, text: 'Room was dirty and staff was rude', otaRef: 'NH7300011122' }, T);
  ok('negative review saved + flagged', neg.s === 201 && neg.d.negative === true && neg.d.status === 'Open', String(neg.s));
  ok('linked to the guest booking', !!neg.d.booking);
  const pos = await j('POST', '/guest-reviews', { platform: 'Booking.com', guestName: 'Asha', rating: 9, outOf: 10, text: 'Lovely stay' }, T);
  ok('positive review saved, not flagged, closed', pos.s === 201 && pos.d.negative === false && pos.d.status === 'Closed');
  const dup = await j('POST', '/guest-reviews', { platform: 'MakeMyTrip', guestName: 'Ravi Kumar', rating: 2, outOf: 5, text: 'Room was dirty and staff was rude', otaRef: 'NH7300011122' }, T);
  ok('same review twice → kept once', dup.d._id === neg.d._id);

  let s = await j('GET', '/guest-reviews/summary', null, null, K);
  ok('summary readable with Daily Ops key: 1 open', s.s === 200 && s.d.openNegative === 1, JSON.stringify(s.d && s.d.openNegative));
  ok('called guest needs a note', (await j('POST', `/guest-reviews/${neg.d._id}/action`, { step: 'Called guest', note: '' }, T)).s === 400);
  const a1 = await j('POST', `/guest-reviews/${neg.d._id}/action`, { step: 'Called guest', note: 'Guest upset about bathroom; apologised' }, T);
  ok('called guest → status Called', a1.s === 200 && a1.d.status === 'Called');
  await j('POST', `/guest-reviews/${neg.d._id}/action`, { step: 'Fixed', note: 'Deep cleaned 105, staff warned' }, T);
  await j('POST', `/guest-reviews/${neg.d._id}/action`, { step: 'Replied on OTA', note: '' }, T);
  const c = await j('POST', `/guest-reviews/${neg.d._id}/action`, { step: 'Closed', note: 'Guest thanked us' }, T);
  ok('closed after 4 actions', c.d.status === 'Closed' && c.d.actions.length === 4);
  s = await j('GET', '/guest-reviews/summary', null, null, K);
  ok('summary now 0 open', s.d.openNegative === 0);
  const list = await j('GET', '/guest-reviews?filter=negative', null, T);
  ok('list shows booking phone for one-tap call', list.d[0].booking && list.d[0].booking.guestDetails.phone === '9811111111');
  ok('reviews need login', (await j('GET', '/guest-reviews')).s === 401);

  console.log(out.join('\n'));
  console.log(out.some(l => l.startsWith('FAIL')) ? 'RESULT: SOME TESTS FAILED' : 'RESULT: ALL PASSED');
  await mongoose.disconnect(); process.exit(0);
})().catch(e => { console.log(out.join('\n')); console.log('ERROR', e.stack); process.exit(1); });
