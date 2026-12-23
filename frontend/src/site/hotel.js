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
  // Separate number for birthday, party and hall enquiries.
  eventsWhatsapp: '919630252729',
  eventsPhoneLabel: '+91 96302 52729',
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
  { to: '/banquet', label: 'Celebrations' },
  { to: '/menu', label: 'Order Food' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/offers', label: 'Offers' },
  { to: '/blog', label: 'Bhopal Guide' },
  { to: '/about', label: 'About Us' },
  { to: '/contact', label: 'Contact' },
];

export const addressLine = `${HOTEL.address.street}, ${HOTEL.address.city}, ${HOTEL.address.region} ${HOTEL.address.postalCode}`;
export const waLink = (text) => `https://wa.me/${HOTEL.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
// Birthday decoration, rooftop party and hall enquiries go to the events number.
export const eventsWaLink = (text = 'Hi, I want to plan an event at Hotel Bhopal Inn.') =>
  `https://wa.me/${HOTEL.eventsWhatsapp}?text=${encodeURIComponent(text)}`;

// Celebrations: curated for small gatherings, not large parties.
// brochure: put a PDF in frontend/public/brochures/ and add its path here to show a download button.
export const CELEBRATIONS = [
  {
    key: 'birthday',
    eyebrow: 'Birthday decoration',
    title: 'A room dressed for their birthday',
    text: 'Balloons, rose petals, candles and a cake table, set up in your room before you walk in. For birthdays, anniversaries and surprise proposals.',
    note: 'Starting from just ₹499',
    image: '/photos/birthday-decoration.webp',
    position: 'center 62%',
    alt: 'Room decorated with Happy Birthday balloons, rose petals and a cake at Hotel Bhopal Inn',
    ask: 'Hi, I want to book a birthday decoration at Hotel Bhopal Inn.',
    brochure: '',
  },
  {
    key: 'rooftop',
    eyebrow: 'Rooftop party',
    title: 'Candlelight on the rooftop',
    text: 'An open-sky rooftop for a private dinner, a small birthday party or an evening with family and friends, with fairy lights, candles and food from our kitchen.',
    note: 'Ideal for couples and small groups',
    image: '/photos/rooftop-dinner.webp',
    alt: 'Candlelit rooftop dinner setup with fairy lights at Hotel Bhopal Inn',
    ask: 'Hi, I want to plan a rooftop party at Hotel Bhopal Inn.',
    brochure: '',
  },
  {
    key: 'hall',
    eyebrow: 'Family hall',
    title: 'A hall for up to 80 guests',
    text: 'A private hall for your family’s big day, a birthday party or an anniversary party. Seating, décor and veg catering arranged by our team.',
    note: 'Hall · up to 80 guests',
    image: '/photos/banquet.webp',
    alt: 'Private hall at Hotel Bhopal Inn set up for a family celebration',
    ask: 'Hi, I want to book the hall at Hotel Bhopal Inn for a family function.',
    brochure: '',
  },
];
export const HALL_GUESTS = 80;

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
  // Road distance from Danish Nagar (OpenStreetMap routing, Dec 2026) and a usual city-traffic time.
  { place: 'Rani Kamlapati Railway Station', time: '5 km · 10–15 min' },
  { place: 'DB City Mall', time: '7 km · 15–20 min' },
  { place: 'Bharat Bhavan', time: '11 km · 25–30 min' },
  { place: 'Upper Lake (Bada Talab)', time: '13 km · 25–35 min' },
  { place: 'Van Vihar National Park', time: '16 km · 35–40 min' },
  { place: 'Raja Bhoj Airport', time: '22 km · 40–50 min' },
];

// Owner's offer (Dec 2026): free breakfast on every room booked on this website. Shown in the top bar,
// the homepage, the booking page, room prices, offers and blog. The booking engine applies it
// (backend/utils/bookingEngine.js, DIRECT_FREE_BREAKFAST).
export const BREAKFAST_OFFER = {
  title: 'Free breakfast on every direct booking',
  short: 'Free breakfast when you book direct',
  text: 'Book any room on our website and breakfast is on us, every morning of your stay, for every guest in the room. No coupon needed.',
  terms: 'For bookings made on hotelbhopalinn.com. Bookings made on other travel websites follow that website’s meal plan.',
};

// Shown under the homepage intro, like a row of small promises.
export const HIGHLIGHTS = [
  { key: 'breakfast', title: 'Free breakfast when you book direct' },
  { key: 'station', title: '10 min from Rani Kamlapati Station' },
  { key: 'ac', title: 'Fully air-conditioned rooms' },
  { key: 'wifi', title: 'Free high-speed Wi-Fi' },
  { key: 'desk', title: 'Front desk open 24 hours' },
  { key: 'events', title: 'Birthday decoration & family hall' },
];

export const FAQS = [
  {
    q: 'What are the check-in and check-out times?',
    a: `Check-in is from ${HOTEL.checkIn} and check-out is by ${HOTEL.checkOut}. Early check-in and late check-out depend on availability and may cost extra.`,
  },
  {
    q: 'Is breakfast included?',
    a: 'Yes, when you book on our website. Breakfast is free with every room booked directly on hotelbhopalinn.com, every morning of your stay, for every guest in the room. You can add dinner when you book. Bookings made on other travel websites follow that website’s meal plan.',
  },
  {
    q: 'How far is the hotel from Rani Kamlapati Railway Station?',
    a: 'About 5 km, which is 10 to 15 minutes by auto-rickshaw or cab. Raja Bhoj Airport is about 22 km away, 40 to 50 minutes depending on traffic.',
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
    a: 'Yes. We have a hall for small gatherings of up to 80 guests, ideal for a family big day, birthday party or anniversary party, with in-house veg catering. We also do birthday room decoration and rooftop parties. WhatsApp +91 96302 52729 to plan yours.',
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
// Full URL for an uploaded file. With a width, photos come resized from /api/img (WebP),
// because some original uploads are 7000px / 18 MB and would make pages and sliders crawl.
export const mediaUrl = (path, width) => {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith('/') && !path.startsWith('/uploads/')) return path;
  const base = String(config.API_URL || '').replace(/\/+$/, '');
  const clean = `/${String(path).replace(/^\/+/, '')}`;
  if (width && /\.(jpe?g|png|webp|jfif)$/i.test(clean)) return `${base}/api/img?src=${encodeURIComponent(clean)}&w=${width}`;
  return `${base}${clean}`;
};

// Browsers can't show HEIC and some other phone formats.
export const isWebImage = (path) => /\.(jpe?g|png|webp|avif|gif|jfif)$/i.test(String(path || ''));

// Real guest reviews copied word for word from the hotel's Google profile (Dec 2026).
// `date` is approximate (Google shows "4 months ago"); the page turns it back into "x months ago".
// Shown on the homepage when the live Google reviews API is not configured.
export const GOOGLE_RATING = { score: 4.8, count: 207, url: 'https://share.google/P2LsnKBirjU8DmZVz' };
// Guest ratings shown in the strip under the homepage film. Add Booking.com, Agoda etc. here when needed
// (outOf: 10 for Booking.com). Numbers from the owner, Dec 2026.
export const PLATFORM_RATINGS = [
  { key: 'google', name: 'Google', score: GOOGLE_RATING.score, outOf: 5, note: `${GOOGLE_RATING.count}+ reviews`, url: GOOGLE_RATING.url },
  { key: 'mmt', name: 'MakeMyTrip', score: 4.2, outOf: 5, note: 'Guest rating' },
];
export const GOOGLE_REVIEWS = [
  { name: 'Ishan Andani', rating: 5, date: '2026-08-14', text: 'Best option near RKMP station I found at this price. Took a cab and reached in under 15 minutes. Vishal was at the desk, got me checked in quickly since my train was early morning. No fuss, clean room, safe property. Will recommend to anyone arriving at Rani Kamlapati.' },
  { name: 'Aditya Singh Parihar', rating: 5, date: '2026-08-14', text: 'Came for our anniversary weekend. Abhishek had arranged a small decoration in the room which honestly blew us away \u2014 wasn\u2019t expecting that level of effort from a budget property. Couple-friendly, private, and the staff genuinely went out of their way. Best hotel stay we\u2019ve had in Bhopal so far.' },
  { name: 'Safal Mishra', rating: 5, date: '2026-08-14', text: 'Travelled from Chennai and wasn\u2019t sure what to expect in Bhopal. But yaar, this place was a pleasant surprise - clean bathroom, hot water, good WiFi. Roshini at reception was very sweet and helpful. Reminded me of proper South Indian hospitality honestly. Highly recommend for anyone coming from down South!' },
  { name: 'Smart Prince', rating: 5, date: '2026-10-14', text: 'Nice and clean rooms very spacious and comfortable. It\u2019s value for money quiet and friendly place with amazing staff' },
  { name: 'Tarun Maithil', rating: 5, date: '2026-08-14', text: 'The hotel exceeded my expectations. Check-in was smooth, room service was quick, and the entire team was very professional. The food was delicious and the overall ambiance made the stay relaxing.' },
  { name: 'Rishabh Pandey', rating: 5, date: '2026-05-14', text: 'I really enjoyed my stay here. The hotel offers a clean and comfortable environment with good service quality. What stood out the most was the receptionist\u2019s behavior\u2014very professional, kind, and always willing to assist. Their support made my stay even more pleasant. I would surely recommend this place to others.' },
];

// Short highlights for a room card: the tags set in Admin > Rooms first, then the amenities, 6 at most.
export const roomTags = (room, max = 6) => {
  const seen = new Set(['breakfast']);
  const out = [];
  for (const t of [...(room.tags || []), ...(room.amenities || [])]) {
    const v = String(t || '').trim();
    if (!v || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
};
