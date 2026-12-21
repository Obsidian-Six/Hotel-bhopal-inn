// One list of every public page: its search title, description, share image and structured data.
// Pages read their SEO from here, and the build step (scripts/seo-prerender.mjs) uses the same list
// to write a ready-made HTML file per page and the sitemap, so the two never drift apart.
// Plain data and functions only, so plain Node can load it.
import { HOTEL, PHOTOS, FAQS } from './hotel.js';
import { breadcrumbSchema, faqSchema, hallSchema, roomSchema, websiteSchema, HALL } from './schema.js';

// Clean addresses for room pages: "Double Deluxe" -> /rooms/double-deluxe
export const roomSlug = (category) => String(category || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const roomPath = (category) => `/rooms/${roomSlug(category)}`;
// Works for both the clean address and the old "/rooms/Double%20Deluxe" one.
export const categoryFromParam = (param) => {
  const s = roomSlug(param);
  const known = ROOMS.find((r) => r.slug === s);
  if (known) return known.category;
  return String(param || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

// The room types, as a fallback for the ready-made HTML. Live prices and photos come from the rooms API.
export const ROOMS = [
  {
    category: 'Double Deluxe',
    title: 'Double Deluxe Room',
    description: 'Our Double Deluxe rooms are designed for comfort and value. Fully air-conditioned with 24-hour hot and cold water, high-speed Wi-Fi, quality bed linen and a complete toiletries set.',
    details: { maxOccupancy: '2 guests', bedType: 'Double / Twin' },
    amenities: ['Air conditioning', 'Free Wi-Fi', '24-hour hot & cold water', 'Smart TV', 'Toiletries kit', 'Quality bed linen'],
    image: PHOTOS.roomDouble,
    seoDescription: 'Double Deluxe Room at Hotel Bhopal Inn, Bhopal: air-conditioned, double or twin bed, free Wi-Fi and smart TV. Free breakfast when you book direct.',
  },
  {
    category: 'Balcony Deluxe',
    title: 'Balcony Deluxe Room',
    description: 'A Deluxe room with its own private balcony and city views. All our standard comforts plus an outdoor space for morning tea or an evening wind-down.',
    details: { maxOccupancy: '2 guests', bedType: 'Double' },
    amenities: ['Air conditioning', 'Free Wi-Fi', '24-hour hot & cold water', 'Smart TV', 'Toiletries kit', 'Quality bed linen', 'Private balcony'],
    image: PHOTOS.roomDouble2,
    seoDescription: 'Balcony Deluxe Room at Hotel Bhopal Inn, Bhopal: AC room with a private balcony and city view, free Wi-Fi and hot water. Free breakfast when you book direct.',
  },
  {
    category: 'Super Deluxe',
    title: 'Super Deluxe Room',
    description: 'Our largest rooms, with premium furnishings, extra floor space, superior bed linen and a hair dryer. Room for up to 3 guests with an extra bed.',
    details: { maxOccupancy: '2–3 guests', bedType: 'King / Double' },
    amenities: ['Air conditioning', 'Free Wi-Fi', '24-hour hot & cold water', 'Smart TV', 'Toiletries kit', 'Quality bed linen', 'Hair dryer'],
    image: PHOTOS.roomSuper,
    seoDescription: 'Super Deluxe Room at Hotel Bhopal Inn, Bhopal: our largest AC room, king bed, up to 3 guests, free Wi-Fi and hair dryer. Free breakfast when you book direct.',
  },
].map((r) => ({ ...r, slug: roomSlug(r.category) }));

// Link previews (WhatsApp, Facebook) get a 1200x630 JPEG cut from the same photo, under 300 KB.
export const ogImage = (img) => {
  const m = /^\/photos\/([\w-]+)\.(webp|jpe?g)$/.exec(img || '');
  return m ? `/og/${m[1]}.jpg` : img;
};

const crumbs = (...items) => breadcrumbSchema([['Home', '/'], ...items]);

/**
 * Every public, indexable page.
 * h1 / intro / links are the plain-HTML version of the page that search engines and link previews read
 * before the app loads; the app then draws the full page over it.
 */
export const PAGES = [
  {
    path: '/',
    title: 'Hotel Bhopal Inn | Hotel near Rani Kamlapati Station, Bhopal',
    description: 'Official site of Hotel Bhopal Inn, Danish Nagar, Bhopal. AC rooms, free Wi-Fi, 10 min from Rani Kamlapati Station. Free breakfast when you book direct.',
    image: PHOTOS.heroPoster.replace('.webp', '.jpg'),
    h1: 'Hotel Bhopal Inn, Danish Nagar, Bhopal',
    intro: 'A 16-room hotel 10 minutes from Rani Kamlapati Railway Station, with air-conditioned rooms, free Wi-Fi, 24-hour hot water, a 24-hour front desk and a small banquet hall for birthdays and family celebrations. Every room booked on our own website comes with free breakfast and our best rate.',
    schema: () => [websiteSchema(), faqSchema(FAQS.slice(0, 6))],
    changefreq: 'weekly', priority: 1.0,
  },
  {
    path: '/rooms',
    title: 'AC Rooms in Bhopal | Deluxe Rooms at Hotel Bhopal Inn',
    description: 'Double Deluxe, Balcony Deluxe and Super Deluxe rooms at Hotel Bhopal Inn, Bhopal. AC, free Wi-Fi and smart TV. Free breakfast when you book direct.',
    image: PHOTOS.roomSuper,
    h1: 'Rooms at Hotel Bhopal Inn, Bhopal',
    intro: 'Three types of air-conditioned room, all with free Wi-Fi, 24-hour hot water, a smart TV and fresh linen. Book any of them on our website and breakfast is free.',
    schema: () => [crumbs(['Rooms', '/rooms'])],
    changefreq: 'weekly', priority: 0.9,
  },
  ...ROOMS.map((r) => ({
    path: roomPath(r.category),
    title: `${r.title} in Bhopal | Hotel Bhopal Inn`,
    description: r.seoDescription,
    image: r.image,
    h1: r.title,
    intro: r.description,
    schema: () => [crumbs(['Rooms', '/rooms'], [r.title, roomPath(r.category)]), roomSchema({ room: r, url: `${HOTEL.url}${roomPath(r.category)}`, images: [r.image] })],
    changefreq: 'weekly', priority: 0.8,
    room: r,
  })),
  {
    path: '/booking',
    title: 'Book Direct: Free Breakfast & Best Rate | Hotel Bhopal Inn',
    description: 'Book Hotel Bhopal Inn, Bhopal on our official website: free breakfast with every room, our lowest rate, no booking fees, and pay at the hotel on most dates.',
    image: PHOTOS.roomDouble,
    h1: 'Book your stay at Hotel Bhopal Inn',
    intro: 'Pick your dates to see live room availability and prices. Every room booked on our own website comes with free breakfast and our best rate.',
    schema: () => [crumbs(['Book your stay', '/booking'])],
    changefreq: 'daily', priority: 0.9,
  },
  {
    path: '/banquet',
    title: 'Birthday Decoration & Rooftop Party in Bhopal | Hotel Bhopal Inn',
    description: `Birthday room decoration from ₹499, rooftop parties and a family hall for up to ${HALL.maxGuests} guests in Danish Nagar, Bhopal. WhatsApp ${HOTEL.phone2Label} to plan.`,
    image: PHOTOS.banquet,
    h1: 'Birthday decoration, rooftop parties and a family hall in Bhopal',
    intro: `A hall for up to ${HALL.maxGuests} guests, made for small gatherings: birthday parties, anniversaries and family days. Birthday room decoration and rooftop parties too. Food from our own kitchen. For event bookings, WhatsApp or call ${HOTEL.phone2Label}.`,
    schema: () => [crumbs(['Celebrations', '/banquet']), hallSchema()],
    changefreq: 'monthly', priority: 0.8,
  },
  {
    path: '/menu',
    title: 'Food Menu & Room Service | Hotel Bhopal Inn, Bhopal',
    description: 'The food menu at Hotel Bhopal Inn, Bhopal: breakfast, thalis, main course, biryani, snacks, pizza and drinks, fresh from our kitchen to your room.',
    image: PHOTOS.buffet,
    h1: 'Food menu at Hotel Bhopal Inn',
    intro: 'Fresh, home-style food from our kitchen: breakfast, thalis, main course, biryani, snacks and drinks.',
    schema: () => [crumbs(['Food Menu', '/menu'])],
    changefreq: 'weekly', priority: 0.6,
  },
  {
    path: '/offers',
    title: 'Free Breakfast Hotel Offer in Bhopal | Hotel Bhopal Inn',
    description: 'Free breakfast on every room booked on our website, plus our lowest rate, no booking fees and pay at hotel on most dates. Hotel Bhopal Inn, Bhopal.',
    image: PHOTOS.rooftop,
    h1: 'Offers at Hotel Bhopal Inn',
    intro: 'Free breakfast on every room booked on our own website, every morning of your stay. Plus our latest deals on rooms and celebrations.',
    schema: () => [crumbs(['Offers', '/offers'])],
    changefreq: 'weekly', priority: 0.7,
  },
  {
    path: '/gallery',
    title: 'Photos of Hotel Bhopal Inn | Rooms, Lobby & Banquet Hall',
    description: 'Real photos of Hotel Bhopal Inn in Danish Nagar, Bhopal: our rooms, bathrooms, reception, rooftop and banquet hall.',
    image: PHOTOS.reception,
    h1: 'Photos of Hotel Bhopal Inn',
    intro: 'Real photos of our rooms, bathrooms, reception and banquet hall.',
    schema: () => [crumbs(['Gallery', '/gallery'])],
    changefreq: 'monthly', priority: 0.6,
  },
  {
    path: '/about',
    title: 'About Hotel Bhopal Inn by Ten on Ten Stays, Bhopal',
    description: `Hotel Bhopal Inn by Ten on Ten Stays is a ${HOTEL.rooms}-room hotel in Danish Nagar, Bhopal, for business travellers, families and couples. Clean, comfortable, good value.`,
    image: PHOTOS.reception,
    h1: 'About Hotel Bhopal Inn',
    intro: `A ${HOTEL.rooms}-room hotel by Ten on Ten Stays in Danish Nagar, Bhopal, for business travellers, families, couples and guests in transit.`,
    schema: () => [crumbs(['About Us', '/about'])],
    changefreq: 'yearly', priority: 0.5,
  },
  {
    path: '/contact',
    title: 'Contact Hotel Bhopal Inn | Phone, WhatsApp & Directions',
    description: `Call ${HOTEL.phoneLabel} or WhatsApp Hotel Bhopal Inn. ${HOTEL.address.street}, Bhopal ${HOTEL.address.postalCode}, 10 minutes from Rani Kamlapati Railway Station.`,
    image: PHOTOS.reception,
    h1: 'Contact Hotel Bhopal Inn',
    intro: `Rooms: ${HOTEL.phoneLabel}. Banquet and events: ${HOTEL.phone2Label}. Email ${HOTEL.email}. Address: ${HOTEL.address.street}, ${HOTEL.address.city}, ${HOTEL.address.region} ${HOTEL.address.postalCode}.`,
    schema: () => [crumbs(['Contact', '/contact'])],
    changefreq: 'yearly', priority: 0.6,
  },
  {
    path: '/faq',
    title: 'FAQ: Check-in, Cancellation & Parking | Hotel Bhopal Inn',
    description: 'Answers about staying at Hotel Bhopal Inn, Bhopal: check-in and check-out times, cancellation, pay at hotel, breakfast, Wi-Fi, parking and the banquet hall.',
    image: PHOTOS.reception,
    h1: 'Questions and answers',
    intro: 'Check-in times, cancellation, payment, breakfast, parking and more.',
    faqs: FAQS,
    schema: () => [faqSchema(FAQS), crumbs(['FAQ', '/faq'])],
    changefreq: 'monthly', priority: 0.5,
  },
  {
    path: '/privacy',
    title: 'Privacy Policy | Hotel Bhopal Inn',
    description: 'How Hotel Bhopal Inn collects, uses and protects your information when you use our website or stay with us.',
    h1: 'Privacy Policy',
    changefreq: 'yearly', priority: 0.2,
  },
  {
    path: '/terms',
    title: 'Terms & Conditions | Hotel Bhopal Inn',
    description: 'The terms that apply when you use the Hotel Bhopal Inn website or book a stay with us.',
    h1: 'Terms & Conditions',
    changefreq: 'yearly', priority: 0.2,
  },
  {
    path: '/refund',
    title: 'Refund & Cancellation Policy | Hotel Bhopal Inn',
    description: 'Cancellation and refund rules for stays at Hotel Bhopal Inn, Bhopal: free cancellation up to 6 days before check-in.',
    h1: 'Refund & Cancellation Policy',
    changefreq: 'yearly', priority: 0.2,
  },
];

export const PAGE = Object.fromEntries(PAGES.map((p) => [p.path, p]));

// What a page passes to useSeo.
export const seoFor = (path) => {
  const p = PAGE[path];
  return { title: p.title, description: p.description, path: p.path, image: ogImage(p.image), schema: p.schema ? p.schema() : undefined };
};

// Pages that work but should never be in search results (private or one-off).
export const NOINDEX_PATHS = ['/my-bookings', '/booking/confirmed', '/admin', '/super-admin', '/admin-login', '/super-admin-login', '/team'];
