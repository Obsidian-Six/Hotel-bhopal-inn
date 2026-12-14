import { useState } from 'react';
import axios from 'axios';
import { Briefcase, Heart, Cake, Users, PartyPopper, Mic, Check, Loader2 } from 'lucide-react';
import config from '@/config';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import useApi from '@/site/useApi';
import Lightbox from '@/site/Lightbox';
import { PageHero, Reveal, SectionIntro } from '@/site/ui';
import { HOTEL, PHOTOS, mediaUrl, isWebImage, waLink } from '@/site/hotel';

const EVENTS = [
  { icon: Cake, title: 'Birthdays & anniversaries', note: 'Milestones with family and friends' },
  { icon: Heart, title: 'Engagements & ceremonies', note: 'Ring ceremonies, roka and intimate rituals' },
  { icon: Users, title: 'Family functions', note: 'Poojas, kitty parties and get-togethers' },
  { icon: Briefcase, title: 'Meetings & seminars', note: 'Workshops, trainings and team days' },
  { icon: PartyPopper, title: 'Social parties', note: 'Theme nights and reunions' },
  { icon: Mic, title: 'Launches & press meets', note: 'Small brand and media events' },
];

const blank = {
  fullName: '', mobileNumber: '', emailAddress: '', eventType: 'Birthday',
  preferredDate: '', noOfGuests: '', mealRequirement: 'Veg Only', specialRequirements: '',
};

const EnquiryForm = () => {
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await axios.post(`${config.API_URL}/api/enquiries`, form);
      setMsg({ ok: true, text: 'Thank you! We have your enquiry and will call you back shortly.' });
      setForm(blank);
    } catch {
      setMsg({ ok: false, text: 'Sorry, that did not go through. Please try again, or message us on WhatsApp.' });
    } finally {
      setBusy(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);
  return (
    <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
      <label className="block"><span className="field-label">Your name *</span><input required className="field" name="fullName" autoComplete="name" value={form.fullName} onChange={set('fullName')} /></label>
      <label className="block"><span className="field-label">Mobile number *</span><input required className="field" type="tel" inputMode="tel" name="mobileNumber" autoComplete="tel" value={form.mobileNumber} onChange={set('mobileNumber')} /></label>
      <label className="block"><span className="field-label">Email *</span><input required className="field" type="email" name="emailAddress" autoComplete="email" value={form.emailAddress} onChange={set('emailAddress')} /></label>
      <label className="block"><span className="field-label">Type of event *</span>
        <select className="field" name="eventType" value={form.eventType} onChange={set('eventType')}>
          {['Birthday', 'Anniversary', 'Wedding', 'Corporate', 'Social', 'Other'].map((o) => <option key={o}>{o}</option>)}
        </select>
      </label>
      <label className="block"><span className="field-label">Preferred date *</span><input required className="field" type="date" min={today} name="preferredDate" value={form.preferredDate} onChange={set('preferredDate')} /></label>
      <label className="block"><span className="field-label">Number of guests *</span><input required className="field" type="number" min="1" inputMode="numeric" name="noOfGuests" value={form.noOfGuests} onChange={set('noOfGuests')} /></label>
      <label className="block sm:col-span-2"><span className="field-label">Food</span>
        <select className="field" name="mealRequirement" value={form.mealRequirement} onChange={set('mealRequirement')}>
          <option>Veg Only</option>
          <option>No Catering Needed</option>
        </select>
      </label>
      <label className="block sm:col-span-2"><span className="field-label">Anything else we should know?</span>
        <textarea className="field" rows={4} name="specialRequirements" value={form.specialRequirements} onChange={set('specialRequirements')} placeholder="Décor, cake, music, timings…" />
      </label>
      {msg && <p role="status" className={`sm:col-span-2 rounded-xl px-4 py-3 text-[15px] ${msg.ok ? 'bg-sage' : 'bg-red-50 text-red-800'}`}>{msg.text}</p>}
      <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-2">
        <button type="submit" disabled={busy} className="pill-clay">{busy ? <><Loader2 size={16} className="animate-spin" /> Sending…</> : 'Send enquiry'}</button>
        <a href={waLink('Hi, I want to ask about booking the banquet hall.')} target="_blank" rel="noopener noreferrer" className="link-line text-[15px]">or ask on WhatsApp</a>
      </div>
    </form>
  );
};

const Banquet = () => {
  const { data: hall } = useApi('/api/banquet', null);
  const { data: gallery } = useApi('/api/event-gallery', []);
  const [viewer, setViewer] = useState(null);

  const hero = hall?.heroImages?.find(isWebImage);
  const photos = (Array.isArray(gallery) ? gallery : [])
    .filter((g) => isWebImage(g.imageUrl) && !/interior|room/i.test(`${g.category} ${g.title}`))
    .map((g) => ({ src: mediaUrl(g.imageUrl), alt: g.title, caption: g.title }));
  const stats = [
    ['Seated guests', hall?.capacityBanquet],
    ['Theatre style', hall?.capacityTheatre],
    ['Area', hall?.dimensions ? `${hall.dimensions} sq ft` : null],
    ['Parking', hall?.parking ? `${hall.parking} cars` : null],
  ].filter(([, v]) => v);
  const perks = [
    hall?.airConditioning !== false && 'Fully air-conditioned hall',
    'In-house catering',
    hall?.avEquipment && 'Sound & projector',
    'Décor on request',
    'Rooms for your guests',
    hall?.naturalLight && 'Natural daylight',
  ].filter(Boolean);

  useSeo({
    title: 'Banquet Hall in Bhopal for Birthdays, Parties & Meetings | Hotel Bhopal Inn',
    description: 'Book the air-conditioned banquet hall at Hotel Bhopal Inn, Danish Nagar, Bhopal for birthdays, anniversaries, family functions and corporate meetings, with in-house veg catering.',
    path: '/banquet',
    image: PHOTOS.banquet,
    schema: [
      breadcrumbSchema([['Home', '/'], ['Banquet & Events', '/banquet']]),
      {
        '@context': 'https://schema.org', '@type': 'EventVenue', name: `${HOTEL.name} Banquet Hall`,
        containedInPlace: { '@id': `${HOTEL.url}/#hotel` }, telephone: HOTEL.phone,
        maximumAttendeeCapacity: Number(hall?.capacityTheatre) || undefined,
      },
    ],
  });

  return (
    <SiteLayout overlay>
      <PageHero image={hero ? mediaUrl(hero) : PHOTOS.banquet} eyebrow="Celebrate" title="Banquet & Events">
        {hall?.subHeadline || 'From family celebrations to business meetings, we make every event memorable.'}
      </PageHero>

      <section className="section">
        <div className="wrap">
          <SectionIntro title="A warm hall for the days that matter">
            <p>Our banquet hall is made for gatherings of every size. Tell us the occasion and the number of guests, and our team will take care of the seating, food and décor, so you can enjoy the day.</p>
          </SectionIntro>
          {stats.length > 0 && (
            <Reveal>
              <dl className="mx-auto mt-16 grid max-w-4xl grid-cols-2 gap-8 border-y border-line py-8 text-center sm:grid-cols-4">
                {stats.map(([k, v]) => <div key={k}><dt className="text-[13px] text-ink-soft">{k}</dt><dd className="mt-1 font-display text-[28px] sm:text-[34px]">{v}</dd></div>)}
              </dl>
            </Reveal>
          )}
          <ul className="mx-auto mt-10 flex max-w-4xl flex-wrap justify-center gap-x-8 gap-y-3 text-[15px]">
            {perks.map((p) => <li key={p} className="flex items-center gap-2"><Check size={16} strokeWidth={1.75} className="text-clay" /> {p}</li>)}
          </ul>
        </div>
      </section>

      <section className="section bg-sand" aria-labelledby="events-h">
        <div className="wrap">
          <SectionIntro eyebrow="Events we host" title={<span id="events-h">Perfect for every occasion</span>} />
          <ul className="mt-16 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {EVENTS.map((ev, i) => (
              <Reveal as="li" key={ev.title} delay={(i % 3) * 0.06} className="text-center">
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
            <img src={PHOTOS.buffet} alt="Buffet counter set up in the banquet hall" loading="lazy" className="img-cover" />
          </Reveal>
          <div>
            <SectionIntro align="left" eyebrow="In-house catering" title={<span id="food-h">Food your guests will remember</span>}>
              <p>{hall?.cateringDescription || 'Our kitchen serves fresh, home-style Indian food with a focus on quality and hygiene.'} Custom menus on request; ask us for per-plate prices.</p>
            </SectionIntro>
            {(hall?.cuisineTypes?.length > 0 || hall?.mealOptions?.length > 0) && (
              <Reveal><p className="mt-6 text-[15px] text-ink-soft">{[...(hall.cuisineTypes || []), ...(hall.mealOptions || [])].join(' · ')}</p></Reveal>
            )}
          </div>
        </div>
      </section>

      {photos.length > 0 && (
        <section className="pb-24 sm:pb-32" aria-label="Event photos">
          <div className="wrap grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {photos.slice(0, 6).map((p, i) => (
              <button key={p.src} type="button" onClick={() => setViewer(i)} className="group relative aspect-[4/3] overflow-hidden rounded-[22px] bg-sand" aria-label={`Open photo: ${p.alt}`}>
                <img src={p.src} alt={p.alt} loading="lazy" className="img-cover transition-transform duration-700 group-hover:scale-[1.04]" />
              </button>
            ))}
          </div>
          <Lightbox items={photos} index={viewer} onChange={setViewer} />
        </section>
      )}

      <section id="enquire" className="section bg-sage scroll-mt-20" aria-labelledby="enq-h">
        <div className="wrap grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <SectionIntro align="left" eyebrow="Plan your event" title={<span id="enq-h">Tell us about your day</span>}>
            <p>Share a few details and we will call you back with availability and a quote.</p>
            <p className="text-[16px]">Prefer to talk? Call <a className="link-line" href={`tel:${HOTEL.phone}`}>{HOTEL.phoneLabel}</a>.</p>
          </SectionIntro>
          <Reveal className="rounded-[28px] bg-ivory p-6 sm:p-10"><EnquiryForm /></Reveal>
        </div>
      </section>
    </SiteLayout>
  );
};

export default Banquet;
