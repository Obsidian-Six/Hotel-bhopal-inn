import config from '@/config';
import { format, addDays, parseISO, differenceInCalendarDays } from 'date-fns';

export const API_BASE = config.API_URL;

export const HOTEL_PHONE = '+916267276957';
export const HOTEL_PHONE_LABEL = '+91 62672 76957';
export const HOTEL_WHATSAPP = '916267276957';

// Reasons to book on the website instead of an OTA. Edit freely.
export const DIRECT_BENEFITS = [
  { key: 'fees', title: 'No booking fees', text: 'You pay the hotel directly. No OTA service fee.' },
  { key: 'payathotel', title: 'Pay at hotel', text: 'Reserve now, pay when you arrive. No card needed.' },
  { key: 'cancel', title: 'Free cancellation', text: 'Cancel up to 4 days before check-in at no cost.' },
  { key: 'instant', title: 'Instant confirmation', text: 'Your room is held the moment you book.' },
  { key: 'whatsapp', title: 'Direct WhatsApp help', text: 'Talk to our front desk, not a call centre.' },
];

export const MAX_ADULTS = 3;
export const MAX_CHILDREN = 2;

export const ymd = (d) => format(d, 'yyyy-MM-dd');
export const todayYmd = () => ymd(new Date());
export const shiftYmd = (s, n) => ymd(addDays(parseISO(s), n));
export const nightsOf = (a, b) => Math.max(0, differenceInCalendarDays(parseISO(b), parseISO(a)));
export const niceDate = (s, f = 'EEE, d MMM') => (s ? format(parseISO(s), f) : '');

export const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

export const imageUrl = (path) => {
  if (!path) return 'https://images.unsplash.com/photo-1611892440504-42a792e24d32?q=80&w=1600&auto=format&fit=crop';
  if (/^https?:\/\//.test(path)) return path;
  return `${API_BASE}${path}`;
};

// Free cancellation ends 4 days before check-in (hotel policy: full refund if cancelled 4+ days ahead).
export const freeCancelUntil = (checkIn) => {
  const last = shiftYmd(checkIn, -4);
  return last >= todayYmd() ? last : null;
};

export const guestsLabel = ({ adults, children, infants }) => {
  const parts = [`${adults} adult${adults > 1 ? 's' : ''}`];
  if (children) parts.push(`${children} child${children > 1 ? 'ren' : ''}`);
  if (infants) parts.push(`${infants} infant${infants > 1 ? 's' : ''}`);
  return parts.join(' · ');
};
