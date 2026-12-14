import config from '@/config';
import { format, addDays, parseISO, differenceInCalendarDays } from 'date-fns';

export const API_BASE = config.API_URL;

export const HOTEL_PHONE = '+916267276957';
export const HOTEL_PHONE_LABEL = '+91 62672 76957';
export const HOTEL_WHATSAPP = '916267276957';

// Reasons to book on the website instead of an OTA. Edit freely.
export const DIRECT_BENEFITS = [
  { key: 'fees', title: 'No booking fees' },
  { key: 'instant', title: 'Instant confirmation' },
  { key: 'cancel', title: 'Free cancellation 6+ days before' },
  { key: 'payathotel', title: 'Pay at hotel on most dates' },
]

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

// Free cancellation ends 6 days before check-in (hotel policy: full refund if cancelled 6+ days ahead; no cancellation within 6 days).
export const freeCancelUntil = (checkIn) => {
  const last = shiftYmd(checkIn, -6);
  return last >= todayYmd() ? last : null;
};

export const guestsLabel = ({ adults, children, infants }) => {
  const parts = [`${adults} adult${adults > 1 ? 's' : ''}`];
  if (children) parts.push(`${children} child${children > 1 ? 'ren' : ''}`);
  if (infants) parts.push(`${infants} infant${infants > 1 ? 's' : ''}`);
  return parts.join(' · ');
};
