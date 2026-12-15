import { useEffect } from 'react';
import { HOTEL, addressLine } from './hotel';
import { hotelSchema, faqSchema, breadcrumbSchema } from './schema';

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

/**
 * Title, description, canonical link, social preview and structured data for one page.
 * `schema` is extra JSON-LD (an object or a list) on top of the hotel itself.
 */
export default function useSeo({ title, description, path, image, schema, noindex = false }) {
  const schemaKey = schema ? JSON.stringify(schema) : '';
  useEffect(() => {
    const prevTitle = document.title;
    document.title = title;
    // Canonical: always the clean address (no query string, no trailing slash).
    const url = `${HOTEL.url}${(path ?? window.location.pathname).replace(/(.)\/+$/, '$1')}`;
    const img = image ? (image.startsWith('http') ? image : `${HOTEL.url}${image}`) : `${HOTEL.url}/og/hero-poster.jpg`;

    const undo = [
      setMeta('name', 'description', description),
      setMeta('name', 'robots', noindex ? 'noindex, follow' : 'index, follow'),
      setMeta('property', 'og:title', title),
      setMeta('property', 'og:description', description),
      setMeta('property', 'og:url', url),
      setMeta('property', 'og:image', img),
      setMeta('property', 'og:type', 'website'),
      setMeta('property', 'og:site_name', HOTEL.name),
      setMeta('property', 'og:locale', 'en_IN'),
      setMeta('property', 'og:image:alt', title),
      setMeta('name', 'twitter:card', 'summary_large_image'),
      setMeta('name', 'twitter:title', title),
      setMeta('name', 'twitter:description', description),
      setMeta('name', 'twitter:image', img),
    ];

    const { el: canon, created: canonNew } = upsert('link[rel="canonical"]', () => {
      const l = document.createElement('link');
      l.setAttribute('rel', 'canonical');
      return l;
    });
    const oldHref = canon.getAttribute('href');
    // A page that should not be indexed gets no canonical (Google treats the two as conflicting signals).
    if (noindex) canon.removeAttribute('href'); else canon.setAttribute('href', url);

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
      if (canonNew) canon.remove(); else if (oldHref) canon.setAttribute('href', oldHref);
      ld.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description, path, image, noindex, schemaKey]);
}

export { addressLine, hotelSchema, faqSchema, breadcrumbSchema };
