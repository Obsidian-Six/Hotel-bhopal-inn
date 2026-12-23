import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ArrowUpRight, Coffee, Star, BedDouble, Users, Eye } from 'lucide-react';
import { Reveal, RevealImg, SectionIntro } from './ui';
import { HOTEL, NEARBY, PHOTOS, BREAKFAST_OFFER, PLATFORM_RATINGS, mediaUrl, isWebImage, waLink, roomTags } from './hotel';
import { IS_DEMO } from '@/lib/demo';
import { GoogleG } from './GoogleReviews';
import { roomPath } from './seoPages';
import StaySearchBar from '@/components/booking/StaySearchBar';
import { DIRECT_BENEFITS, todayYmd, shiftYmd } from '@/components/booking/bookingUtils';
import PriceTag from '@/components/booking/PriceTag';

// Sections used on more than one page.

/* ---------- Dates + guests search that opens the booking page (homepage film and book direct band) ---------- */
export const QuickSearch = ({ roomId }) => {
  const navigate = useNavigate();
  const [stay, setStay] = useState(() => ({ checkIn: todayYmd(), checkOut: shiftYmd(todayYmd(), 1) }));
  const [guests, setGuests] = useState({ adults: 2, children: 0, infants: 0 });
  const go = () => navigate('/booking', { state: { ...stay, ...guests, ...(roomId ? { roomId } : {}) } });
  return <StaySearchBar stay={stay} guests={guests} onStayChange={setStay} onGuestsChange={setGuests} onSearch={go} />;
};

/* ---------- Guest ratings on Google, MakeMyTrip and others, in one small strip ---------- */
const PlatformMark = ({ r }) => (r.key === 'google'
  ? <GoogleG className="h-7 w-7" />
  : <span className="grid h-7 min-w-7 place-items-center rounded-md bg-ink px-1.5 text-[11px] font-bold tracking-wide text-ivory">{r.name.split(/(?=[A-Z])/).map((w) => w[0]).join('')}</span>);

export const RatingsStrip = ({ className = '' }) => !IS_DEMO && (
  <section aria-label="Guest ratings" className={`border-b border-line bg-ivory ${className}`}>
    <div className="wrap flex flex-wrap items-center justify-center gap-x-10 gap-y-4 py-5 sm:py-6">
      <p className="eyebrow w-full text-center sm:w-auto">Rated by our guests</p>
      {PLATFORM_RATINGS.map((r) => {
        const Tag = r.url ? 'a' : 'div';
        return (
          <Tag
            key={r.key}
            {...(r.url ? { href: r.url, target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-2.5 shadow-[0_8px_24px_-18px_rgba(27,35,43,0.5)]"
          >
            <PlatformMark r={r} />
            <span className="font-display text-[28px] leading-none text-ink">{r.score.toFixed(1)}<span className="text-[15px] text-ink-soft">/{r.outOf}</span></span>
            <span className="text-left leading-tight">
              <span className="flex text-[#FBBC04]" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={13} fill={(r.score / r.outOf) * 5 >= i - 0.25 ? 'currentColor' : 'none'} strokeWidth={1.5} />)}
              </span>
              <span className="block text-[13px] font-semibold text-ink">{r.name}</span>
              <span className="block text-[12px] text-ink-soft">{r.note}</span>
            </span>
          </Tag>
        );
      })}
    </div>
  </section>
);

/* ---------- 2. Book direct: best rate band with the search bar ---------- */
export const BookDirect = ({ title = 'Free breakfast and our best rate, only when you book direct', eyebrow = 'Official website', roomId }) => (
  <section className="bg-gradient-to-br from-clay to-clay-dark text-ivory section-sm" aria-labelledby="book-direct">
    <div className="wrap text-center">
      <Reveal>
        <p className="eyebrow mb-4 !text-ivory/85">{eyebrow}</p>
        <h2 id="book-direct" className="display-lg max-w-4xl mx-auto">{title}</h2>
        <ul className="mt-7 flex flex-wrap justify-center gap-x-7 gap-y-3 text-[15px] text-ivory">
          {DIRECT_BENEFITS.map((b) => (
            <li key={b.key} className="flex items-center gap-2">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-ivory/20"><Check size={13} strokeWidth={2.25} /></span> {b.title}
            </li>
          ))}
        </ul>
      </Reveal>
      <Reveal delay={0.1} className="mt-10 max-w-4xl mx-auto">
        <QuickSearch roomId={roomId} />
      </Reveal>
    </div>
  </section>
);

export const RoomCard = ({ room, priority }) => {
  const img = room.images?.find(isWebImage) || room.images?.[0];
  const facts = [
    [BedDouble, room.details?.bedType],
    [Users, room.details?.maxOccupancy],
    [Eye, room.details?.view],
  ].map(([I, v]) => [I, String(v || '').trim()]).filter(([, v]) => v);
  const tags = roomTags(room);
  return (
    <Reveal as="article" className="group flex flex-col">
      <Link to={roomPath(room.category)} className="relative block aspect-[4/3] overflow-hidden rounded-[28px] bg-sand">
        <span className="absolute inset-0 grid place-items-center font-display text-[22px] text-ink-soft/60" aria-hidden="true">{room.title}</span>
        {img && (
          <span className="absolute inset-0 transition-transform duration-[1.2s] ease-out group-hover:scale-[1.04]">
            <RevealImg
              src={mediaUrl(img, 960)}
              alt={`${room.title} at Hotel Bhopal Inn`}
              loading={priority ? 'eager' : 'lazy'}
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          </span>
        )}
      </Link>
      <div className="pt-7 flex flex-col flex-1">
        <h3 className="font-display text-[28px] leading-[1.15] sm:text-[32px] md:min-h-[2.3em]"><Link to={roomPath(room.category)}>{room.title}</Link></h3>
        {facts.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-ink-soft">
            {facts.map(([I, v]) => <li key={v} className="flex items-center gap-1.5"><I size={14} strokeWidth={1.5} aria-hidden="true" /> {v}</li>)}
          </ul>
        )}
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Room highlights">
          <li className="flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[13px] font-semibold text-emerald-800"><Coffee size={13} aria-hidden="true" /> Free breakfast</li>
          {tags.map((t) => <li key={t} className="rounded-full border border-line bg-white px-3 py-1 text-[13px] text-ink">{t}</li>)}
        </ul>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-5 pt-6 border-t border-line mt-auto">
          {room.details?.startingPrice > 0 && (
            <PriceTag room={room} size={28} breakfast={false} />
          )}
          <div className="flex flex-wrap gap-3">
            <Link to="/booking" state={{ roomId: room._id }} className="pill-clay">Book your stay</Link>
            <Link to={roomPath(room.category)} className="pill-line">Explore room</Link>
          </div>
        </div>
      </div>
    </Reveal>
  );
};

/* ---------- 8. Offers ---------- */
export const OfferCard = ({ offer }) => (
  <Reveal as="article" className="flex flex-col">
    {offer.imageUrl && (
      <div className="relative aspect-square overflow-hidden rounded-[28px] bg-sand">
        <img src={mediaUrl(offer.imageUrl, 960)} alt={offer.title} loading="lazy" className="img-cover" />
      </div>
    )}
    <h3 className="display-sm mt-6">{offer.title}</h3>
    {offer.description && <p className="mt-3 text-[17px] text-ink/85">{offer.description}</p>}
    {offer.validity && <p className="mt-2 text-[15px] text-ink-soft">{offer.validity}</p>}
    <Link to="/booking" className="pill-clay mt-6 self-start">{offer.cta || 'Book this offer'}</Link>
  </Reveal>
);

/* ---------- The free breakfast offer, as a wide card (homepage and Offers page) ---------- */
export const BreakfastOffer = ({ headingLevel = 'h2' }) => {
  const H = headingLevel;
  return (
    <Reveal as="article" className="grid overflow-hidden rounded-[28px] bg-linen md:grid-cols-[1.1fr_1fr]">
      <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[360px] bg-sand">
        <img src={PHOTOS.roomSuper2} alt="Super Deluxe room at Hotel Bhopal Inn" loading="lazy" className="img-cover" />
        <span className="absolute left-5 top-5 rounded-full bg-clay px-4 py-1.5 text-[13px] font-semibold text-ivory">Direct booking offer</span>
      </div>
      <div className="flex flex-col justify-center p-8 sm:p-12">
        <p className="eyebrow mb-4 flex items-center gap-2"><Coffee size={16} strokeWidth={1.5} aria-hidden="true" /> On us, every morning</p>
        <H className="display-md">{BREAKFAST_OFFER.title}</H>
        <p className="mt-4 text-[17px] leading-relaxed text-ink/85">{BREAKFAST_OFFER.text}</p>
        <ul className="mt-6 space-y-2 text-[15px]">
          {['Every room type, every date', 'No coupon or code needed', 'Add dinner when you book, if you like'].map((t) => (
            <li key={t} className="flex items-center gap-2"><Check size={16} strokeWidth={1.75} className="text-clay" aria-hidden="true" /> {t}</li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/booking" className="pill-clay">Book with free breakfast</Link>
          <a href={waLink('Hi, I want to book a room with the free breakfast offer.')} target="_blank" rel="noopener noreferrer" className="pill-line">Ask on WhatsApp</a>
        </div>
        <p className="mt-5 text-[13px] text-ink-soft">{BREAKFAST_OFFER.terms}</p>
      </div>
    </Reveal>
  );
};

/* ---------- 9. Getting here ---------- */
export const Location = () => (
  <section className="section bg-sand" aria-labelledby="where-h">
    <div className="wrap grid gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-20 items-center">
      <div>
        <SectionIntro align="left" eyebrow="Getting here" title={<span id="where-h">Close to everything you came for</span>}>
          <p>We are in Danish Nagar, off Hoshangabad Road, with the station, malls and lakes a short ride away.</p>
        </SectionIntro>
        <Reveal delay={0.1}>
          <ul className="mt-10 border-t border-ink/15">
            {NEARBY.map((n) => (
              <li key={n.place} className="flex items-baseline justify-between gap-6 border-b border-ink/15 py-4 text-[16px]">
                <span>{n.place}</span><span className="shrink-0 text-ink-soft">{n.time}</span>
              </li>
            ))}
          </ul>
          <a href={HOTEL.mapsUrl} target="_blank" rel="noopener noreferrer" className="pill-line mt-10">Get directions <ArrowUpRight size={16} strokeWidth={1.5} /></a>
        </Reveal>
      </div>
      <Reveal className="aspect-[4/3] overflow-hidden rounded-[28px] bg-white">
        <iframe title="Map showing Hotel Bhopal Inn" src={HOTEL.mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-full w-full border-0" allowFullScreen />
      </Reveal>
    </div>
  </section>
);

