import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { HOTEL, MAIN_LINKS, addressLine, waLink } from './hotel';
import { Logo } from './SiteHeader';
import { WhatsAppIcon, InstagramIcon } from './ui';

const SiteFooter = () => (
  <footer className="bg-ink text-ivory">
    <div className="wrap pt-20 sm:pt-28 pb-10">
      <div className="flex flex-col items-center text-center">
        <Link to="/" aria-label={`${HOTEL.name} home`}><Logo light className="h-20 sm:h-24" /></Link>
        <p className="mt-8 font-display text-[24px] sm:text-[30px] leading-snug max-w-2xl text-ivory/90">
          A calm, comfortable stay in the heart of Bhopal.
        </p>
        <Link to="/booking" className="pill-clay mt-8">Book your stay</Link>
      </div>

      <div className="mt-20 grid gap-12 border-t border-white/15 pt-14 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <p className="eyebrow !text-ivory/60 mb-5">Discover</p>
          <ul className="grid grid-cols-2 gap-x-5 sm:gap-x-8 gap-y-1">
            {MAIN_LINKS.map((l) => (
              <li key={l.to}><Link to={l.to} className="whitespace-nowrap font-display text-[19px] sm:text-[24px] leading-[1.6] hover:text-clay transition-colors">{l.label}</Link></li>
            ))}
          </ul>
        </div>

        <div className="space-y-3 text-[16px] text-ivory/80">
          <p className="eyebrow !text-ivory/60 mb-5">Contact</p>
          <a href={`tel:${HOTEL.phone}`} className="block hover:text-ivory">{HOTEL.phoneLabel}</a>
          <a href={`tel:${HOTEL.phone2}`} className="block hover:text-ivory">{HOTEL.phone2Label}</a>
          <a href={`mailto:${HOTEL.email}`} className="block hover:text-ivory">{HOTEL.email}</a>
          <a href={HOTEL.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 hover:text-ivory pt-2">
            {addressLine} <ArrowUpRight size={15} className="mt-1 shrink-0" />
          </a>
        </div>

        <div className="space-y-3 text-[16px] text-ivory/80">
          <p className="eyebrow !text-ivory/60 mb-5">Good to know</p>
          <p>Check-in from {HOTEL.checkIn}</p>
          <p>Check-out by {HOTEL.checkOut}</p>
          <p>Front desk open 24 hours</p>
          <div className="flex gap-3 pt-4">
            <a href={waLink()} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="grid h-11 w-11 place-items-center rounded-full border border-white/25 hover:bg-white hover:text-ink transition-colors">
              <WhatsAppIcon className="w-[18px] h-[18px]" />
            </a>
            <a href={HOTEL.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="grid h-11 w-11 place-items-center rounded-full border border-white/25 hover:bg-white hover:text-ink transition-colors">
              <InstagramIcon className="w-[18px] h-[18px]" />
            </a>
          </div>
        </div>
      </div>

      <div className="mt-16 flex flex-col-reverse gap-5 border-t border-white/15 pt-8 text-[14px] text-ivory/55 md:flex-row md:items-center md:justify-between">
        <p>
          © {new Date().getFullYear()} {HOTEL.name} by{' '}
          <a href="https://www.tenontenstays.com" target="_blank" rel="noopener noreferrer" className="hover:text-ivory">{HOTEL.brand}</a>
        </p>
        <nav aria-label="Policies" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link to="/faq" className="hover:text-ivory">FAQ</Link>
          <Link to="/privacy" className="hover:text-ivory">Privacy</Link>
          <Link to="/terms" className="hover:text-ivory">Terms</Link>
          <Link to="/refund" className="hover:text-ivory">Refunds</Link>
          <Link to="/my-bookings" className="hover:text-ivory">My bookings</Link>
        </nav>
      </div>
    </div>
  </footer>
);

export default SiteFooter;
