import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Wind, Wifi, ShowerHead, Tv, Coffee, UtensilsCrossed, Sparkles, BedDouble, Users, Car, Clock, Fan, Check,
} from 'lucide-react';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import useApi from '@/site/useApi';
import Lightbox from '@/site/Lightbox';
import { PageHero, Reveal, SectionIntro, Spinner } from '@/site/ui';
import { BookDirect, RoomCard } from '@/site/sections';
import { HOTEL, PHOTOS, mediaUrl, isWebImage } from '@/site/hotel';
import { inr } from '@/components/booking/bookingUtils';

const amenityIcon = (name) => {
  const a = name.toLowerCase();
  if (a.includes('wi')) return Wifi;
  if (a === 'ac' || a.includes('air')) return Wind;
  if (a.includes('water') || a.includes('shower')) return ShowerHead;
  if (a.includes('tv')) return Tv;
  if (a.includes('tea') || a.includes('coffee') || a.includes('kettle')) return Coffee;
  if (a.includes('service') || a.includes('food')) return UtensilsCrossed;
  if (a.includes('linen') || a.includes('bed')) return BedDouble;
  if (a.includes('family')) return Users;
  if (a.includes('parking')) return Car;
  if (a.includes('dryer')) return Fan;
  if (a.includes('24')) return Clock;
  return Sparkles;
};

const amenityLabel = (name) => ({ AC: 'Air conditioning', 'Wi-Fi': 'Free high-speed Wi-Fi', 'Hot Water': '24-hour hot & cold water', TV: 'Smart TV', Toiletries: 'Toiletries kit', 'Premium Linen': 'Quality bed linen' }[name] || name);

const RULES = [
  `Check-in from ${HOTEL.checkIn}, check-out by ${HOTEL.checkOut}`,
  'Valid photo ID for every adult guest',
  'Free cancellation up to 6 days before check-in',
  'Pay at the hotel on most dates',
];

const RoomDetail = () => {
  const { category } = useParams();
  const { data: room, loading } = useApi(`/api/rooms/${encodeURIComponent(category)}`, null);
  const { data: all } = useApi('/api/rooms', []);
  const [viewer, setViewer] = useState(null);

  const ok = room && room._id;
  const paths = ok ? (room.images || []).filter(isWebImage) : [];
  const images = paths.map((p) => mediaUrl(p, 1600));
  const thumbs = paths.map((p) => mediaUrl(p, 960));
  const others = (Array.isArray(all) ? all : []).filter((r) => r.isActive !== false && r.category !== category);

  useSeo({
    title: ok ? `${room.title} in Bhopal | Hotel Bhopal Inn` : 'Room | Hotel Bhopal Inn, Bhopal',
    description: ok
      ? `${room.title} at Hotel Bhopal Inn, Bhopal${room.details?.startingPrice ? `, from ${inr(room.details.startingPrice)} a night` : ''}. ${room.description || ''}`.slice(0, 300)
      : 'Air-conditioned rooms at Hotel Bhopal Inn, Danish Nagar, Bhopal.',
    path: `/rooms/${category}`,
    image: images[0],
    noindex: !loading && !ok,
    schema: ok ? [
      breadcrumbSchema([['Home', '/'], ['Rooms', '/rooms'], [room.title, `/rooms/${category}`]]),
      {
        '@context': 'https://schema.org',
        '@type': 'HotelRoom',
        name: room.title,
        description: room.description,
        image: images.slice(0, 4),
        bed: room.details?.bedType,
        occupancy: room.details?.maxOccupancy ? { '@type': 'QuantitativeValue', description: room.details.maxOccupancy } : undefined,
        amenityFeature: (room.amenities || []).map((a) => ({ '@type': 'LocationFeatureSpecification', name: amenityLabel(a), value: true })),
        containedInPlace: { '@id': `${HOTEL.url}/#hotel` },
        offers: room.details?.startingPrice ? {
          '@type': 'Offer', priceCurrency: 'INR', price: room.details.startingPrice, url: `${HOTEL.url}/booking`,
          priceSpecification: { '@type': 'UnitPriceSpecification', price: room.details.startingPrice, priceCurrency: 'INR', unitText: 'night' },
        } : undefined,
      },
    ] : undefined,
  });

  if (loading && !ok) return <SiteLayout><Spinner className="py-40" /></SiteLayout>;
  if (!ok) {
    return (
      <SiteLayout>
        <section className="section text-center wrap">
          <h1 className="display-lg">We could not find that room</h1>
          <p className="lead mt-5">It may have been renamed. Here are all our rooms.</p>
          <Link to="/rooms" className="pill-clay mt-8">See all rooms</Link>
        </section>
      </SiteLayout>
    );
  }

  const facts = [['Bed', room.details?.bedType], ['Guests', room.details?.maxOccupancy], ['View', room.details?.view]].filter(([, v]) => v);

  return (
    <SiteLayout overlay>
      <PageHero image={images[0] || PHOTOS.roomDouble} eyebrow="Rooms" title={room.title}>
        {room.details?.startingPrice > 0 && <>From {inr(room.details.startingPrice)} a night, taxes included</>}
      </PageHero>

      <section className="section">
        <div className="wrap grid gap-14 lg:grid-cols-[1.3fr_1fr] lg:gap-24">
          <div>
            <SectionIntro align="left" eyebrow="About this room" title="Everything you need, nothing you don’t" size="md">
              {room.description && <p>{room.description}</p>}
            </SectionIntro>
            {facts.length > 0 && (
              <Reveal>
                <dl className="mt-10 grid grid-cols-3 gap-6 border-y border-line py-6">
                  {facts.map(([k, v]) => <div key={k}><dt className="text-[13px] text-ink-soft">{k}</dt><dd className="mt-1 text-[16px]">{v}</dd></div>)}
                </dl>
              </Reveal>
            )}
            {room.amenities?.length > 0 && (
              <Reveal>
                <h2 className="eyebrow mt-12 mb-6">In your room</h2>
                <ul className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
                  {room.amenities.map((a) => {
                    const Icon = amenityIcon(a);
                    return <li key={a} className="flex items-center gap-3 text-[16px]"><Icon size={22} strokeWidth={1.1} className="shrink-0" /> {amenityLabel(a)}</li>;
                  })}
                </ul>
              </Reveal>
            )}
          </div>

          <Reveal as="aside" className="lg:sticky lg:top-28 self-start rounded-[28px] bg-sand p-8 sm:p-10">
            {room.details?.startingPrice > 0 && (
              <p className="text-[15px] text-ink-soft">From <span className="font-display text-[40px] text-ink">{inr(room.details.startingPrice)}</span> / night</p>
            )}
            <p className="mt-2 text-[15px] text-ink-soft">Best rate on our website. No booking fees.</p>
            <Link to="/booking" state={{ roomId: room._id }} className="pill-clay mt-7 w-full">Check dates & book</Link>
            <ul className="mt-8 space-y-3 text-[15px]">
              {RULES.map((r) => <li key={r} className="flex gap-3"><Check size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-clay" /> {r}</li>)}
            </ul>
          </Reveal>
        </div>
      </section>

      {images.length > 1 && (
        <section className="pb-24 sm:pb-32" aria-label="Room photos">
          <div className={`wrap grid grid-cols-2 gap-3 sm:gap-4 ${images.length >= 3 ? 'lg:grid-cols-3' : ''}`}>
            {images.map((src, i) => (
              <button
                key={src}
                type="button"
                onClick={() => setViewer(i)}
                className={`group relative overflow-hidden rounded-[22px] bg-sand ${i === 0 && images.length >= 3 ? 'col-span-2 row-span-2 aspect-[4/3] lg:aspect-auto' : 'aspect-[4/3]'}`}
                aria-label={`Open photo ${i + 1} of ${room.title}`}
              >
                <img src={thumbs[i]} alt={`${room.title} photo ${i + 1}`} loading="lazy" className="img-cover transition-transform duration-700 group-hover:scale-[1.04]" />
              </button>
            ))}
          </div>
          <Lightbox items={images.map((src, i) => ({ src, alt: `${room.title} photo ${i + 1}` }))} index={viewer} onChange={setViewer} />
        </section>
      )}

      <BookDirect title={`Book the ${room.title}`} eyebrow="Pick your dates" roomId={room._id} />

      {others.length > 0 && (
        <section className="section">
          <div className="wrap">
            <SectionIntro eyebrow="More rooms" title="You may also like" />
            <div className={`mt-16 grid gap-16 md:grid-cols-2 md:gap-10 ${others.length > 2 ? 'lg:grid-cols-3' : ''}`}>
              {others.map((r) => <RoomCard key={r._id} room={r} />)}
            </div>
          </div>
        </section>
      )}
    </SiteLayout>
  );
};

export default RoomDetail;
