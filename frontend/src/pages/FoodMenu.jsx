import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, X, ShoppingBag } from 'lucide-react';
import SiteLayout from '@/site/SiteLayout';
import useSeo, { breadcrumbSchema } from '@/site/useSeo';
import useApi from '@/site/useApi';
import { PageHero, Reveal, SectionIntro, Spinner, WhatsAppIcon } from '@/site/ui';
import { PHOTOS, mediaUrl, waLink } from '@/site/hotel';

const price = (i) => Number(i.cost ?? i.price ?? 0);
const keyOf = (i) => i._id || i.name;
const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;

const VegMark = ({ veg }) => (
  <span title={veg ? 'Vegetarian' : 'Non-vegetarian'} className={`inline-grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border ${veg ? 'border-emerald-700' : 'border-red-700'}`}>
    <span className={`h-2 w-2 rounded-full ${veg ? 'bg-emerald-700' : 'bg-red-700'}`} />
  </span>
);

const ItemRow = ({ item, qty, onAdd, onRemove }) => (
  <li className="flex gap-5 border-b border-line py-6">
    {item.picture && (
      <div className="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-2xl bg-sand">
        <img src={mediaUrl(item.picture, 480)} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} className="img-cover" />
      </div>
    )}
    <div className="min-w-0 flex-1">
      <div className="flex items-start justify-between gap-4">
        <h3 className="flex items-center gap-2 text-[18px] font-medium leading-snug">
          {item.isVeg !== undefined && <VegMark veg={item.isVeg} />} {item.name}
        </h3>
        {price(item) > 0 && <span className="shrink-0 font-display text-[20px]">{rupees(price(item))}</span>}
      </div>
      {item.description && <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft line-clamp-2">{item.description}</p>}
      <div className="mt-3">
        {qty ? (
          <div className="inline-flex items-center gap-4 rounded-full border border-ink px-1.5 py-1">
            <button type="button" aria-label={`One less ${item.name}`} onClick={onRemove} className="grid h-8 w-8 place-items-center rounded-full hover:bg-sand"><Minus size={14} /></button>
            <span className="min-w-[1ch] text-center tabular-nums">{qty}</span>
            <button type="button" aria-label={`One more ${item.name}`} onClick={onAdd} className="grid h-8 w-8 place-items-center rounded-full hover:bg-sand"><Plus size={14} /></button>
          </div>
        ) : (
          <button type="button" onClick={onAdd} className="pill-line !px-5 !py-2.5 text-[14px]">Add</button>
        )}
      </div>
    </div>
  </li>
);

const FoodMenu = () => {
  const cats = useApi('/api/menu/categories', []);
  const items = useApi('/api/menu/items', []);
  const specials = useApi('/api/menu/specials', []);
  const [active, setActive] = useState(null);
  const [cart, setCart] = useState([]);
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState({ name: '', address: '' });
  const [err, setErr] = useState('');

  const categories = useMemo(() => {
    const list = Array.isArray(cats.data) ? cats.data : [];
    const all = Array.isArray(items.data) ? items.data : [];
    return list.filter((c) => all.some((i) => i.category?._id === c._id));
  }, [cats.data, items.data]);
  const current = active || categories[0]?._id;
  const shown = (Array.isArray(items.data) ? items.data : []).filter((i) => i.category?._id === current);
  const specialList = Array.isArray(specials.data) ? specials.data : [];

  useEffect(() => {
    if (!open) return undefined;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = ''; };
  }, [open]);

  const qtyOf = (i) => cart.find((c) => keyOf(c) === keyOf(i))?.quantity || 0;
  const add = (i) => setCart((c) => (c.some((x) => keyOf(x) === keyOf(i)) ? c.map((x) => (keyOf(x) === keyOf(i) ? { ...x, quantity: x.quantity + 1 } : x)) : [...c, { ...i, quantity: 1 }]));
  const remove = (i) => setCart((c) => c.flatMap((x) => (keyOf(x) !== keyOf(i) ? [x] : x.quantity > 1 ? [{ ...x, quantity: x.quantity - 1 }] : [])));
  const count = cart.reduce((a, i) => a + i.quantity, 0);
  const total = cart.reduce((a, i) => a + price(i) * i.quantity, 0);

  const place = () => {
    if (!order.name.trim() || !order.address.trim()) { setErr('Please add your name and room number or address.'); return; }
    const lines = cart.map((i) => `${i.name} x${i.quantity} - ${rupees(price(i) * i.quantity)}`).join('\n');
    const msg = `*NEW FOOD ORDER - BHOPAL INN*\n\n*Customer Details:*\nName: ${order.name}\nAddress: ${order.address}\n\n*Order Summary:*\n${lines}\n\n*Total Amount: ${rupees(total)}*`;
    window.open(waLink(msg), '_blank', 'noopener');
    setCart([]);
    setOpen(false);
    setErr('');
  };

  useSeo({
    title: 'Food Menu & Room Service | Order Food | Hotel Bhopal Inn, Bhopal',
    description: 'See the full food menu at Hotel Bhopal Inn, Bhopal: breakfast, thalis, main course, biryani, snacks, pizza and drinks. Order on WhatsApp for your room.',
    path: '/menu',
    image: PHOTOS.buffet,
    schema: breadcrumbSchema([['Home', '/'], ['Food Menu', '/menu']]),
  });

  const loading = (cats.loading || items.loading) && !categories.length;

  return (
    <SiteLayout overlay>
      <PageHero image={PHOTOS.buffet} eyebrow="Dine" title="Our menu" height="short">
        Fresh, home-style food from our kitchen. Pick your dishes and send the order on WhatsApp.
      </PageHero>

      <section className="section">
        <div className="wrap">
          <SectionIntro title="What would you like today?">
            <p>Add dishes to your order, then send it to our kitchen on WhatsApp. We will confirm the time and the total.</p>
          </SectionIntro>

          {loading ? <Spinner /> : (
            <div className="mt-14 grid gap-10 lg:grid-cols-[260px_1fr] lg:gap-16">
              <nav aria-label="Menu sections" className="lg:sticky lg:top-28 self-start -mx-5 px-5 sm:mx-0 sm:px-0 overflow-x-auto lg:overflow-visible [scrollbar-width:none]">
                <ul className="flex gap-2 lg:flex-col lg:gap-1">
                  {categories.map((c) => (
                    <li key={c._id} className="shrink-0">
                      <button
                        type="button"
                        onClick={() => setActive(c._id)}
                        aria-current={current === c._id}
                        className={`whitespace-nowrap rounded-full px-5 py-2.5 text-left text-[15px] transition-colors lg:w-full ${current === c._id ? 'bg-ink text-ivory' : 'border border-line lg:border-transparent hover:border-ink'}`}
                      >
                        {c.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
              <div>
                <h2 className="display-md">{categories.find((c) => c._id === current)?.name}</h2>
                <ul className="mt-4 border-t border-line">
                  {shown.map((i) => <ItemRow key={i._id} item={i} qty={qtyOf(i)} onAdd={() => add(i)} onRemove={() => remove(i)} />)}
                </ul>
              </div>
            </div>
          )}
        </div>
      </section>

      {specialList.length > 0 && (
        <section className="section bg-sand">
          <div className="wrap space-y-20">
            {specialList.map((s, si) => (
              <div key={s._id || si} className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
                <Reveal className="relative aspect-[4/5] overflow-hidden rounded-[28px] bg-ivory">
                  {s.image && <img src={mediaUrl(s.image, 960)} alt={s.heading} loading="lazy" className="img-cover" />}
                </Reveal>
                <div>
                  <p className="eyebrow mb-3">Specials</p>
                  <h2 className="display-lg">{s.heading}</h2>
                  <ul className="mt-6 border-t border-line">
                    {(s.items || []).map((it, i) => {
                      const item = { ...it, cost: it.price, _id: `special-${si}-${i}` };
                      return <ItemRow key={item._id} item={item} qty={qtyOf(item)} onAdd={() => add(item)} onRemove={() => remove(item)} />;
                    })}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <AnimatePresence>
        {count > 0 && !open && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-5 left-4 right-[88px] z-[245] flex justify-center sm:left-0 sm:right-0 pointer-events-none"
          >
            <button type="button" onClick={() => setOpen(true)} className="pill-ink pointer-events-auto w-full sm:w-auto !py-4 shadow-xl">
              <ShoppingBag size={18} strokeWidth={1.5} /> View order · {count} · {rupees(total)}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} className="fixed inset-0 z-[350] bg-ink/50" />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Your order"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="site fixed inset-y-0 right-0 z-[360] flex w-full max-w-md flex-col bg-ivory"
            >
              <div className="flex items-center justify-between border-b border-line px-6 py-5">
                <h2 className="display-sm">Your order</h2>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full hover:bg-sand"><X size={20} /></button>
              </div>
              <ul className="flex-1 overflow-y-auto px-6">
                {cart.map((i) => (
                  <li key={keyOf(i)} className="flex items-center gap-4 border-b border-line py-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{i.name}</p>
                      <p className="text-[14px] text-ink-soft">{rupees(price(i))} × {i.quantity}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button type="button" aria-label="One less" onClick={() => remove(i)} className="grid h-8 w-8 place-items-center rounded-full border border-line"><Minus size={14} /></button>
                      <span className="tabular-nums">{i.quantity}</span>
                      <button type="button" aria-label="One more" onClick={() => add(i)} className="grid h-8 w-8 place-items-center rounded-full border border-line"><Plus size={14} /></button>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="space-y-4 border-t border-line bg-sand px-6 py-6">
                <div className="flex justify-between text-[18px]"><span>Total</span><span className="font-display text-[24px]">{rupees(total)}</span></div>
                <input className="field" placeholder="Your name" value={order.name} onChange={(e) => setOrder({ ...order, name: e.target.value })} autoComplete="name" />
                <textarea className="field" rows={2} placeholder="Room number or delivery address" value={order.address} onChange={(e) => setOrder({ ...order, address: e.target.value })} />
                {err && <p className="text-[14px] text-red-700">{err}</p>}
                <button type="button" onClick={place} className="pill-clay w-full"><WhatsAppIcon className="w-[18px] h-[18px]" /> Send order on WhatsApp</button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </SiteLayout>
  );
};

export default FoodMenu;
