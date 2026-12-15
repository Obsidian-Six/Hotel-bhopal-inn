import { Link } from 'react-router-dom';
import { Check, Minus } from 'lucide-react';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import useApi from '@/site/useApi';
import { PageHero, Reveal, RevealImg, SectionIntro, Spinner } from '@/site/ui';
import { BookDirect } from '@/site/sections';
import { PHOTOS, mediaUrl, isWebImage } from '@/site/hotel';
import { inr } from '@/components/booking/bookingUtils';

const RoomRow = ({ room, flip }) => {
  const img = room.images?.find(isWebImage) || room.images?.[0];
  const facts = [
    ['Bed', room.details?.bedType],
    ['Guests', room.details?.maxOccupancy],
    ['View', room.details?.view],
  ].filter(([, v]) => v);
  return (
    <article id={room.category} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-20 scroll-mt-28">
      <Reveal className={`relative aspect-[4/3] overflow-hidden rounded-[28px] bg-sand ${flip ? 'lg:order-2' : ''}`}>
        <span className="absolute inset-0 grid place-items-center font-display text-[22px] text-ink-soft/60" aria-hidden="true">{room.title}</span>
        {img && (
          <Link to={`/rooms/${room.category}`} className="absolute inset-0 block group">
            <span className="absolute inset-0 transition-transform duration-[1.2s] group-hover:scale-[1.04]">
              <RevealImg
                src={mediaUrl(img, 1600)}
                alt={`${room.title} at Hotel Bhopal Inn, Bhopal`}
                loading="lazy"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            </span>
          </Link>
        )}
      </Reveal>
      <Reveal delay={0.1}>
        <h2 className="display-lg"><Link to={`/rooms/${room.category}`}>{room.title}</Link></h2>
        {room.description && <p className="lead mt-6">{room.description}</p>}
        {facts.length > 0 && (
          <dl className="mt-8 grid grid-cols-3 gap-6 border-y border-line py-6">
            {facts.map(([k, v]) => (
              <div key={k}><dt className="text-[13px] text-ink-soft">{k}</dt><dd className="mt-1 text-[16px]">{v}</dd></div>
            ))}
          </dl>
        )}
        {room.amenities?.length > 0 && <p className="mt-6 text-[15px] text-ink-soft">{room.amenities.join(' · ')}</p>}
        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-5">
          {room.details?.startingPrice > 0 && (
            <p className="text-[15px] text-ink-soft">From <span className="font-display text-[30px] text-ink">{inr(room.details.startingPrice)}</span> / night</p>
          )}
          <div className="flex flex-wrap gap-3">
            <Link to="/booking" state={{ roomId: room._id }} className="pill-clay">Book your stay</Link>
            <Link to={`/rooms/${room.category}`} className="pill-line">Room details</Link>
          </div>
        </div>
      </Reveal>
    </article>
  );
};

const Compare = ({ rooms }) => {
  const all = Array.from(new Set(rooms.flatMap((r) => r.amenities || [])));
  if (rooms.length < 2 || !all.length) return null;
  return (
    <section className="section bg-sand" aria-labelledby="compare-h">
      <div className="wrap max-w-5xl">
        <SectionIntro eyebrow="Compare" title={<span id="compare-h">Not sure which room to choose?</span>} />
        <Reveal className="mt-14 overflow-x-auto rounded-[28px] bg-ivory p-2 sm:p-6">
          <table className="w-full min-w-[520px] text-left text-[16px]">
            <thead>
              <tr className="border-b border-line">
                <th className="py-5 pl-4 font-normal text-ink-soft">What you get</th>
                {rooms.map((r) => <th key={r._id} className="py-5 px-4 font-display text-[20px] font-normal text-center">{r.title.replace(/ Room$/, '')}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-line">
                <td className="py-4 pl-4">From, per night</td>
                {rooms.map((r) => <td key={r._id} className="py-4 px-4 text-center">{r.details?.startingPrice ? inr(r.details.startingPrice) : '—'}</td>)}
              </tr>
              {all.map((a) => (
                <tr key={a} className="border-b border-line last:border-0">
                  <td className="py-4 pl-4">{a}</td>
                  {rooms.map((r) => (
                    <td key={r._id} className="py-4 px-4 text-center">
                      {(r.amenities || []).includes(a)
                        ? <Check size={18} strokeWidth={1.75} className="mx-auto text-clay" aria-label="Included" />
                        : <Minus size={18} strokeWidth={1.25} className="mx-auto text-ink/25" aria-label="Not included" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>
      </div>
    </section>
  );
};

const Rooms = () => {
  const { data, loading } = useApi('/api/rooms', []);
  const rooms = (Array.isArray(data) ? data : []).filter((r) => r.isActive !== false);

  useSeo({
    title: 'Rooms in Bhopal | Double & Super Deluxe AC Rooms | Hotel Bhopal Inn',
    description: 'See every room at Hotel Bhopal Inn, Bhopal: air-conditioned Double Deluxe and Super Deluxe rooms with free Wi-Fi, 24-hour hot water and smart TV. Book direct for the best rate.',
    path: '/rooms',
    image: PHOTOS.roomSuper,
    schema: breadcrumbSchema([['Home', '/'], ['Rooms', '/rooms']]),
  });

  return (
    <SiteLayout overlay>
      <PageHero image={PHOTOS.roomDouble} eyebrow="Stay" title="Our rooms">
        Cool, clean and quiet rooms with everything you need for a good night’s sleep.
      </PageHero>

      <section className="section">
        <div className="wrap">
          <SectionIntro title="Rest well, wake ready">
            <p>All our rooms are fully air-conditioned, with hot and cold water around the clock, high-speed Wi-Fi, quality bed linen and a full toiletries kit. Pick the space that suits your trip.</p>
          </SectionIntro>
          <div className="mt-20 sm:mt-28 space-y-24 sm:space-y-32">
            {loading && !rooms.length ? <Spinner /> : rooms.map((r, i) => <RoomRow key={r._id} room={r} flip={i % 2 === 1} />)}
          </div>
        </div>
      </section>

      <Compare rooms={rooms} />
      <BookDirect />
    </SiteLayout>
  );
};

export default Rooms;
