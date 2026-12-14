import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ArrowLeft, ArrowRight } from 'lucide-react';

// Full-screen photo viewer. `items`: [{ src, alt, caption }]. `index` null = closed.
const Lightbox = ({ items, index, onChange }) => {
  const open = index !== null && index !== undefined && items[index];
  useEffect(() => {
    if (!open) return undefined;
    window.__lenis?.stop();
    const key = (e) => {
      if (e.key === 'Escape') onChange(null);
      if (e.key === 'ArrowRight') onChange((index + 1) % items.length);
      if (e.key === 'ArrowLeft') onChange((index - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); window.__lenis?.start(); };
  }, [open, index, items.length, onChange]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[400] bg-ink/95 text-white flex flex-col"
          onClick={() => onChange(null)}
        >
          <div className="flex items-center justify-between px-5 py-4 sm:px-8">
            <span className="text-[15px] tabular-nums">{index + 1} / {items.length}</span>
            <button type="button" aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full border border-white/40 hover:bg-white hover:text-ink"><X size={18} /></button>
          </div>
          <div className="relative flex-1 min-h-0 flex items-center justify-center px-4 sm:px-20" onClick={(e) => e.stopPropagation()}>
            <img src={items[index].src} alt={items[index].alt || ''} className="max-h-full max-w-full object-contain rounded-xl" />
            {items.length > 1 && (
              <>
                <button type="button" aria-label="Previous photo" onClick={() => onChange((index - 1 + items.length) % items.length)} className="absolute left-3 sm:left-6 grid h-12 w-12 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white hover:text-ink"><ArrowLeft size={18} /></button>
                <button type="button" aria-label="Next photo" onClick={() => onChange((index + 1) % items.length)} className="absolute right-3 sm:right-6 grid h-12 w-12 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white hover:text-ink"><ArrowRight size={18} /></button>
              </>
            )}
          </div>
          <p className="px-5 py-5 text-center text-[15px] text-white/80 min-h-[3.5rem]">{items[index].caption || ''}</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default Lightbox;
