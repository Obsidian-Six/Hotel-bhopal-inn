import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Phone, ArrowUpRight, Coffee } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import config from '@/config';
import { HOTEL, MAIN_LINKS, BREAKFAST_OFFER, addressLine, waLink } from './hotel';
import { WhatsAppIcon, InstagramIcon } from './ui';


export const Logo = ({ light, className = '' }) => (
  <picture>
    <source srcSet={light ? '/brand/logo-light.webp' : '/brand/logo.webp'} type="image/webp" />
    <img src={light ? '/brand/logo-light.png' : '/brand/logo.png'} alt={HOTEL.name} width="536" height="194" className={`w-auto ${className}`} />
  </picture>
);

const Burger = ({ open }) => (
  <span className="relative block h-3.5 w-6" aria-hidden="true">
    <span className={`absolute left-0 h-px w-6 bg-current transition-all duration-300 ${open ? 'top-1.5 rotate-45' : 'top-0'}`} />
    <span className={`absolute left-0 top-1.5 h-px w-6 bg-current transition-opacity duration-200 ${open ? 'opacity-0' : ''}`} />
    <span className={`absolute left-0 h-px w-6 bg-current transition-all duration-300 ${open ? 'top-1.5 -rotate-45' : 'top-3'}`} />
  </span>
);

/**
 * Menu button on the left, logo in the middle, Book Now on the right.
 * `overlay`: sits on top of a full-screen photo or video until the guest scrolls.
 */
const SiteHeader = ({ overlay = false }) => {
  const [scrolled, setScrolled] = useState(false);
  // The menu is open for one page only, so it closes by itself when the guest follows a link.
  const [openAt, setOpenAt] = useState(null);
  const [roomLinks, setRoomLinks] = useState([]);
  const { pathname } = useLocation();
  const open = openAt === pathname;
  const setOpen = (v) => setOpenAt((cur) => ((typeof v === 'function' ? v(cur === pathname) : v) ? pathname : null));
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (open) html.style.overflow = 'hidden';
    else html.style.overflow = '';
    const esc = (e) => e.key === 'Escape' && setOpenAt(null);
    window.addEventListener('keydown', esc);
    return () => { html.style.overflow = ''; window.removeEventListener('keydown', esc); };
  }, [open]);

  useEffect(() => {
    let alive = true;
    fetch(`${config.API_URL}/api/rooms`)
      .then((r) => r.json())
      .then((d) => alive && Array.isArray(d) && setRoomLinks(d.filter((r) => r.isActive !== false).map((r) => ({ to: `/rooms/${r.category}`, label: r.title }))))
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const clear = overlay && !scrolled && !open;
  const bar = clear
    ? 'text-white bg-gradient-to-b from-black/45 to-transparent'
    : 'text-ink bg-ivory/95 backdrop-blur-md shadow-[0_1px_0_rgba(27,35,43,0.08)]';

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[400] focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-ivory">
        Skip to main content
      </a>
      <header className={`fixed inset-x-0 top-0 z-[300] transition-colors duration-500 ${bar}`}>
        <Link
          to="/booking"
          className="flex h-8 items-center justify-center gap-2 bg-clay px-4 text-[12.5px] sm:text-[14px] text-ivory hover:bg-clay-dark transition-colors"
        >
          <Coffee size={15} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
          <span className="truncate"><span className="font-semibold">{BREAKFAST_OFFER.title}</span><span className="hidden sm:inline"> · our lowest price, only on this website</span></span>
          <span className="shrink-0 underline underline-offset-2">Book now</span>
        </Link>
        <div className={`wrap grid grid-cols-[1fr_auto_1fr] items-center transition-[height] duration-500 ${scrolled ? 'h-[68px]' : 'h-[76px] sm:h-[88px]'}`}>
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls="site-menu"
              className="-ml-2 flex items-center gap-3 rounded-full px-2 py-2 text-[15px]"
            >
              <Burger open={open} />
              <span className="hidden sm:inline">{open ? 'Close' : 'Menu'}</span>
            </button>
            <nav aria-label="Quick links" className={`hidden items-center gap-7 text-[15px] ${open ? "" : "xl:flex"}`}>
              {MAIN_LINKS.slice(0, 3).map((l) => (
                <NavLink key={l.to} to={l.to} className={({ isActive }) => `underline-offset-[6px] decoration-1 hover:underline ${isActive ? 'underline' : ''}`}>
                  {l.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <Link to="/" aria-label={`${HOTEL.name} home`} className="block">
            <Logo light={clear} className={`transition-all duration-500 ${scrolled ? 'h-9 sm:h-11' : 'h-10 sm:h-[60px]'}`} />
          </Link>

          <div className="flex items-center justify-end gap-5">
            <a href={`tel:${HOTEL.phone}`} className="hidden lg:flex items-center gap-2 text-[15px]">
              <Phone size={16} strokeWidth={1.5} /> {HOTEL.phoneLabel}
            </a>
            <Link to="/booking" className="pill-clay !px-4 !py-2.5 sm:!px-6 sm:!py-3 text-[13px] sm:text-[15px] whitespace-nowrap">
              Book Now
            </Link>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div
            id="site-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="fixed inset-0 z-[250] overflow-y-auto bg-ivory text-ink"
          >
            <div className="wrap pt-36 sm:pt-44 pb-16 grid gap-14 lg:grid-cols-[1.4fr_1fr]">
              <nav aria-label="Main">
                <p className="eyebrow mb-6">Discover Hotel Bhopal Inn</p>
                <ul className="space-y-1">
                  {[{ to: '/', label: 'Home' }, ...MAIN_LINKS].map((l, i) => (
                    <motion.li
                      key={l.to}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.05 + i * 0.04, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <NavLink
                        to={l.to}
                        end={l.to === '/'}
                        className={({ isActive }) => `group inline-flex items-baseline gap-3 font-display text-[36px] sm:text-[52px] leading-[1.15] transition-colors hover:text-clay ${isActive ? 'text-clay' : ''}`}
                      >
                        {l.label}
                      </NavLink>
                      {l.to === '/rooms' && roomLinks.length > 0 && (
                        <div className="flex flex-wrap gap-x-6 gap-y-1 pb-2 pl-1 text-[16px] text-ink-soft">
                          {roomLinks.map((r) => <Link key={r.to} to={r.to} className="link-line">{r.label}</Link>)}
                        </div>
                      )}
                    </motion.li>
                  ))}
                </ul>
              </nav>

              <motion.aside
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.25, duration: 0.5 }}
                className="lg:pt-12 space-y-10 text-[16px]"
              >
                <div className="rounded-3xl bg-linen p-8">
                  <p className="font-display text-[28px] leading-tight">Free breakfast when you book direct</p>
                  <p className="mt-3 text-ink-soft">Our best rate, breakfast on us every morning, no booking fees, and pay at the hotel on most dates.</p>
                  <Link to="/booking" className="pill-clay mt-6">Book your stay</Link>
                </div>
                <div className="space-y-3">
                  <p className="eyebrow">Talk to us</p>
                  <a href={`tel:${HOTEL.phone}`} className="flex items-center gap-3"><Phone size={18} strokeWidth={1.5} /> {HOTEL.phoneLabel}</a>
                  <a href={waLink()} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3"><WhatsAppIcon className="w-[18px] h-[18px]" /> WhatsApp us</a>
                  <a href={HOTEL.instagram} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3"><InstagramIcon className="w-[18px] h-[18px]" /> {HOTEL.instagramHandle}</a>
                </div>
                <div className="space-y-2">
                  <p className="eyebrow">Find us</p>
                  <a href={HOTEL.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 link-line">{addressLine} <ArrowUpRight size={16} className="mt-1 shrink-0" /></a>
                </div>
                <div className="space-y-2">
                  <p className="eyebrow">Your bookings</p>
                  {user ? (
                    <div className="flex gap-6">
                      <Link to="/my-bookings" className="link-line">My bookings</Link>
                      <button type="button" className="link-line" onClick={() => { logout(); setOpen(false); navigate('/'); }}>Sign out</button>
                    </div>
                  ) : (
                    <Link to="/my-bookings" className="link-line">Find my booking</Link>
                  )}
                </div>
              </motion.aside>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default SiteHeader;
