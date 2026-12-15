import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Plus } from 'lucide-react';

export const WhatsAppIcon = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
  </svg>
);

export const InstagramIcon = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);

const EASE = [0.22, 1, 0.36, 1];

// Fades content up as it scrolls into view, like the reference. With "reduce motion" switched on
// in the device settings it still fades in, just without moving.
export const Reveal = ({ children, delay = 0, className = '', as = 'div', y = 44 }) => {
  const reduce = useReducedMotion();
  const M = motion[as] || motion.div;
  return (
    <M
      className={className}
      initial={{ opacity: 0, y: reduce ? 0 : y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: reduce ? 0.6 : 1.1, ease: EASE, delay }}
    >
      {children}
    </M>
  );
};

// A photo that settles into its frame as it scrolls into view (slight zoom-out and fade).
// The parent should clip (overflow-hidden), as every photo frame on the site does.
export const RevealImg = ({ className = 'img-cover', delay = 0, ...img }) => {
  const reduce = useReducedMotion();
  return (
    <motion.img
      {...img}
      className={className}
      initial={{ opacity: 0, scale: reduce ? 1 : 1.14 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ opacity: { duration: 0.9, delay }, scale: { duration: 1.6, ease: EASE, delay } }}
    />
  );
};

// Children that appear one after another (lists, icon rows, card grids).
export const Stagger = ({ children, className = '', as = 'div', gap = 0.09 }) => {
  const reduce = useReducedMotion();
  const M = motion[as] || motion.div;
  return (
    <M
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: gap } } }}
    >
      {React.Children.map(children, (child) => child && (
        <motion.div
          variants={{ hidden: { opacity: 0, y: reduce ? 0 : 32 }, show: { opacity: 1, y: 0, transition: { duration: 0.9, ease: EASE } } }}
        >
          {child}
        </motion.div>
      ))}
    </M>
  );
};

// Small uppercase label, large calm heading, optional text. The building block of every section.
export const SectionIntro = ({ eyebrow, title, children, align = 'center', as = 'h2', size = 'lg', className = '' }) => {
  const H = as;
  const center = align === 'center';
  return (
    <Reveal className={`${center ? 'text-center mx-auto' : ''} max-w-3xl ${className}`}>
      {eyebrow && <p className="eyebrow mb-4 sm:mb-5">{eyebrow}</p>}
      {title && <H className={size === 'xl' ? 'display-xl' : size === 'md' ? 'display-md' : 'display-lg'}>{title}</H>}
      {children && <div className={`lead mt-5 sm:mt-6 space-y-4 ${center ? 'mx-auto' : ''}`}>{children}</div>}
    </Reveal>
  );
};

// Question list that opens one answer at a time, with a thin line between rows.
export const Accordion = ({ items, defaultOpen = -1, tone = 'ink' }) => {
  const [open, setOpen] = useState(defaultOpen);
  const line = tone === 'light' ? 'border-white/20' : 'border-ink/15';
  return (
    <div className={`border-t ${line}`}>
      {items.map((it, i) => {
        const isOpen = open === i;
        return (
          <div key={it.q} className={`border-b ${line}`}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? -1 : i)}
              className="w-full flex items-center justify-between gap-6 py-6 text-left"
            >
              <span className="font-display text-[20px] sm:text-[24px] leading-snug">{it.q}</span>
              <Plus size={22} strokeWidth={1.25} className={`shrink-0 transition-transform duration-300 ${isOpen ? 'rotate-45' : ''}`} />
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className={`pb-7 pr-10 text-[17px] leading-relaxed ${tone === 'light' ? 'text-white/75' : 'text-ink-soft'}`}>{it.a}</div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
};

// Full-bleed photo at the top of inner pages, with the page name set large.
export const PageHero = ({ image, eyebrow, title, children, height = 'tall', position = 'center' }) => (
  <section className={`relative flex items-end overflow-hidden bg-ink text-white ${height === 'tall' ? 'min-h-[78svh] sm:min-h-[86svh]' : 'min-h-[60svh]'}`}>
    {image && <img src={image} alt="" className="img-cover" style={{ objectPosition: position }} fetchPriority="high" />}
    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/20 to-black/35" />
    <div className="wrap relative pb-14 sm:pb-20 pt-40">
      <Reveal>
        {eyebrow && <p className="eyebrow !text-white/85 mb-4">{eyebrow}</p>}
        <h1 className="display-xl max-w-4xl">{title}</h1>
        {children && <div className="mt-6 text-[18px] sm:text-[20px] text-white/90 max-w-2xl leading-relaxed">{children}</div>}
      </Reveal>
    </div>
  </section>
);

export const Spinner = ({ className = '' }) => (
  <div className={`flex justify-center py-20 ${className}`}>
    <div className="h-9 w-9 rounded-full border-2 border-ink/15 border-t-ink animate-spin" />
  </div>
);
