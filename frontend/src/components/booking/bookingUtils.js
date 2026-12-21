import config from '@/config';
import { format, addDays, parseISO, differenceInCalendarDays } from 'date-fns';

export const API_BASE = config.API_URL;

export const HOTEL_PHONE = '+916267276957';
export const HOTEL_PHONE_LABEL = '+91 62672 76957';
export const HOTEL_WHATSAPP = '916267276957';

// Reasons to book on the website instead of an OTA (owner's wording first). Edit freely.
export const DIRECT_BENEFITS = [
  { key: 'breakfast', title: 'Free breakfast', text: 'Breakfast is on us every morning, for every guest in the room.' },
  { key: 'discount', title: 'Book Direct, Get Discount', text: 'Our lowest price is always here, with no booking fees.' },
  { key: 'payathotel', title: 'Pay at Hotel', text: 'Reserve now and pay when you arrive, on most dates.' },
  { key: 'flexible', title: 'Flexible check-in / check-out', text: 'Early check-in or late check-out on direct bookings, when rooms allow.' },
  { key: 'cancel', title: 'Free cancellation', text: 'Cancel for free up to 6 days before check-in.' },
];

// What every room and stay includes. Shown on the booking page.
export const HOTEL_AMENITIES = [
  { key: 'ac', title: 'Air-conditioned rooms' },
  { key: 'wifi', title: 'Free high-speed Wi-Fi' },
  { key: 'water', title: 'Hot water 24 hours' },
  { key: 'desk', title: 'Front desk 24 hours' },
  { key: 'breakfast', title: 'Free breakfast on direct bookings' },
  { key: 'food', title: 'In-room dining' },
  { key: 'parking', title: 'Free parking' },
  { key: 'couple', title: 'Couple-friendly' },
];

export const MAX_ADULTS = 3;
export const MAX_CHILDREN = 2;

export const ymd = (d) => format(d, 'yyyy-MM-dd');
export const todayYmd = () => ymd(new Date());
export const shiftYmd = (s, n) => ymd(addDays(parseISO(s), n));
export const nightsOf = (a, b) => Math.max(0, differenceInCalendarDays(parseISO(b), parseISO(a)));
export const niceDate = (s, f = 'EEE, d MMM') => (s ? format(parseISO(s), f) : '');

export const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

// Room photos come resized from /api/img so the booking page and its photo slider stay fast.
export const imageUrl = (path, width = 960) => {
  if (!path) return '/photos/room-double.webp';
  if (/^https?:\/\//.test(path)) return path;
  if (/^\/uploads\/.+\.(jpe?g|png|webp|jfif)$/i.test(path)) return `${API_BASE}/api/img?src=${encodeURIComponent(path)}&w=${width}`;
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
