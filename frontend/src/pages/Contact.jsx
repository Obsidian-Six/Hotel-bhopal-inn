import { useState } from 'react';
import { ArrowUpRight, Phone, Mail, MapPin } from 'lucide-react';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import { PageHero, Reveal, SectionIntro, WhatsAppIcon } from '@/site/ui';
import { HOTEL, PHOTOS, addressLine, waLink } from '@/site/hotel';

const ROUTES = [
  ['From Rani Kamlapati Railway Station', 'About 10 minutes by auto-rickshaw or cab.'],
  ['From Raja Bhoj Airport', 'Around 18 km. A prepaid taxi or app cab takes about 25 to 30 minutes.'],
  ['From ISBT bus stand', 'About a 15-minute drive. Local transport is available day and night.'],
];

const SUBJECTS = ['Room booking', 'Banquet or event', 'Food order', 'Something else'];

// Sends the message to the front desk on WhatsApp, where the team replies fastest.
const ContactForm = () => {
  const [f, setF] = useState({ name: '', mobile: '', subject: SUBJECTS[0], message: '' });
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = (e) => {
    e.preventDefault();
    const text = `Hello Hotel Bhopal Inn,\n\nName: ${f.name}\nMobile: ${f.mobile}\nAbout: ${f.subject}\n\n${f.message}`;
    window.open(waLink(text), '_blank', 'noopener');
    setSent(true);
  };
  return (
    <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
      <label className="block"><span className="field-label">Your name *</span><input required className="field" autoComplete="name" value={f.name} onChange={set('name')} /></label>
      <label className="block"><span className="field-label">Mobile number *</span><input required className="field" type="tel" inputMode="tel" autoComplete="tel" value={f.mobile} onChange={set('mobile')} /></label>
      <label className="block sm:col-span-2"><span className="field-label">What is it about?</span>
        <select className="field" value={f.subject} onChange={set('subject')}>{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select>
      </label>
      <label className="block sm:col-span-2"><span className="field-label">Your message *</span>
        <textarea required rows={5} className="field" value={f.message} onChange={set('message')} placeholder="Dates, number of guests, questions…" />
      </label>
      {sent && <p role="status" className="sm:col-span-2 rounded-xl bg-linen px-4 py-3 text-[15px]">WhatsApp has opened with your message. Press send there and we will reply shortly.</p>}
      <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-2">
        <button type="submit" className="pill-clay"><WhatsAppIcon className="w-[18px] h-[18px]" /> Send on WhatsApp</button>
        <a href={`mailto:${HOTEL.email}`} className="link-line text-[15px]">or email us</a>
      </div>
    </form>
  );
};

const Contact = () => {
  useSeo({
    title: 'Contact Hotel Bhopal Inn | Phone, WhatsApp & Directions, Danish Nagar, Bhopal',
    description: `Call ${HOTEL.phoneLabel} or WhatsApp Hotel Bhopal Inn. Address: ${addressLine}. 10 minutes from Rani Kamlapati Railway Station.`,
    path: '/contact',
    image: PHOTOS.reception,
    schema: breadcrumbSchema([['Home', '/'], ['Contact', '/contact']]),
  });

  const ways = [
    { Icon: Phone, label: 'Call us', value: `${HOTEL.phoneLabel} / ${HOTEL.phone2Label}`, href: `tel:${HOTEL.phone}` },
    { Icon: WhatsAppIcon, label: 'WhatsApp', value: 'Chat with the front desk', href: waLink(), ext: true },
    { Icon: Mail, label: 'Email', value: HOTEL.email, href: `mailto:${HOTEL.email}` },
    { Icon: MapPin, label: 'Address', value: addressLine, href: HOTEL.mapsUrl, ext: true },
  ];

  return (
    <SiteLayout overlay>
      <PageHero image={PHOTOS.reception} eyebrow="Contact" title="We’re here to help" height="short" position="center 40%" />

      <section className="section">
        <div className="wrap grid gap-16 lg:grid-cols-[1fr_1.2fr] lg:gap-24">
          <div>
            <SectionIntro align="left" title="Talk to us" size="md">
              <p>Our front desk is open 24 hours. Call, WhatsApp or send a message and we will get back to you.</p>
            </SectionIntro>
            <Reveal>
              <ul className="mt-10 border-t border-line">
                {ways.map((w) => (
                  <li key={w.label} className="border-b border-line">
                    <a href={w.href} {...(w.ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="group flex items-start gap-5 py-6">
                      <w.Icon className="mt-1 h-[22px] w-[22px] shrink-0" size={22} strokeWidth={1.25} />
                      <span className="flex-1">
                        <span className="block text-[13px] text-ink-soft">{w.label}</span>
                        <span className="block text-[17px] group-hover:underline underline-offset-4">{w.value}</span>
                      </span>
                      <ArrowUpRight size={18} strokeWidth={1.25} className="mt-1 opacity-40 group-hover:opacity-100" />
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-[15px] text-ink-soft">Check-in from {HOTEL.checkIn} · Check-out by {HOTEL.checkOut}</p>
            </Reveal>
          </div>
          <Reveal className="rounded-[28px] bg-sand p-6 sm:p-10">
            <h2 className="display-sm mb-8">Send us a message</h2>
            <ContactForm />
          </Reveal>
        </div>
      </section>

      <section className="section bg-linen" aria-labelledby="reach-h">
        <div className="wrap grid gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-20 items-center">
          <div>
            <SectionIntro align="left" eyebrow="Getting here" title={<span id="reach-h">How to reach us</span>} />
            <Reveal>
              <dl className="mt-10 space-y-7">
                {ROUTES.map(([t, d]) => (
                  <div key={t} className="border-t border-ink/20 pt-5">
                    <dt className="display-sm">{t}</dt>
                    <dd className="mt-2 text-[17px] text-ink/80">{d}</dd>
                  </div>
                ))}
              </dl>
              <a href={HOTEL.mapsUrl} target="_blank" rel="noopener noreferrer" className="pill-line mt-10">Open in Google Maps <ArrowUpRight size={16} strokeWidth={1.5} /></a>
            </Reveal>
          </div>
          <Reveal className="aspect-[4/3] overflow-hidden rounded-[28px] bg-white">
            <iframe title="Map showing Hotel Bhopal Inn" src={HOTEL.mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-full w-full border-0" allowFullScreen />
          </Reveal>
        </div>
      </section>
    </SiteLayout>
  );
};

export default Contact;
