// Front desk day helpers. All days are India time (Asia/Kolkata), as YYYY-MM-DD strings.
const TZ = 'Asia/Kolkata';

export const istDay = (d) => {
  if (!d) return '';
  const x = new Date(d);
  return isNaN(x.getTime()) ? '' : x.toLocaleDateString('en-CA', { timeZone: TZ });
};

export const todayIST = () => istDay(new Date());

// Add whole days to a YYYY-MM-DD string
export const addDays = (ymd, n) => {
  const x = new Date(`${ymd}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

// "Today", "Tomorrow", "Yesterday", otherwise "Tue, 15 Dec 2026"
export const dayLabel = (ymd, today = todayIST()) => {
  if (!ymd) return 'No date';
  if (ymd === today) return 'Today';
  if (ymd === addDays(today, 1)) return 'Tomorrow';
  if (ymd === addDays(today, -1)) return 'Yesterday';
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

export const isCancelled = (b) => b?.status === 'Cancelled';
const NOT_ARRIVED = ['Pending', 'Confirmed'];

export const isBookingCom = (b) => !!b && (b.source === 'Booking.com' || /booking\.com/i.test(b.otaPlatform || ''));

// Booking.com guest who has not checked in although the check-in day has started.
// 'due' once the check-in day is over (guest is late by a full day), 'today' while it is still the check-in day.
export const bookingComNoShowState = (b, today = todayIST()) => {
  if (!isBookingCom(b) || !NOT_ARRIVED.includes(b.status)) return null;
  const cin = istDay(b.checkInDate);
  if (!cin || cin > today) return null;
  return cin < today ? 'due' : 'today';
};

// When the automatic no-show rule would close it: start of check-in day (India) + hours
export const noShowDueAt = (b, hours = 40) => {
  const cin = istDay(b?.checkInDate);
  if (!cin) return null;
  return new Date(new Date(`${cin}T00:00:00+05:30`).getTime() + hours * 3600000);
};

// The day view: what the desk handles on one day.
//  arrivals   – check-in on that day (not cancelled)
//  departures – checkout on that day (not cancelled)
//  inHouse    – staying through that day (arrived earlier, leaving later)
//  late       – check-in day already passed, stay not over, but the guest has not checked in
//  cancelled  – cancelled / no-show bookings that were due to arrive that day
export const dayBuckets = (bookings, day) => {
  const arrivals = [], departures = [], inHouse = [], late = [], cancelled = [];
  for (const b of bookings || []) {
    const cin = istDay(b.checkInDate), cout = istDay(b.checkOutDate);
    if (isCancelled(b)) { if (cin === day) cancelled.push(b); continue; }
    if (cin === day) arrivals.push(b);
    else if (cin && cin < day && cout >= day && NOT_ARRIVED.includes(b.status)) late.push(b);
    else if (cout === day) departures.push(b);
    else if (cin && cout && cin < day && cout > day && b.status === 'Checked-In') inHouse.push(b);
  }
  // Arrivals: not yet arrived first, then checked in. Departures: still in-house first.
  const arrOrder = { Pending: 0, Confirmed: 0, 'Checked-In': 1, 'Checked-Out': 2 };
  const depOrder = { 'Checked-In': 0, Pending: 1, Confirmed: 1, 'Checked-Out': 2 };
  const room = (b) => String(b.roomUnit?.roomNumber || 'zzz');
  arrivals.sort((a, b) => (arrOrder[a.status] ?? 3) - (arrOrder[b.status] ?? 3) || room(a).localeCompare(room(b), undefined, { numeric: true }));
  departures.sort((a, b) => (depOrder[a.status] ?? 3) - (depOrder[b.status] ?? 3) || room(a).localeCompare(room(b), undefined, { numeric: true }));
  inHouse.sort((a, b) => room(a).localeCompare(room(b), undefined, { numeric: true }));
  late.sort((a, b) => new Date(a.checkInDate) - new Date(b.checkInDate));
  return { arrivals, departures, inHouse, late, cancelled };
};

// Group bookings by check-in day. order 'asc' for upcoming, 'desc' for past.
export const groupByCheckIn = (bookings, order = 'asc') => {
  const map = new Map();
  for (const b of bookings || []) {
    const d = istDay(b.checkInDate);
    if (!map.has(d)) map.set(d, []);
    map.get(d).push(b);
  }
  const days = [...map.keys()].sort();
  if (order === 'desc') days.reverse();
  return days.map((day) => ({ day, items: map.get(day).sort((a, b) => Number(isCancelled(a)) - Number(isCancelled(b))) }));
};
