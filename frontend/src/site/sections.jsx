import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ArrowUpRight } from 'lucide-react';
import { Reveal, RevealImg, SectionIntro } from './ui';
import { HOTEL, NEARBY, mediaUrl, isWebImage } from './hotel';
import StaySearchBar from '@/components/booking/StaySearchBar';
import { DIRECT_BENEFITS, todayYmd, shiftYmd, inr } from '@/components/booking/bookingUtils';

// Sections used on more than one page.

/* ---------- 2. Book direct: best rate band with the search bar ---------- */
export const BookDirect = ({ title = 'Best rate when you book direct', eyebrow = 'Official website', roomId }) => {
  const navigate = useNavigate();
  const [stay, setStay] = useState(() => ({ checkIn: todayYmd(), checkOut: shiftYmd(todayYmd(), 1) }));
  const [guests, setGuests] = useState({ adults: 2, children: 0, infants: 0 });
  const go = (s = stay) => navigate('/booking', { state: { ...s, ...guests, ...(roomId ? { roomId } : {}) } });
  return (
    <section className="bg-ink text-ivory section-sm" aria-labelledby="book-direct">
      <div className="wrap text-center">
        <Reveal>
          <p className="eyebrow mb-4 !text-gold">{eyebrow}</p>
          <h2 id="book-direct" className="display-lg">{title}</h2>
          <ul className="mt-7 flex flex-wrap justify-center gap-x-8 gap-y-3 text-[15px] text-ivory/90">
            {DIRECT_BENEFITS.map((b) => (
              <li key={b.key} className="flex items-center gap-2"><Check size={16} strokeWidth={1.75} className="text-gold" /> {b.title}</li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={0.1} className="mt-10 max-w-4xl mx-auto">
          <StaySearchBar stay={stay} guests={guests} onStayChange={setStay} onGuestsChange={setGuests} onSearch={() => go()} />
        </Reveal>
      </div>
    </section>
  );
};

export const RoomCard = ({ room, priority }) => {
  const img = room.images?.find(isWebImage) || room.images?.[0];
  const facts = [room.details?.bedType, room.details?.maxOccupancy, room.details?.view].filter(Boolean);
  return (
    <Reveal as="article" className="group flex flex-col">
      <Link to={`/rooms/${room.category}`} className="relative block aspect-[4/3] overflow-hidden rounded-[28px] bg-sand">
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
        <h3 className="display-md"><Link to={`/rooms/${room.category}`}>{room.title}</Link></h3>
        {facts.length > 0 && <p className="mt-3 text-[15px] text-ink-soft">{facts.join(' · ')}</p>}
        {room.description && <p className="mt-4 text-[17px] leading-relaxed text-ink/85 line-clamp-3">{room.description}</p>}
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-5 pt-6 border-t border-line mt-auto">
          {room.details?.startingPrice > 0 && (
            <p className="text-[15px] text-ink-soft">
              From <span className="font-display text-[28px] text-ink">{inr(room.details.startingPrice)}</span> / night
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Link to="/booking" state={{ roomId: room._id }} className="pill-clay">Book your stay</Link>
            <Link to={`/rooms/${room.category}`} className="pill-line">Explore room</Link>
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
    <Link to="/booking" className="pill-clay mt-6 self-start">Book this offer</Link>
  </Reveal>
);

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

