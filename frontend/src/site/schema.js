// Structured data (schema.org JSON-LD) for the public website.
// Plain functions with no React or browser code, so the build-time SEO script can use them too.
import { HOTEL, PHOTOS, GOOGLE_RATING } from './hotel.js';

const abs = (p) => (!p ? undefined : /^https?:\/\//i.test(p) ? p : `${HOTEL.url}${p}`);

export const HOTEL_ID = `${HOTEL.url}/#hotel`;
export const SITE_ID = `${HOTEL.url}/#website`;
export const HALL_ID = `${HOTEL.url}/banquet#hall`;

// Small hall, curated for family gatherings. Keep in step with the banquet page.
export const HALL = {
  name: `${HOTEL.name} Banquet Hall`,
  maxGuests: 80,
  phone: HOTEL.phone2,
};

// The hotel as Google understands it. Added to every page.
export const hotelSchema = () => ({
  '@context': 'https://schema.org',
  '@type': 'Hotel',
  '@id': HOTEL_ID,
  name: HOTEL.name,
  alternateName: [`${HOTEL.name} by ${HOTEL.brand}`, 'Bhopal Inn'],
  url: `${HOTEL.url}/`,
  image: [abs(PHOTOS.heroPoster.replace('.webp', '.jpg')), abs(PHOTOS.roomDouble), abs(PHOTOS.roomSuper), abs(PHOTOS.reception)],
  logo: abs('/brand/logo.png'),
  telephone: HOTEL.phone,
  email: HOTEL.email,
  description: `${HOTEL.name} by ${HOTEL.brand} is a ${HOTEL.rooms}-room hotel in Danish Nagar, Bhopal, about 10 minutes from Rani Kamlapati Railway Station, with air-conditioned rooms, free Wi-Fi, a 24-hour front desk and a small banquet hall for family celebrations.`,
  address: {
    '@type': 'PostalAddress',
    streetAddress: HOTEL.address.street,
    addressLocality: HOTEL.address.city,
    addressRegion: HOTEL.address.region,
    postalCode: HOTEL.address.postalCode,
    addressCountry: HOTEL.address.country,
  },
  geo: { '@type': 'GeoCoordinates', latitude: HOTEL.geo.lat, longitude: HOTEL.geo.lng },
  hasMap: HOTEL.mapsUrl,
  openingHoursSpecification: {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    opens: '00:00',
    closes: '23:59',
  },
  checkinTime: '12:00',
  checkoutTime: '11:00',
  numberOfRooms: HOTEL.rooms,
  petsAllowed: false,
  priceRange: '₹₹',
  currenciesAccepted: 'INR',
  paymentAccepted: 'Cash, UPI, Credit Card, Debit Card, Net Banking',
  availableLanguage: ['English', 'Hindi'],
  amenityFeature: [
    'Air-conditioned rooms', 'Free Wi-Fi', '24-hour hot water', '24-hour front desk', 'Free parking',
    'Room service', 'In-house kitchen', 'Banquet hall', 'Couple friendly',
  ].map((name) => ({ '@type': 'LocationFeatureSpecification', name, value: true })),
  containsPlace: { '@id': HALL_ID },
  potentialAction: {
    '@type': 'ReserveAction',
    target: { '@type': 'EntryPoint', urlTemplate: `${HOTEL.url}/booking`, actionPlatform: ['http://schema.org/DesktopWebPlatform', 'http://schema.org/MobileWebPlatform'] },
    result: { '@type': 'LodgingReservation', name: `Stay at ${HOTEL.name}` },
  },
  sameAs: [HOTEL.instagram, GOOGLE_RATING?.url].filter(Boolean),
});

// Lets Google show "Hotel Bhopal Inn" as the site name in results. Homepage only.
export const websiteSchema = () => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': SITE_ID,
  name: HOTEL.name,
  alternateName: 'Bhopal Inn',
  url: `${HOTEL.url}/`,
  inLanguage: 'en-IN',
  publisher: { '@id': HOTEL_ID },
});

export const faqSchema = (faqs) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
});

export const breadcrumbSchema = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${HOTEL.url}${path}` })),
});

export const hallSchema = ({ image } = {}) => ({
  '@context': 'https://schema.org',
  '@type': 'EventVenue',
  '@id': HALL_ID,
  name: HALL.name,
  description: `A small banquet hall at ${HOTEL.name}, Bhopal, for up to ${HALL.maxGuests} guests. Made for birthday parties, anniversaries and family get-togethers, with decoration and in-house catering on request.`,
  url: `${HOTEL.url}/banquet`,
  image: abs(image || PHOTOS.banquet),
  telephone: HALL.phone,
  maximumAttendeeCapacity: HALL.maxGuests,
  address: hotelSchema().address,
  containedInPlace: { '@id': HOTEL_ID },
});

/**
 * One room type. `room` is the shape the rooms API returns (category, title, description, details, amenities);
 * `price` (a number, per night) is only added when it comes from live data, never from a stale copy.
 */
export const roomSchema = ({ room, url, images = [], amenityLabel = (a) => a, price }) => {
  const maxGuests = Number(String(room.details?.maxOccupancy || '').match(/(\d+)\s*guests?/i)?.[1]) || undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'HotelRoom',
    name: room.title,
    description: room.description,
    url,
    image: images.map(abs).filter(Boolean).slice(0, 4),
    bed: room.details?.bedType,
    occupancy: maxGuests ? { '@type': 'QuantitativeValue', maxValue: maxGuests, unitCode: 'C62' } : undefined,
    amenityFeature: (room.amenities || []).map((a) => ({ '@type': 'LocationFeatureSpecification', name: amenityLabel(a), value: true })),
    containedInPlace: { '@id': HOTEL_ID },
    offers: price > 0 ? {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price,
      url: `${HOTEL.url}/booking`,
      availability: 'https://schema.org/InStock',
      priceSpecification: { '@type': 'UnitPriceSpecification', price, priceCurrency: 'INR', unitText: 'night' },
    } : undefined,
  };
};
