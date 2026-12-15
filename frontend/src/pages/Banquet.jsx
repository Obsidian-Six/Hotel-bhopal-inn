import { useState } from 'react';
import axios from 'axios';
import { Cake, Heart, Users, Sparkles, UtensilsCrossed, FileText } from 'lucide-react';
import config from '@/config';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import useApi from '@/site/useApi';
import Lightbox from '@/site/Lightbox';
import { PageHero, Reveal, RevealImg, SectionIntro, WhatsAppIcon } from '@/site/ui';
import { HOTEL, PHOTOS, CELEBRATIONS, HALL_GUESTS, mediaUrl, isWebImage, eventsWaLink } from '@/site/hotel';

// Celebrations: birthday decoration, rooftop party and a hall for small gatherings (up to 80 guests).
// Every "Plan your event" opens WhatsApp on the events number; the form also saves the enquiry in the CRM.

const IDEAL_FOR = [
  { icon: Users, title: 'Family big day', note: 'Roka, poojas and family get-togethers' },
  { icon: Cake, title: 'Birthday party', note: 'Kids’ birthdays and milestone birthdays' },
  { icon: Heart, title: 'Anniversary party', note: 'Dinners and surprises for the two of you, or the whole family' },
];

const EVENT_TYPES = ['Birthday decoration', 'Rooftop party', 'Hall: birthday party', 'Hall: anniversary party', 'Hall: family function', 'Something else'];

const blank = { fullName: '', mobileNumber: '', eventType: EVENT_TYPES[0], preferredDate: '', noOfGuests: '', specialRequirements: '' };

const EnquiryForm = () => {
  const [form, setForm] = useState(blank);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const text = [
      'Hi Hotel Bhopal Inn, I want to plan an event.',
      '',
      `Name: ${form.fullName}`,
      `Mobile: ${form.mobileNumber}`,
      `Event: ${form.eventType}`,
      `Date: ${form.preferredDate}`,
      `Guests: ${form.noOfGuests}`,
      form.specialRequirements ? `Details: ${form.specialRequirements}` : '',
    ].filter(Boolean).join('\n');
    // Open WhatsApp straight away (browsers block pop-ups opened after a network wait)…
    window.open(eventsWaLink(text), '_blank', 'noopener');
    // …and save the enquiry in the CRM so the team can follow up.
    axios.post(`${config.API_URL}/api/enquiries`, {
      fullName: form.fullName,
      mobileNumber: form.mobileNumber,
      eventType: form.eventType,
      preferredDate: form.preferredDate,
      noOfGuests: Number(form.noOfGuests) || 0,
      mealRequirement: 'Veg Only',
      specialRequirements: `[Website celebrations form] ${form.specialRequirements}`.trim(),
    }).catch(() => {});
    setSent(true);
    setForm(blank);
  };

  const today = new Date().toISOString().slice(0, 10);
  return (
    <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
      <label className="block"><span className="field-label">Your name *</span><input required className="field" name="fullName" autoComplete="name" value={form.fullName} onChange={set('fullName')} /></label>
      <label className="block"><span className="field-label">Mobile number *</span><input required className="field" type="tel" inputMode="tel" name="mobileNumber" autoComplete="tel" value={form.mobileNumber} onChange={set('mobileNumber')} /></label>
      <label className="block sm:col-span-2"><span className="field-label">What are you planning? *</span>
        <select className="field" name="eventType" value={form.eventType} onChange={set('eventType')}>
          {EVENT_TYPES.map((o) => <option key={o}>{o}</option>)}
        </select>
      </label>
      <label className="block"><span className="field-label">Date *</span><input required className="field" type="date" min={today} name="preferredDate" value={form.preferredDate} onChange={set('preferredDate')} /></label>
      <label className="block"><span className="field-label">Number of guests *</span><input required className="field" type="number" min="1" max={HALL_GUESTS} inputMode="numeric" name="noOfGuests" value={form.noOfGuests} onChange={set('noOfGuests')} /></label>
      <label className="block sm:col-span-2"><span className="field-label">Anything else?</span>
        <textarea className="field" rows={3} name="specialRequirements" value={form.specialRequirements} onChange={set('specialRequirements')} placeholder="Theme, cake, timings, food…" />
      </label>
      {sent && <p role="status" className="sm:col-span-2 rounded-xl bg-linen px-4 py-3 text-[15px]">WhatsApp has opened with your details. Press send there, and our events team will reply shortly.</p>}
      <div className="sm:col-span-2 pt-2">
        <button type="submit" className="pill-clay"><WhatsAppIcon className="h-4 w-4" /> Send enquiry on WhatsApp</button>
        <p className="mt-4 text-[14px] text-ink-soft">Events team: <a className="link-line" href={`tel:+${HOTEL.eventsWhatsapp}`}>{HOTEL.eventsPhoneLabel}</a> (call or WhatsApp)</p>
      </div>
    </form>
  );
};

const Offering = ({ c, flip, index }) => (
  <article id={c.key} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-20 scroll-mt-28">
    <Reveal className={`relative aspect-[4/3] overflow-hidden rounded-[28px] bg-sand ${flip ? 'lg:order-2' : ''}`}>
      <RevealImg src={c.image} alt={c.alt} loading={index === 0 ? 'eager' : 'lazy'} style={c.position ? { objectPosition: c.position } : undefined} />
    </Reveal>
    <Reveal delay={0.1}>
      <p className="eyebrow mb-4">{c.eyebrow}</p>
      <h2 className="display-lg">{c.title}</h2>
      <p className="lead mt-6">{c.text}</p>
      <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-linen px-4 py-2 text-[15px]"><Sparkles size={15} className="text-clay" /> {c.note}</p>
      <div className="mt-9 flex flex-wrap gap-3">
        <a href={eventsWaLink(c.ask)} target="_blank" rel="noopener noreferrer" className="pill-clay"><WhatsAppIcon className="h-4 w-4" /> Plan your event</a>
        {c.brochure ? (
          <a href={c.brochure} target="_blank" rel="noopener" className="pill-line"><FileText size={16} /> Download brochure</a>
        ) : (
          <a href={eventsWaLink(`Hi, please send me the ${c.eyebrow.toLowerCase()} brochure and prices.`)} target="_blank" rel="noopener noreferrer" className="pill-line"><FileText size={16} /> Get the brochure</a>
        )}
      </div>
    </Reveal>
  </article>
);

const Banquet = () => {
  const { data: gallery } = useApi('/api/event-gallery', []);
  const [viewer, setViewer] = useState(null);

  const photos = (Array.isArray(gallery) ? gallery : [])
    .filter((g) => isWebImage(g.imageUrl) && !/interior|room|lavatory|lobby|entrance/i.test(`${g.category} ${g.title}`))
    .map((g) => ({ src: mediaUrl(g.imageUrl, 1600), thumb: mediaUrl(g.imageUrl, 960), alt: g.title, caption: g.title }));

  useSeo({
    title: 'Birthday Decoration, Rooftop Party & Small Party Hall in Bhopal | Hotel Bhopal Inn',
    description: `Birthday room decoration from ₹499, candlelight rooftop parties and a family hall for up to ${HALL_GUESTS} guests at Hotel Bhopal Inn, Danish Nagar, Bhopal. Plan yours on WhatsApp ${HOTEL.eventsPhoneLabel}.`,
    path: '/banquet',
    image: '/photos/birthday-decoration.webp',
    schema: [
      breadcrumbSchema([['Home', '/'], ['Celebrations', '/banquet']]),
      {
        '@context': 'https://schema.org', '@type': 'EventVenue', name: `${HOTEL.name} Family Hall`,
        containedInPlace: { '@id': `${HOTEL.url}/#hotel` }, telephone: `+${HOTEL.eventsWhatsapp}`,
        maximumAttendeeCapacity: HALL_GUESTS,
      },
    ],
  });

  return (
    <SiteLayout overlay>
      <PageHero image={PHOTOS.rooftop} eyebrow="Celebrations" title="Small celebrations, done beautifully">
        Birthday decoration, rooftop parties and a family hall for up to {HALL_GUESTS} guests.
      </PageHero>

      <section className="section">
        <div className="wrap">
          <SectionIntro title="Made for the people closest to you">
            <p>We keep our celebrations small and personal. Tell us the occasion, and our team will set up the décor, the seating and the food, so you can simply enjoy the moment.</p>
          </SectionIntro>
          <Reveal className="mt-10 flex flex-wrap justify-center gap-3">
            {CELEBRATIONS.map((c) => <a key={c.key} href={`#${c.key}`} className="pill-line">{c.eyebrow}</a>)}
          </Reveal>
        </div>
      </section>

      <section className="pb-24 sm:pb-32" aria-label="What we arrange">
        <div className="wrap space-y-24 sm:space-y-32">
          {CELEBRATIONS.map((c, i) => <Offering key={c.key} c={c} flip={i % 2 === 1} index={i} />)}
        </div>
      </section>

      <section className="section bg-sand" aria-labelledby="ideal-h">
        <div className="wrap">
          <SectionIntro eyebrow={`Hall · up to ${HALL_GUESTS} guests`} title={<span id="ideal-h">Ideal for</span>} />
          <ul className="mt-16 grid gap-x-8 gap-y-14 sm:grid-cols-3">
            {IDEAL_FOR.map((ev, i) => (
              <Reveal as="li" key={ev.title} delay={i * 0.08} className="text-center">
                <ev.icon size={44} strokeWidth={0.9} className="mx-auto" aria-hidden="true" />
                <h3 className="display-sm mt-5">{ev.title}</h3>
                <p className="mt-2 text-[16px] text-ink-soft">{ev.note}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      <section className="section" aria-labelledby="food-h">
        <div className="wrap grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <Reveal className="relative aspect-[4/3] overflow-hidden rounded-[28px] lg:order-2">
            <RevealImg src={PHOTOS.buffet} alt="Veg buffet laid out for a celebration at Hotel Bhopal Inn" loading="lazy" />
          </Reveal>
          <div>
            <SectionIntro align="left" eyebrow="In-house catering" title={<span id="food-h">Fresh veg food from our kitchen</span>}>
              <p>Home-style North Indian food, cooked fresh for your guests. Buffet or served, with custom menus on request. Ask us for per-plate prices.</p>
            </SectionIntro>
            <Reveal className="mt-8 flex items-center gap-3 text-[15px] text-ink-soft">
              <UtensilsCrossed size={18} className="text-clay" /> Pure veg · Buffet or served · Cake on request
            </Reveal>
          </div>
        </div>
      </section>

      {photos.length > 0 && (
        <section className="pb-24 sm:pb-32" aria-label="Event photos">
          <div className="wrap grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {photos.slice(0, 6).map((p, i) => (
              <button key={p.src} type="button" onClick={() => setViewer(i)} className="group relative aspect-[4/3] overflow-hidden rounded-[22px] bg-sand" aria-label={`Open photo: ${p.alt}`}>
                <img src={p.thumb || p.src} alt={p.alt} loading="lazy" className="img-cover transition-transform duration-700 group-hover:scale-[1.04]" />
              </button>
            ))}
          </div>
          <Lightbox items={photos} index={viewer} onChange={setViewer} />
        </section>
      )}

      <section id="enquire" className="section bg-linen scroll-mt-20" aria-labelledby="enq-h">
        <div className="wrap grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <SectionIntro align="left" eyebrow="Plan your event" title={<span id="enq-h">Tell us about your day</span>}>
            <p>Share a few details and they open in WhatsApp, straight to our events team. We will reply with ideas, availability and prices.</p>
            <p className="text-[16px]">Prefer to talk? Call <a className="link-line" href={`tel:+${HOTEL.eventsWhatsapp}`}>{HOTEL.eventsPhoneLabel}</a>.</p>
          </SectionIntro>
          <Reveal className="rounded-[28px] bg-ivory p-6 sm:p-10"><EnquiryForm /></Reveal>
        </div>
      </section>
    </SiteLayout>
  );
};

export default Banquet;
