import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, X, ShoppingBag, BedDouble, CheckCircle2, Clock, XCircle, Phone } from 'lucide-react';
import config from '@/config';
import SiteLayout from '@/site/SiteLayout';
import useSeo from '@/site/useSeo';
import { seoFor } from '@/site/seoPages';
import useApi from '@/site/useApi';
import { PageHero, Reveal, SectionIntro, Spinner, WhatsAppIcon } from '@/site/ui';
import { HOTEL, PHOTOS, mediaUrl, waLink } from '@/site/hotel';

// Room service: a staying guest picks their room, gives their name and mobile number,
// and the order goes straight to the front desk, which checks it against the guest list.
// The room QR code opens /menu?room=203 so the room is already filled in.
const ROOM_KEY = 'bhi_room_service';      // { room, name, phone, via, at }
const ORDERS_KEY = 'bhi_room_orders';     // [{ id, token, at }]
const DAY = 24 * 60 * 60 * 1000;
const readJson = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

const price = (i) => Number(i.cost ?? i.price ?? 0);
const keyOf = (i) => i.ref || i._id || i.name;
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
        ) : price(item) > 0 ? (
          <button type="button" onClick={onAdd} className="pill-line !px-5 !py-2.5 text-[14px]">Add</button>
        ) : (
          <span className="text-[14px] text-ink-soft">Ask reception for the price</span>
        )}
      </div>
    </div>
  </li>
);

const STATUS = {
  New: { icon: Clock, tone: 'text-amber-800 bg-amber-50 border-amber-200', title: 'Sent to the kitchen', text: 'The front desk will confirm it in a minute or two.' },
  Accepted: { icon: CheckCircle2, tone: 'text-emerald-800 bg-emerald-50 border-emerald-200', title: 'Confirmed, being prepared', text: 'It will come to your room and go on your room bill.' },
  Rejected: { icon: XCircle, tone: 'text-red-800 bg-red-50 border-red-200', title: 'The kitchen could not take this order', text: 'Please call reception and we will sort it out.' },
};

const OrderStatus = ({ o }) => {
  const st = STATUS[o.status] || STATUS.New;
  const Icon = st.icon;
  const time = o.createdAt ? new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <div className={`rounded-2xl border px-5 py-4 ${st.tone}`} role="status">
      <div className="flex items-start gap-3">
        <Icon size={20} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{st.title}{o.status === 'Accepted' && o.kotNo ? ` · ${o.kotNo}` : ''}</p>
          <p className="text-[14px] opacity-90">{o.status === 'Rejected' && o.rejectReason ? `${o.rejectReason}. ` : ''}{st.text}</p>
          <p className="mt-2 text-[14px] text-ink">
            Room {o.roomNumber}{time ? ` · ${time}` : ''} · {(o.items || []).map((i) => `${i.name} ×${i.qty}`).join(', ')} · <b>{rupees(o.amount)}</b>
          </p>
        </div>
      </div>
    </div>
  );
};

const FoodMenu = () => {
  const [params] = useSearchParams();
  const cats = useApi('/api/menu/categories', []);
  const items = useApi('/api/menu/items', []);
  const specials = useApi('/api/menu/specials', []);
  const roomList = useApi('/api/room-service/rooms', { rooms: [] });
  const [active, setActive] = useState(null);
  const [cart, setCart] = useState([]);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('room'); // 'room' | 'whatsapp'
  // QR code in the room: /menu?room=203 fills in (and locks) the room number.
  const qrRoom = (params.get('room') || '').trim().slice(0, 12);
  const [stay, setStay] = useState(() => {
    const saved = readJson(ROOM_KEY, null);
    const fresh = saved && Date.now() - (saved.at || 0) < 3 * DAY ? saved : { room: '', name: '', phone: '', via: 'Website' };
    if (!qrRoom) return fresh;
    return { room: qrRoom, via: 'Room QR', name: fresh.name || '', phone: fresh.phone || '' };
  });
  const [notes, setNotes] = useState('');
  const [order, setOrder] = useState({ name: '', address: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState([]); // this device's room orders from the last day, newest first


  const rooms = Array.isArray(roomList.data?.rooms) ? roomList.data.rooms : [];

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

  // Orders placed from this device: load their status, and keep checking while any is waiting.
  const refresh = useCallback(async () => {
    const list = readJson(ORDERS_KEY, []).filter((o) => Date.now() - (o.at || 0) < DAY);
    writeJson(ORDERS_KEY, list);
    const got = await Promise.all(list.map((o) => axios.get(`${config.API_URL}/api/room-service/orders/${o.id}`, { params: { token: o.token }, timeout: 12000 })
      .then((r) => r.data).catch(() => null)));
    setPlaced(got.filter(Boolean).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const waiting = placed.some((o) => o.status === 'New');
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setInterval(refresh, 10000);
    return () => clearInterval(t);
  }, [waiting, refresh]);

  const qtyOf = (i) => cart.find((c) => keyOf(c) === keyOf(i))?.quantity || 0;
  const add = (i) => setCart((c) => (c.some((x) => keyOf(x) === keyOf(i)) ? c.map((x) => (keyOf(x) === keyOf(i) ? { ...x, quantity: x.quantity + 1 } : x)) : [...c, { ...i, quantity: 1 }]));
  const remove = (i) => setCart((c) => c.flatMap((x) => (keyOf(x) !== keyOf(i) ? [x] : x.quantity > 1 ? [{ ...x, quantity: x.quantity - 1 }] : [])));
  const count = cart.reduce((a, i) => a + i.quantity, 0);
  const total = cart.reduce((a, i) => a + price(i) * i.quantity, 0);

  const placeToRoom = async () => {
    const name = String(stay.name || '').trim();
    const phone = String(stay.phone || '').replace(/\D/g, '').slice(-10);
    if (!stay.room) { setErr('Please choose your room number.'); return; }
    if (name.length < 2) { setErr('Please type the guest name.'); return; }
    if (!/^[6-9]\d{9}$/.test(phone)) { setErr('Please type your full 10-digit mobile number.'); return; }
    setBusy(true); setErr('');
    try {
      const r = await axios.post(`${config.API_URL}/api/room-service/orders`, {
        roomNumber: stay.room,
        guestName: name,
        phone,
        via: stay.via,
        notes,
        items: cart.map((i) => ({ ref: keyOf(i), qty: i.quantity })),
      }, { timeout: 20000 });
      writeJson(ROOM_KEY, { ...stay, name, phone, at: Date.now() });
      writeJson(ORDERS_KEY, [{ id: r.data.id, token: r.data.token, at: Date.now() }, ...readJson(ORDERS_KEY, [])].slice(0, 10));
      setPlaced((p) => [r.data, ...p]);
      setCart([]);
      setNotes('');
      setOpen(false);
      setTimeout(() => document.getElementById('your-orders')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
    } catch (e) {
      setErr(e.response?.data?.message || 'Could not send the order. Please check your internet, or call reception.');
    } finally {
      setBusy(false);
    }
  };

  const placeOnWhatsApp = () => {
    if (!order.name.trim() || !order.address.trim()) { setErr('Please add your name and delivery address.'); return; }
    const lines = cart.map((i) => `${i.name} x${i.quantity} - ${rupees(price(i) * i.quantity)}`).join('\n');
    const msg = `*NEW FOOD ORDER - BHOPAL INN*\n\n*Customer Details:*\nName: ${order.name}\nAddress: ${order.address}\n\n*Order Summary:*\n${lines}\n\n*Total Amount: ${rupees(total)}*`;
    window.open(waLink(msg), '_blank', 'noopener');
    setCart([]);
    setOpen(false);
    setErr('');
  };

  useSeo(seoFor('/menu'));

  const loading = (cats.loading || items.loading) && !categories.length;

  return (
    <SiteLayout overlay>
      <PageHero image={PHOTOS.buffet} eyebrow="Dine" title="Our menu" height="short">
        Fresh, home-style food from our kitchen. Staying with us? Order here and we bring it to your room.
      </PageHero>

      <section className="section">
        <div className="wrap">
          {qrRoom && (
            <div className="mb-10 flex items-center gap-3 rounded-2xl border border-line bg-sand px-5 py-4 text-[15px]">
              <BedDouble size={20} className="shrink-0" />
              <p>Ordering for <b>Room {qrRoom}</b>. Add your dishes and we will bring them up. It goes on your room bill, so you pay at checkout.</p>
            </div>
          )}

          {placed.length > 0 && (
            <div id="your-orders" className="mb-12 space-y-3">
              <p className="eyebrow">Your orders today</p>
              {placed.slice(0, 4).map((o) => <OrderStatus key={o.id} o={o} />)}
            </div>
          )}

          <SectionIntro title="What would you like today?">
            <p>Add dishes, choose your room, and the order goes straight to our kitchen. Not staying with us? You can still send the order on WhatsApp.</p>
            <p>Room service runs from 7 AM to 11 PM. Please allow 25 to 35 minutes. All prices include taxes.</p>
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
                      const item = { ...it, cost: it.price, ref: `special:${s._id}:${it._id}`, _id: `special-${si}-${i}` };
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
            <button type="button" onClick={() => { setErr(''); setOpen(true); }} className="pill-ink pointer-events-auto w-full sm:w-auto !py-4 shadow-xl">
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
              <div className="flex-1 overflow-y-auto">
                <ul className="px-6">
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
                <div className="px-6 py-5">
                  <div className="flex justify-between text-[18px]"><span>Total</span><span className="font-display text-[24px]">{rupees(total)}</span></div>
                </div>
              </div>

              <div className="space-y-4 border-t border-line bg-sand px-6 py-6">
                {!qrRoom && (
                  <div className="grid grid-cols-2 gap-1 rounded-full bg-ivory p-1 text-[14px]" role="tablist" aria-label="How to order">
                    <button type="button" role="tab" aria-selected={mode === 'room'} onClick={() => { setMode('room'); setErr(''); }} className={`rounded-full px-3 py-2.5 ${mode === 'room' ? 'bg-ink text-ivory' : ''}`}>I'm staying here</button>
                    <button type="button" role="tab" aria-selected={mode === 'whatsapp'} onClick={() => { setMode('whatsapp'); setErr(''); }} className={`rounded-full px-3 py-2.5 ${mode === 'whatsapp' ? 'bg-ink text-ivory' : ''}`}>Not staying</button>
                  </div>
                )}

                {mode === 'room' || qrRoom ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="field-label">Room number</span>
                        {qrRoom ? (
                          <input className="field" value={stay.room} readOnly aria-readonly="true" />
                        ) : rooms.length ? (
                          <select className="field" value={stay.room} onChange={(e) => setStay({ ...stay, room: e.target.value, via: 'Website' })}>
                            <option value="">Choose</option>
                            {rooms.map((r) => <option key={r} value={r}>{r}</option>)}
                          </select>
                        ) : (
                          <input className="field" inputMode="numeric" placeholder="e.g. 203" value={stay.room} onChange={(e) => setStay({ ...stay, room: e.target.value.trim(), via: 'Website' })} />
                        )}
                      </label>
                      <label className="block">
                        <span className="field-label">Guest name</span>
                        <input className="field" autoComplete="name" maxLength={60} placeholder="Your name" value={stay.name || ''} onChange={(e) => setStay({ ...stay, name: e.target.value })} />
                      </label>
                    </div>
                    <label className="block">
                      <span className="field-label">Mobile number</span>
                      <input className="field" type="tel" inputMode="tel" autoComplete="tel" maxLength={16} placeholder="10-digit mobile number" value={stay.phone || ''} onChange={(e) => setStay({ ...stay, phone: e.target.value.replace(/[^\d+ ]/g, '') })} />
                    </label>
                    <p className="-mt-1 text-[13px] text-ink-soft">Reception may call this number to confirm your order.</p>
                    <textarea className="field" rows={2} maxLength={200} placeholder="Anything for the kitchen? Less spicy, no onion…" value={notes} onChange={(e) => setNotes(e.target.value)} />
                    {err && <p className="text-[14px] text-red-700" role="alert">{err}</p>}
                    <button type="button" onClick={placeToRoom} disabled={busy} className="pill-clay w-full">
                      <BedDouble size={18} strokeWidth={1.5} /> {busy ? 'Sending…' : `Order to my room · ${rupees(total)}`}
                    </button>
                    <p className="text-center text-[13px] text-ink-soft">Added to your room bill. Pay at checkout. Questions? <a className="link-line" href={`tel:${HOTEL.phone}`}><Phone size={12} className="inline" /> Call reception</a></p>
                  </>
                ) : (
                  <>
                    <input className="field" placeholder="Your name" value={order.name} onChange={(e) => setOrder({ ...order, name: e.target.value })} autoComplete="name" />
                    <textarea className="field" rows={2} placeholder="Delivery address" value={order.address} onChange={(e) => setOrder({ ...order, address: e.target.value })} />
                    {err && <p className="text-[14px] text-red-700" role="alert">{err}</p>}
                    <button type="button" onClick={placeOnWhatsApp} className="pill-clay w-full"><WhatsAppIcon className="w-[18px] h-[18px]" /> Send order on WhatsApp</button>
                  </>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </SiteLayout>
  );
};

export default FoodMenu;
