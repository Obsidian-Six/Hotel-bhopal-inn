// Facts about the hotel, used across the public website. Edit here and every page follows.
// Relative import with extension so the build-time SEO script (plain Node) can load this file too.
import config from '../config.js';

export const HOTEL = {
  name: 'Hotel Bhopal Inn',
  brand: 'Ten on Ten Stays',
  url: 'https://hotelbhopalinn.com',
  email: 'bhopalinn@gmail.com',
  phone: '+916267276957',
  phoneLabel: '+91 62672 76957',
  phone2: '+919630252729',
  phone2Label: '+91 96302 52729',
  whatsapp: '916267276957',
  instagram: 'https://www.instagram.com/hoteltenontenstays/',
  instagramHandle: '@hoteltenontenstays',
  address: {
    street: '2/213, Danish Nagar, Bagmugaliya',
    city: 'Bhopal',
    region: 'Madhya Pradesh',
    postalCode: '462026',
    country: 'IN',
  },
  geo: { lat: 23.1833, lng: 77.4667 },
  mapsUrl: 'https://maps.google.com/?q=2/213,+Danish+Nagar,+Bagmugaliya,+Bhopal,+Madhya+Pradesh+462026',
  mapsEmbed:
    'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3667.620067597148!2d77.46666671497184!3d23.18333338484967!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x397c43c0d7000001%3A0x2155716d572d4f8!2sDanish%20Nagar%2C%20Bhopal!5e0!3m2!1sen!2sin!4v1714000000000!5m2!1sen!2sin',
  checkIn: '12:00 PM',
  checkOut: '11:00 AM',
  rooms: 16,
};

export const MAIN_LINKS = [
  { to: '/rooms', label: 'Rooms' },
  { to: '/banquet', label: 'Banquet & Events' },
  { to: '/menu', label: 'Order Food' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/offers', label: 'Offers' },
  { to: '/about', label: 'About Us' },
  { to: '/contact', label: 'Contact' },
];

export const addressLine = `${HOTEL.address.street}, ${HOTEL.address.city}, ${HOTEL.address.region} ${HOTEL.address.postalCode}`;
export const waLink = (text) => `https://wa.me/${HOTEL.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

// Real photos of the hotel, shipped with the site (fallbacks when the admin has not uploaded any).
export const PHOTOS = {
  heroPoster: '/photos/hero-poster.webp',
  reception: '/photos/reception.webp',
  roomDouble: '/photos/room-double.webp',
  roomDouble2: '/photos/room-double-2.webp',
  roomSuper: '/photos/room-super.webp',
  roomSuper2: '/photos/room-super-2.webp',
  banquet: '/photos/banquet.webp',
  buffet: '/photos/buffet.webp',
  bathroom: '/photos/bathroom.webp',
  rooftop: '/photos/rooftop-dinner.webp',
};

export const NEARBY = [
  { place: 'Rani Kamlapati Railway Station', time: '10 min' },
  { place: 'DB City Mall', time: '5–10 min' },
  { place: 'Bharat Bhavan', time: '10 min' },
  { place: 'Upper Lake (Bada Talab)', time: '15 min' },
  { place: 'Van Vihar National Park', time: '15–20 min' },
  { place: 'Raja Bhoj Airport', time: '25–30 min' },
];

// Shown under the homepage intro, like a row of small promises.
export const HIGHLIGHTS = [
  { key: 'station', title: '10 min from Rani Kamlapati Station' },
  { key: 'ac', title: 'Fully air-conditioned rooms' },
  { key: 'wifi', title: 'Free high-speed Wi-Fi' },
  { key: 'water', title: '24-hour hot water' },
  { key: 'desk', title: 'Front desk open 24 hours' },
  { key: 'events', title: 'Banquet hall & catering' },
];

export const FAQS = [
  {
    q: 'What are the check-in and check-out times?',
    a: `Check-in is from ${HOTEL.checkIn} and check-out is by ${HOTEL.checkOut}. Early check-in and late check-out depend on availability and may cost extra.`,
  },
  {
    q: 'How far is the hotel from Rani Kamlapati Railway Station?',
    a: 'About 10 minutes by auto-rickshaw or cab. Raja Bhoj Airport is about 25 to 30 minutes away.',
  },
  {
    q: 'Can I pay at the hotel?',
    a: 'Yes, on most dates you can book online and pay at the hotel. On very busy dates we ask you to pay online to confirm the room. The booking page shows which option you have.',
  },
  {
    q: 'What is the cancellation policy?',
    a: 'Free cancellation with a full refund up to 6 days before check-in. Within 6 days of check-in a booking cannot be cancelled or refunded, and no-shows are not refunded. Refunds are processed within 7 working days.',
  },
  {
    q: 'Is breakfast included?',
    a: 'You choose when you book: room only, room with breakfast, or breakfast and dinner. Our kitchen also takes food orders during your stay.',
  },
  {
    q: 'Is Wi-Fi free?',
    a: 'Yes. Free high-speed Wi-Fi is available in every room and the common areas.',
  },
  {
    q: 'Is parking available?',
    a: 'Yes, free parking is available for guests at the hotel.',
  },
  {
    q: 'Can an extra guest stay in my room?',
    a: 'Yes. Up to 3 adults can stay in one room, with the third adult on an extra bed at an extra charge. The booking page adds it for you.',
  },
  {
    q: 'Which payment methods do you accept?',
    a: 'UPI, credit and debit cards, net banking, and cash at the hotel.',
  },
  {
    q: 'Do you have a banquet hall for events?',
    a: 'Yes. Our hall seats up to 80 guests and is made for small gatherings: birthday parties, anniversaries and family get-togethers, with decoration and food from our kitchen on request. For events, call or WhatsApp +91 96302 52729.',
  },
  {
    q: 'Are pets allowed?',
    a: 'Sorry, pets are not allowed at the hotel.',
  },
  {
    q: 'What do I need at check-in?',
    a: 'A valid photo ID for every adult guest, such as Aadhaar, passport, driving licence or voter ID.',
  },
];

// Media stored by the admin panel lives on the API server.
export const mediaUrl = (path) => {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith('/') && !path.startsWith('/uploads/')) return path;
  const base = String(config.API_URL || '').replace(/\/+$/, '');
  return `${base}/${String(path).replace(/^\/+/, '')}`;
};

// Browsers can't show HEIC and some other phone formats.
export const isWebImage = (path) => /\.(jpe?g|png|webp|avif|gif|jfif)$/i.test(String(path || ''));

// Real 5-star guest reviews copied from the hotel's Google profile (Dec 2026).
// Shown on the homepage when the live Google reviews API is not configured.
export const GOOGLE_RATING = { score: 4.8, count: 207, url: 'https://share.google/P2LsnKBirjU8DmZVz' };
export const GOOGLE_REVIEWS = [
  { name: 'Ishan A.', rating: 5, source: 'Google', text: 'Best option near RKMP station I found at this price. Took a cab and reached in under 15 minutes. Vishal was at the desk, got me checked in quickly since my train was early morning. No fuss, clean room, safe property. Will recommend to anyone arriving at Rani Kamlapati.' },
  { name: 'Aditya S. P.', rating: 5, source: 'Google', text: 'Came for our anniversary weekend. Abhishek had arranged a small decoration in the room which honestly blew us away — wasn’t expecting that level of effort from a budget property. Couple-friendly, private, and the staff genuinely went out of their way. Best hotel stay we’ve had in Bhopal so far.' },
  { name: 'Safal M.', rating: 5, source: 'Google', text: 'Travelled from Chennai and wasn’t sure what to expect in Bhopal. But yaar, this place was a pleasant surprise - clean bathroom, hot water, good WiFi. Roshini at reception was very sweet and helpful. Highly recommend for anyone coming from down South!' },
  { name: 'Tarun M.', rating: 5, source: 'Google', text: 'The hotel exceeded my expectations. Check-in was smooth, room service was quick, and the entire team was very professional. The food was delicious and the overall ambiance made the stay relaxing.' },
];
