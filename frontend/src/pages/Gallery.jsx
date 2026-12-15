import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import useApi from '@/site/useApi';
import Lightbox from '@/site/Lightbox';
import { PageHero, Reveal, SectionIntro, Spinner } from '@/site/ui';
import { PHOTOS, mediaUrl, isWebImage } from '@/site/hotel';

// Real photos shipped with the site, used only if the admin gallery is empty.
const FALLBACK = [
  { src: PHOTOS.reception, alt: 'Reception and lobby', category: 'Hotel' },
  { src: PHOTOS.roomDouble, alt: 'Double Deluxe Room', category: 'Rooms' },
  { src: PHOTOS.roomSuper, alt: 'Super Deluxe Room', category: 'Rooms' },
  { src: PHOTOS.bathroom, alt: 'Bathroom', category: 'Rooms' },
  { src: PHOTOS.banquet, alt: 'Banquet hall', category: 'Events' },
  { src: PHOTOS.buffet, alt: 'Buffet setup', category: 'Events' },
];

const Gallery = () => {
  const { data, loading } = useApi('/api/event-gallery', []);
  const [cat, setCat] = useState('All');
  const [viewer, setViewer] = useState(null);

  const all = useMemo(() => {
    const list = (Array.isArray(data) ? data : [])
      .filter((g) => isWebImage(g.imageUrl))
      .map((g) => ({ src: mediaUrl(g.imageUrl, 1600), thumb: mediaUrl(g.imageUrl, 960), alt: g.title || 'Hotel Bhopal Inn', caption: g.title, category: g.category || 'Hotel' }));
    return list.length ? list : (loading ? [] : FALLBACK.map((f) => ({ ...f, caption: f.alt })));
  }, [data, loading]);
  const cats = ['All', ...new Set(all.map((p) => p.category))];
  const shown = cat === 'All' ? all : all.filter((p) => p.category === cat);

  useSeo({
    title: 'Photo Gallery | Rooms, Lobby & Banquet Hall | Hotel Bhopal Inn, Bhopal',
    description: 'Real photos of Hotel Bhopal Inn in Danish Nagar, Bhopal: our rooms, bathrooms, reception and banquet hall.',
    path: '/gallery',
    image: PHOTOS.reception,
    schema: breadcrumbSchema([['Home', '/'], ['Gallery', '/gallery']]),
  });

  return (
    <SiteLayout overlay>
      <PageHero image={PHOTOS.reception} eyebrow="Gallery" title="Take a look around" height="short" />

      <section className="section">
        <div className="wrap">
          <SectionIntro title="Real photos of our hotel">
            <p>Our rooms, reception and banquet hall, just as you will find them when you arrive.</p>
          </SectionIntro>

          {cats.length > 2 && (
            <div role="tablist" aria-label="Photo categories" className="mt-12 flex flex-wrap justify-center gap-2">
              {cats.map((c) => (
                <button
                  key={c}
                  role="tab"
                  aria-selected={cat === c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={`rounded-full px-5 py-2.5 text-[15px] transition-colors ${cat === c ? 'bg-ink text-ivory' : 'border border-line hover:border-ink'}`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}

          {loading && !all.length ? <Spinner /> : (
            <div className="mt-12 columns-1 gap-4 sm:columns-2 lg:columns-3">
              {shown.map((p, i) => (
                <Reveal key={p.src} className="mb-4 break-inside-avoid">
                  <button type="button" onClick={() => setViewer(i)} className="group block w-full overflow-hidden rounded-[22px] bg-sand text-left" aria-label={`Open photo: ${p.alt}`}>
                    <img src={p.thumb || p.src} alt={p.alt} loading="lazy" className="w-full h-auto transition-transform duration-700 group-hover:scale-[1.03]" />
                  </button>
                  {p.caption && <p className="mt-3 text-[15px] text-ink-soft">{p.caption}</p>}
                </Reveal>
              ))}
            </div>
          )}
          <Lightbox items={shown} index={viewer} onChange={setViewer} />
        </div>
      </section>

      <section className="section-sm bg-linen text-center">
        <div className="wrap">
          <h2 className="display-md">Like what you see?</h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/booking" className="pill-clay">Book your stay</Link>
            <Link to="/rooms" className="pill-line">See the rooms</Link>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
};

export default Gallery;
