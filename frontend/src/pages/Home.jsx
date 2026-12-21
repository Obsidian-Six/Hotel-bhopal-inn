import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import useEmblaCarousel from 'embla-carousel-react';
import {
  TrainFront, AirVent, Wifi, ShowerHead, ConciergeBell, PartyPopper, ArrowLeft, ArrowRight, Coffee,
} from 'lucide-react';
import useApi from '@/site/useApi';
import SiteLayout from '@/site/SiteLayout';
import HeroVideo from '@/site/HeroVideo';
import useSeo from '@/site/useSeo';
import { seoFor } from '@/site/seoPages';
import { Reveal, RevealImg, SectionIntro, Accordion, InstagramIcon, WhatsAppIcon } from '@/site/ui';
import { HOTEL, PHOTOS, HIGHLIGHTS, FAQS, CELEBRATIONS, HALL_GUESTS, eventsWaLink, mediaUrl, isWebImage } from '@/site/hotel';
import { BookDirect, RoomCard, OfferCard, Location, QuickSearch, RatingsStrip, BreakfastOffer } from '@/site/sections';
import GoogleReviews from '@/site/GoogleReviews';

const ICONS = { breakfast: Coffee, station: TrainFront, ac: AirVent, wifi: Wifi, water: ShowerHead, desk: ConciergeBell, events: PartyPopper };

/* ---------- 1. Intro: who we are, in a few calm lines ---------- */
const Intro = () => (
  <section className="section">
    <div className="wrap">
      <Reveal className="text-center max-w-4xl mx-auto">
        <p className="eyebrow mb-6">Welcome to Hotel Bhopal Inn</p>
        <h2 className="display-lg">Rest easy in the heart of Bhopal</h2>
        <div className="lead mt-7 max-w-3xl mx-auto space-y-5">
          <p>
            A short ride from Rani Kamlapati Railway Station, Hotel Bhopal Inn is a quiet, clean and friendly place to stay,
            whether you are here for work, family, or a celebration. Cool rooms, hot water at any hour, fast Wi-Fi and a team that is always awake when you are.
          </p>
          <p>Simple comforts, done well.</p>
        </div>
      </Reveal>

      <ul className="mt-16 sm:mt-20 grid grid-cols-2 gap-y-12 gap-x-6 sm:grid-cols-3 lg:grid-cols-6">
        {HIGHLIGHTS.map((h, i) => {
          const Icon = ICONS[h.key];
          return (
            <Reveal as="li" key={h.key} delay={i * 0.06} className="flex flex-col items-center text-center">
              <Icon size={46} strokeWidth={0.9} className="text-ink" aria-hidden="true" />
              <span className="mt-4 text-[15px] leading-snug max-w-[13rem]">{h.title}</span>
            </Reveal>
          );
        })}
      </ul>
    </div>
  </section>
);

/* ---------- 2. Book direct: see site/sections ---------- */

/* ---------- 3. Big full-width slides: Stay, Celebrate, Dine ---------- */
const PILLARS = [
  {
    title: 'Stay', line: 'Your calm base in Bhopal', text: 'Air-conditioned rooms with soft beds, hot showers and fast Wi-Fi.',
    image: PHOTOS.roomSuper, primary: { to: '/booking', label: 'Book your stay' }, secondary: { to: '/rooms', label: 'Discover our rooms' },
  },
  {
    title: 'Celebrate', line: 'Small celebrations, done beautifully', text: 'Birthday decoration, candlelight rooftop parties and a family hall for up to 80 guests.',
    image: PHOTOS.rooftop, primary: { to: '/banquet#enquire', label: 'Plan your event' }, secondary: { to: '/banquet', label: 'See celebrations' },
  },
  {
    title: 'Dine', line: 'Home-style food, made fresh', text: 'Our kitchen cooks for your room, your table and your guests.',
    image: PHOTOS.buffet, primary: { to: '/menu', label: 'Order food' }, secondary: { to: '/gallery', label: 'See the gallery' },
  },
];

const Pillars = () => {
  const [ref, api] = useEmblaCarousel({ loop: true, duration: 32 });
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (!api) return;
    const on = () => setIdx(api.selectedScrollSnap());
    api.on('select', on);
    return () => api.off('select', on);
  }, [api]);
  const prev = useCallback(() => api?.scrollPrev(), [api]);
  const next = useCallback(() => api?.scrollNext(), [api]);

  return (
    <section className="relative bg-ink text-white" aria-roledescription="carousel" aria-label="What we offer">
      <div ref={ref} className="overflow-hidden">
        <div className="flex">
          {PILLARS.map((p, i) => (
            <div key={p.title} className="relative min-w-0 flex-[0_0_100%] h-[92svh] min-h-[600px]" aria-roledescription="slide" aria-label={`${i + 1} of ${PILLARS.length}`}>
              <img src={p.image} alt="" loading="lazy" className="img-cover" />
              <div className="absolute inset-0 bg-black/40" />
              <div className="relative h-full wrap flex flex-col items-center justify-center text-center">
                <h2 className="font-display text-[72px] sm:text-[110px] lg:text-[140px] leading-none">{p.title}</h2>
                <p className="mt-6 font-display text-[24px] sm:text-[30px]">{p.line}</p>
                <p className="mt-4 max-w-xl text-[17px] sm:text-[19px] text-white/90">{p.text}</p>
                <div className="mt-10 flex w-full max-w-md flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
                  <Link to={p.primary.to} className="pill-clay sm:min-w-[220px]">{p.primary.label}</Link>
                  <Link to={p.secondary.to} className="pill-light sm:min-w-[220px]">{p.secondary.label}</Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-8 wrap flex items-center justify-between">
        <span className="pointer-events-auto text-[15px] tabular-nums tracking-wider">{idx + 1} / {PILLARS.length}</span>
        <div className="pointer-events-auto flex gap-3">
          <button type="button" onClick={prev} aria-label="Previous slide" className="grid h-12 w-12 place-items-center rounded-full border border-white/60 hover:bg-white hover:text-ink transition-colors"><ArrowLeft size={18} strokeWidth={1.5} /></button>
          <button type="button" onClick={next} aria-label="Next slide" className="grid h-12 w-12 place-items-center rounded-full border border-white/60 hover:bg-white hover:text-ink transition-colors"><ArrowRight size={18} strokeWidth={1.5} /></button>
        </div>
      </div>
    </section>
  );
};

const Rooms = ({ rooms }) => (
  <section className="section" aria-labelledby="rooms-h">
    <div className="wrap">
      <SectionIntro eyebrow="Stay" title={<span id="rooms-h">Rooms made for a good night’s sleep</span>}>
        <p>Every room is fully air-conditioned, with 24-hour hot and cold water, quality linen, a smart TV and a toiletries kit. Choose the one that suits your trip.</p>
      </SectionIntro>
      <div className={`mt-16 sm:mt-20 grid gap-16 md:grid-cols-2 md:gap-10 ${rooms.length === 3 ? 'lg:grid-cols-3 lg:gap-10' : 'lg:gap-14'}`}>
        {rooms.length
          ? rooms.map((r, i) => <RoomCard key={r._id} room={r} priority={i < 2} />)
          : [0, 1].map((i) => <div key={i} className="aspect-[4/3] rounded-[28px] bg-sand animate-pulse" />)}
      </div>
    </div>
  </section>
);

/* ---------- 5. Short films from the hotel ---------- */
const ReelVideo = ({ src, title }) => {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause();
    }, { threshold: 0.5 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <video ref={ref} src={src} muted loop playsInline preload="none" aria-label={title} className="h-full w-full object-cover" />
  );
};

const Reels = ({ reels }) => {
  if (!reels.length) return null;
  return (
    <section className="section bg-sand overflow-hidden" aria-labelledby="reels-h">
      <div className="wrap">
        <SectionIntro eyebrow="Take a look inside" title={<span id="reels-h">See the hotel before you arrive</span>} />
      </div>
      <div className="mt-14 flex gap-5 overflow-x-auto snap-x snap-mandatory px-5 sm:px-8 lg:px-12 pb-4 lg:justify-center [scrollbar-width:none]">
        {reels.slice(0, 4).map((r) => (
          <Reveal key={r._id} className="snap-center shrink-0 w-[72vw] max-w-[300px] aspect-[9/16] overflow-hidden rounded-[28px] bg-ink">
            <ReelVideo src={mediaUrl(r.videoUrl)} title={r.title || 'Hotel Bhopal Inn video'} />
          </Reveal>
        ))}
      </div>
      <div className="mt-10 text-center">
        <a href={HOTEL.instagram} target="_blank" rel="noopener noreferrer" className="pill-line"><InstagramIcon className="w-[18px] h-[18px]" /> More on Instagram</a>
      </div>
    </section>
  );
};

/* ---------- 6. Banquet ---------- */
const Celebrate = () => (
  <section className="section" aria-labelledby="events-h">
    <div className="wrap">
      <SectionIntro eyebrow="Celebrations" title={<span id="events-h">Make their day special</span>}>
        <p>Curated for small gatherings: a decorated room for a birthday, a candlelit rooftop, or a family hall for up to {HALL_GUESTS} guests.</p>
      </SectionIntro>
      <div className="mt-16 grid gap-10 md:grid-cols-3 md:gap-6 lg:gap-10">
        {CELEBRATIONS.map((c, i) => (
          <Reveal key={c.key} delay={i * 0.1} as="article" className="group flex flex-col">
            <Link to={`/banquet#${c.key}`} className="relative block aspect-[4/5] overflow-hidden rounded-[28px] bg-sand">
              <span className="absolute inset-0 transition-transform duration-[1.2s] ease-out group-hover:scale-[1.04]">
                <RevealImg src={c.image} alt={c.alt} loading="lazy" delay={i * 0.1} />
              </span>
            </Link>
            <p className="eyebrow mt-7">{c.eyebrow}</p>
            <h3 className="display-sm mt-3"><Link to={`/banquet#${c.key}`}>{c.title}</Link></h3>
            <p className="mt-3 text-[16px] leading-relaxed text-ink/85">{c.note}</p>
          </Reveal>
        ))}
      </div>
      <Reveal className="mt-14 flex flex-wrap justify-center gap-3">
        <a href={eventsWaLink()} target="_blank" rel="noopener noreferrer" className="pill-clay"><WhatsAppIcon className="h-4 w-4" /> Plan your event</a>
        <Link to="/banquet" className="pill-line">See celebrations</Link>
      </Reveal>
    </div>
  </section>
);

const Offers = ({ offers }) => {
  const list = Array.isArray(offers) ? offers : [];
  return (
    <section className="section border-t border-line" aria-labelledby="offers-h">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionIntro align="left" title={<span id="offers-h">Special offers</span>} className="!mx-0" />
          <Link to="/offers" className="link-line text-[16px]">View all offers</Link>
        </div>
        <div className="mt-12"><BreakfastOffer headingLevel="h3" /></div>
        {list.length > 0 && (
          <div className="mt-16 grid gap-12 sm:grid-cols-2 lg:grid-cols-3">
            {list.slice(0, 3).map((o) => <OfferCard key={o._id} offer={o} />)}
          </div>
        )}
      </div>
    </section>
  );
};

/* ---------- 10. Useful information ---------- */
const HOME_FAQS = FAQS.slice(0, 6);
const Faq = () => (
  <section className="section" aria-labelledby="faq-h">
    <div className="wrap-narrow">
      <SectionIntro title={<span id="faq-h">Useful information</span>} />
      <Reveal className="mt-12"><Accordion items={HOME_FAQS} /></Reveal>
      <div className="mt-10 text-center"><Link to="/faq" className="link-line text-[16px]">All questions and answers</Link></div>
    </div>
  </section>
);

/* ---------- 11. Instagram ---------- */
const Instagram = ({ posts }) => {
  const list = (Array.isArray(posts) ? posts : []).filter((p) => isWebImage(p.image)).slice(0, 6);
  if (!list.length) return null;
  return (
    <section className="pb-20 sm:pb-28" aria-labelledby="ig-h">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6 mb-10">
          <div>
            <p className="eyebrow mb-3">Follow along</p>
            <h2 id="ig-h" className="display-md">{HOTEL.instagramHandle}</h2>
          </div>
          <a href={HOTEL.instagram} target="_blank" rel="noopener noreferrer" className="pill-line"><InstagramIcon className="w-[18px] h-[18px]" /> View our Instagram</a>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]" style={{ '--n': list.length }}>
          {list.map((p) => (
            <a key={p._id} href={HOTEL.instagram} target="_blank" rel="noopener noreferrer" className="group relative block aspect-square overflow-hidden rounded-2xl bg-sand">
              <img src={mediaUrl(p.image, 480)} alt={p.caption || 'Hotel Bhopal Inn on Instagram'} loading="lazy" className="img-cover transition-transform duration-700 group-hover:scale-105" />
            </a>
          ))}
        </div>
      </div>
    </section>
  );
};

const Home = () => {
  const rooms = useApi('/api/rooms', []).data;
  const reels = useApi('/api/reels', []).data;
  const reviews = useApi('/api/reviews', []).data;
  const offers = useApi('/api/offers/active', []).data;
  const posts = useApi('/api/posts', []).data;

  useSeo(seoFor('/'));

  const activeRooms = (Array.isArray(rooms) ? rooms : []).filter((r) => r.isActive !== false);

  return (
    <SiteLayout overlay>
      <HeroVideo>
        <div className="wrap pb-24 sm:pb-12">
          <div className="mx-auto max-w-5xl text-center">
            <h1 className="eyebrow !text-white/90">Hotel Bhopal Inn · Danish Nagar, Bhopal</h1>
            <p className="mt-3 font-display text-[34px] sm:text-[52px] leading-[1.05]">Comfort, close to the station</p>
            <Link to="/booking" className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[14px] sm:text-[15px] font-semibold text-emerald-800 shadow-lg">
              <Coffee size={16} aria-hidden="true" /> Free breakfast when you book direct
            </Link>
            <div className="mt-6 sm:mt-8"><QuickSearch /></div>
          </div>
        </div>
      </HeroVideo>
      <RatingsStrip />
      <Rooms rooms={activeRooms} />
      <BookDirect />
      <Intro />
      <Pillars />
      <Offers offers={offers} />
      <Celebrate />
      <Reels reels={Array.isArray(reels) ? reels.filter((r) => r.active !== false) : []} />
      <GoogleReviews live={reviews} />
      <Location />
      <Faq />
      <Instagram posts={posts} />
    </SiteLayout>
  );
};

export default Home;
