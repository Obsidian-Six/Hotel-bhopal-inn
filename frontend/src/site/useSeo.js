import { useEffect } from 'react';
import { HOTEL, PHOTOS, addressLine } from './hotel';

const upsert = (selector, make) => {
  let el = document.head.querySelector(selector);
  const created = !el;
  if (!el) { el = make(); document.head.appendChild(el); }
  return { el, created };
};

const setMeta = (attr, key, content) => {
  const { el, created } = upsert(`meta[${attr}="${key}"]`, () => {
    const m = document.createElement('meta');
    m.setAttribute(attr, key);
    return m;
  });
  const old = el.getAttribute('content');
  el.setAttribute('content', content);
  return () => (created ? el.remove() : el.setAttribute('content', old));
};

// The hotel as Google understands it. Added to every page.
export const hotelSchema = () => ({
  '@context': 'https://schema.org',
  '@type': 'Hotel',
  '@id': `${HOTEL.url}/#hotel`,
  name: HOTEL.name,
  url: HOTEL.url,
  image: [`${HOTEL.url}${PHOTOS.heroPoster}`, `${HOTEL.url}${PHOTOS.roomDouble}`, `${HOTEL.url}${PHOTOS.reception}`],
  logo: `${HOTEL.url}/brand/logo.png`,
  telephone: HOTEL.phone,
  email: HOTEL.email,
  description: `${HOTEL.name} by ${HOTEL.brand}: air-conditioned rooms, free Wi-Fi, birthday decoration and a family hall in Danish Nagar, 10 minutes from Rani Kamlapati Railway Station, Bhopal.`,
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
  checkinTime: '12:00',
  checkoutTime: '11:00',
  numberOfRooms: HOTEL.rooms,
  petsAllowed: false,
  priceRange: '₹₹',
  currenciesAccepted: 'INR',
  paymentAccepted: 'Cash, UPI, Credit Card, Debit Card, Net Banking',
  amenityFeature: ['Air conditioning', 'Free Wi-Fi', '24-hour hot water', '24-hour front desk', 'Free parking', 'Event hall', 'Room service']
    .map((name) => ({ '@type': 'LocationFeatureSpecification', name, value: true })),
  sameAs: [HOTEL.instagram],
});

/**
 * Title, description, canonical link, social preview and structured data for one page.
 * `schema` is extra JSON-LD (an object or a list) on top of the hotel itself.
 */
export default function useSeo({ title, description, path, image, schema, noindex = false }) {
  const schemaKey = schema ? JSON.stringify(schema) : '';
  useEffect(() => {
    const prevTitle = document.title;
    document.title = title;
    const url = `${HOTEL.url}${path ?? window.location.pathname}`;
    const img = image ? (image.startsWith('http') ? image : `${HOTEL.url}${image}`) : `${HOTEL.url}${PHOTOS.heroPoster.replace('.webp', '.jpg')}`;

    const undo = [
      setMeta('name', 'description', description),
      setMeta('name', 'robots', noindex ? 'noindex, follow' : 'index, follow'),
      setMeta('property', 'og:title', title),
      setMeta('property', 'og:description', description),
      setMeta('property', 'og:url', url),
      setMeta('property', 'og:image', img),
      setMeta('property', 'og:type', 'website'),
      setMeta('property', 'og:site_name', HOTEL.name),
      setMeta('name', 'twitter:card', 'summary_large_image'),
    ];

    const { el: canon, created: canonNew } = upsert('link[rel="canonical"]', () => {
      const l = document.createElement('link');
      l.setAttribute('rel', 'canonical');
      return l;
    });
    const oldHref = canon.getAttribute('href');
    canon.setAttribute('href', url);

    const ld = document.createElement('script');
    ld.type = 'application/ld+json';
    ld.dataset.page = '1';
    const extra = schema ? (Array.isArray(schema) ? schema : [schema]) : [];
    ld.textContent = JSON.stringify([hotelSchema(), ...extra]);
    document.head.querySelectorAll('script[data-page="1"]').forEach((s) => s.remove());
    document.head.appendChild(ld);

    return () => {
      document.title = prevTitle;
      undo.forEach((u) => u());
      if (canonNew) canon.remove(); else canon.setAttribute('href', oldHref);
      ld.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description, path, image, noindex, schemaKey]);
}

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

export { addressLine };
