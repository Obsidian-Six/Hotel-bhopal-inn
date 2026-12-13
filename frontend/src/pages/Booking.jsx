import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  BadgePercent, Wallet, ShieldCheck, Zap, MessageCircle, ArrowLeft, Lock, Phone, MapPin, Star,
  Check, ChevronDown, Loader2, AlertCircle, CalendarDays, Users,
} from 'lucide-react';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import TopBar from '@/components/layout/TopBar';
import LoginModal from '@/components/layout/LoginModal';
import { useAuth } from '@/lib/AuthContext';
import StaySearchBar from '@/components/booking/StaySearchBar';
import DateStrip from '@/components/booking/DateStrip';
import RoomResultCard from '@/components/booking/RoomResultCard';
import {
  API_BASE, DIRECT_BENEFITS, HOTEL_PHONE, HOTEL_PHONE_LABEL, HOTEL_WHATSAPP, MAX_ADULTS, MAX_CHILDREN,
  todayYmd, shiftYmd, nightsOf, niceDate, inr, imageUrl, freeCancelUntil, guestsLabel,
} from '@/components/booking/bookingUtils';

const BENEFIT_ICONS = { fees: BadgePercent, payathotel: Wallet, cancel: ShieldCheck, instant: Zap, whatsapp: MessageCircle };
const isYmd = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const clampInt = (v, lo, hi, dflt) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

// Stay from the link (?checkIn=…), or from the homepage widget / room pages (router state), or today + 1 night.
const initialStay = (params, state) => {
  const today = todayYmd();
  let checkIn = params.get('checkIn') || state?.checkIn;
  let checkOut = params.get('checkOut') || state?.checkOut;
  if (!isYmd(checkIn) || checkIn < today) checkIn = today;
  if (!isYmd(checkOut) || checkOut <= checkIn || nightsOf(checkIn, checkOut) > 30) checkOut = shiftYmd(checkIn, 1);
  return { checkIn, checkOut };
};
const initialGuests = (params, state) => ({
  adults: clampInt(params.get('adults') ?? state?.adults, 1, MAX_ADULTS, 2),
  children: clampInt(params.get('children') ?? state?.children, 0, MAX_CHILDREN, 0),
  infants: clampInt(params.get('infants') ?? state?.infants, 0, 3, 0),
});

const Booking = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  const [stay, setStay] = useState(() => initialStay(params, location.state));
  const [guests, setGuests] = useState(() => initialGuests(params, location.state));
  const [searched, setSearched] = useState({ ...initialStay(params, location.state), ...initialGuests(params, location.state) });
  const wantedRoom = useRef(params.get('room') || location.state?.roomId || location.state?.roomType || null);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [days, setDays] = useState([]);
  const [daysLoading, setDaysLoading] = useState(true);

  const [selection, setSelection] = useState(null); // { room, plan }
  const [notice, setNotice] = useState('');
  const resultsRef = useRef(null);
  const stripRef = useRef(null);

  // ---- search ----
  const runSearch = useCallback(async (q) => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.get(`${API_BASE}/api/inventory/public/search`, {
        params: { checkIn: q.checkIn, checkOut: q.checkOut, adults: q.adults, children: q.children },
      });
      setResult(res.data);
    } catch (err) {
      setResult(null);
      setError(err.response?.data?.message || 'Could not load rooms. Please refresh, or call us to book.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    runSearch(searched);
    const next = new URLSearchParams();
    next.set('checkIn', searched.checkIn);
    next.set('checkOut', searched.checkOut);
    next.set('adults', searched.adults);
    if (searched.children) next.set('children', searched.children);
    if (searched.infants) next.set('infants', searched.infants);
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searched, runSearch]);

  // Date strip: a few days around the chosen check-in
  useEffect(() => {
    const from = shiftYmd(searched.checkIn, -3) < todayYmd() ? todayYmd() : shiftYmd(searched.checkIn, -3);
    setDaysLoading(true);
    axios.get(`${API_BASE}/api/inventory/public/calendar`, { params: { from, days: 21 } })
      .then((r) => setDays(r.data.days || []))
      .catch(() => setDays([]))
      .finally(() => setDaysLoading(false));
  }, [searched.checkIn]);

  // Came from a room page: jump to that room
  useEffect(() => {
    if (!result || !wantedRoom.current) return;
    const w = wantedRoom.current;
    wantedRoom.current = null;
    const room = result.rooms.find((r) => r._id === w || r.title === w || r.category === w);
    if (room) setTimeout(() => document.getElementById(`room-${room._id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }, [result]);

  const doSearch = (s = stay, g = guests) => {
    setSelection(null);
    setNotice('');
    setSearched({ ...s, ...g });
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const pickStripDay = (date) => {
    const n = Math.max(1, nightsOf(searched.checkIn, searched.checkOut));
    const s = { checkIn: date, checkOut: shiftYmd(date, n) };
    setStay(s);
    doSearch(s, guests);
  };

  const reserve = (room, plan) => {
    setSelection({ room, plan });
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const nights = result?.nights || nightsOf(searched.checkIn, searched.checkOut);
  const available = result?.rooms?.filter((r) => r.available) || [];
  const cheapest = available.length ? Math.min(...available.map((r) => r.plans[0]?.perNight || Infinity)) : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F4EF]">
      <header className="fixed top-0 z-[200] w-full">
        <TopBar />
        <Navbar light />
      </header>

      <main className="flex-grow pt-28 md:pt-32 pb-20">
        {selection ? (
          <CheckoutStep
            key={`${selection.room._id}-${selection.plan.code}`}
            selection={selection}
            stay={{ checkIn: searched.checkIn, checkOut: searched.checkOut }}
            guests={{ adults: searched.adults, children: searched.children, infants: searched.infants }}
            nights={nights}
            user={user}
            onBack={() => setSelection(null)}
            onSoldOut={(msg) => {
              setSelection(null);
              setNotice(msg);
              runSearch(searched);
            }}
            navigate={navigate}
          />
        ) : (
          <>
            {/* Search */}
            <section className="container mx-auto px-4 max-w-6xl">
              <div className="pt-4 pb-6 md:pb-8">
                <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#8B735B]">Hotel Bhopal Inn · Official website</p>
                <h1 className="text-3xl md:text-4xl font-serif font-bold text-slate-900 mt-2">Book your stay direct</h1>
                <p className="text-sm text-slate-600 mt-2 max-w-2xl">
                  Live room availability straight from our front desk. Pick your dates, choose a room, and you are booked in under a minute.
                </p>
              </div>
              <StaySearchBar
                stay={stay}
                guests={guests}
                onStayChange={(s) => { setStay(s); doSearch(s, guests); }}
                onGuestsChange={setGuests}
                onSearch={() => doSearch()}
              />
            </section>

            {/* Why book direct */}
            <section className="container mx-auto px-4 max-w-6xl mt-6">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2 md:gap-3">
                {DIRECT_BENEFITS.map((b) => {
                  const Icon = BENEFIT_ICONS[b.key] || Check;
                  return (
                    <div key={b.key} className="bg-white rounded-xl border border-[#eadfce] p-3 md:p-4 flex gap-3 items-start">
                      <span className="w-9 h-9 rounded-full bg-[#f3ebdf] text-[#8B735B] flex items-center justify-center shrink-0"><Icon size={18} /></span>
                      <div>
                        <div className="text-[13px] font-bold text-slate-900 leading-tight">{b.title}</div>
                        <div className="text-[11px] text-slate-500 leading-snug mt-0.5 hidden sm:block">{b.text}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Date strip */}
            <section ref={stripRef} className="container mx-auto px-4 max-w-6xl mt-8 scroll-mt-32">
              <div className="flex items-end justify-between mb-3">
                <h2 className="text-sm font-bold uppercase tracking-widest text-slate-700">Prices &amp; rooms by date</h2>
                <span className="text-[11px] text-slate-500">Lowest price per night · tap a date</span>
              </div>
              <DateStrip days={days} loading={daysLoading} checkIn={searched.checkIn} checkOut={searched.checkOut} onPick={pickStripDay} />
            </section>

            {/* Results */}
            <section ref={resultsRef} className="container mx-auto px-4 max-w-6xl mt-8 scroll-mt-32">
              <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-xl md:text-2xl font-serif font-bold text-slate-900">
                    {loading ? 'Checking live availability…' : `${available.length} of ${result?.rooms?.length || 0} room types available`}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    {niceDate(searched.checkIn)} → {niceDate(searched.checkOut)} · {nights} night{nights > 1 ? 's' : ''} · {guestsLabel(searched)}
                  </p>
                </div>
                {!loading && cheapest && cheapest !== Infinity && (
                  <div className="text-xs text-slate-600">From <span className="font-bold text-slate-900 text-base">{inr(cheapest)}</span> / night</div>
                )}
              </div>

              {notice && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex gap-2">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" /> {notice}
                </div>
              )}

              {error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
                  {error}{' '}
                  <a className="font-bold underline" href={`tel:${HOTEL_PHONE}`}>Call {HOTEL_PHONE_LABEL}</a>
                </div>
              ) : loading && !result ? (
                <div className="space-y-4">
                  {[0, 1, 2].map((i) => <div key={i} className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />)}
                </div>
              ) : (
                <div className={`space-y-5 transition-opacity ${loading ? 'opacity-50 pointer-events-none' : ''}`}>
                  {available.length === 0 && result?.rooms?.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
                      We are full for these dates. Try a date from the strip above, or{' '}
                      <a className="font-bold text-[#8B735B] underline" href={`https://wa.me/${HOTEL_WHATSAPP}`} target="_blank" rel="noopener noreferrer">WhatsApp us</a>{' '}
                      and we will try to help.
                    </div>
                  )}
                  {result?.rooms?.map((room) => (
                    <div id={`room-${room._id}`} key={room._id} className="scroll-mt-32">
                      <RoomResultCard
                        room={room}
                        nights={nights}
                        checkIn={searched.checkIn}
                        onReserve={reserve}
                        onOtherDates={() => stripRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      />
                    </div>
                  ))}
                </div>
              )}

              <HotelFacts />
            </section>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
};

const HotelFacts = () => (
  <div className="mt-10 grid md:grid-cols-3 gap-3 text-sm">
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <div className="font-bold text-slate-900">Check-in 12 PM · Check-out 11 AM</div>
      <div className="text-xs text-slate-500 mt-1">Early check-in / late check-out on request, subject to availability.</div>
    </div>
    <a href="https://maps.google.com/?q=2/213,+Danish+Nagar,+Bagmugaliya,+Bhopal,+Madhya+Pradesh+462026" target="_blank" rel="noopener noreferrer" className="bg-white rounded-xl border border-slate-200 p-4 hover:border-[#8B735B]">
      <div className="font-bold text-slate-900 flex items-center gap-1.5"><MapPin size={15} /> 2/213, Danish Nagar, Bhopal</div>
      <div className="text-xs text-slate-500 mt-1">Open in Google Maps</div>
    </a>
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <div className="font-bold text-slate-900">Questions before you book?</div>
      <div className="text-xs mt-1 flex flex-wrap gap-3">
        <a className="text-[#8B735B] font-semibold flex items-center gap-1" href={`tel:${HOTEL_PHONE}`}><Phone size={13} /> {HOTEL_PHONE_LABEL}</a>
        <a className="text-emerald-700 font-semibold flex items-center gap-1" href={`https://wa.me/${HOTEL_WHATSAPP}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} /> WhatsApp</a>
      </div>
    </div>
  </div>
);

// ---------------- Step 2: guest details + payment ----------------
const CheckoutStep = ({ selection, stay, guests, nights, user, onBack, onSoldOut, navigate }) => {
  const { room, plan } = selection;
  const [loginOpen, setLoginOpen] = useState(false);
  const [showPolicies, setShowPolicies] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone || '',
    email: user?.email || '',
    specialRequests: '',
    paymentMethod: 'Pay at Hotel',
  });

  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      firstName: f.firstName || user.firstName || '',
      lastName: f.lastName || user.lastName || '',
      phone: f.phone || user.phone || '',
      email: f.email || user.email || '',
    }));
  }, [user]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const cancelUntil = freeCancelUntil(stay.checkIn);
  const payNow = form.paymentMethod === 'PhonePe';
  const phoneDigits = form.phone.replace(/\D/g, '');
  const phoneOk = phoneDigits.length >= 10 && phoneDigits.length <= 13;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.firstName.trim()) return setError('Please enter your name.');
    if (!phoneOk) return setError('Please enter a valid 10-digit mobile number.');
    setBusy(true);
    try {
      const res = await axios.post(`${API_BASE}/api/bookings`, {
        guestDetails: {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          specialRequests: form.specialRequests.trim(),
          occupancy: { adults: guests.adults, children: guests.children, infants: guests.infants },
        },
        plan: plan.code,
        roomCategory: room._id,
        checkInDate: stay.checkIn,
        checkOutDate: stay.checkOut,
        paymentMethod: form.paymentMethod,
      });
      const b = res.data;
      const confirmUrl = `/booking/confirmed?id=${b._id}&t=${b.publicToken}`;
      try { localStorage.setItem('lastWebsiteBooking', JSON.stringify({ id: b._id, t: b.publicToken })); } catch { /* ignore */ }

      if (payNow) {
        try {
          const pay = await axios.post(`${API_BASE}/api/bookings/phonepe-pay`, { bookingId: b._id });
          if (pay.data?.redirectUrl) {
            window.location.href = pay.data.redirectUrl;
            return;
          }
          navigate(`${confirmUrl}&paymentStatus=unavailable`);
        } catch {
          navigate(`${confirmUrl}&paymentStatus=unavailable`);
        }
        return;
      }

      try { await axios.post(`${API_BASE}/api/bookings/${b._id}/notify`); } catch { /* email alert is best effort */ }
      navigate(confirmUrl);
    } catch (err) {
      if (err.response?.status === 409) return onSoldOut(err.response.data?.message || 'That room just sold out. Please pick another.');
      setError(err.response?.data?.message || 'Could not complete the booking. Please try again, or call us.');
      setBusy(false);
    }
  };

  const input = 'w-full border border-slate-300 rounded-lg px-3 py-3 text-sm focus:outline-none focus:border-black focus:ring-1 focus:ring-black bg-white';

  return (
    <div className="container mx-auto px-4 max-w-6xl">
      <button type="button" onClick={onBack} className="mt-2 mb-4 text-sm font-semibold text-slate-700 flex items-center gap-1.5 hover:text-black">
        <ArrowLeft size={16} /> Back to all rooms
      </button>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6 items-start">
        <form onSubmit={submit} className="space-y-5 order-2 lg:order-1">
          {/* Guest */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-bold text-slate-900">Who is staying?</h2>
              {user ? (
                <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1"><Lock size={12} /> Signed in as {user.firstName}</span>
              ) : (
                <button type="button" onClick={() => setLoginOpen(true)} className="text-xs font-semibold text-[#8B735B] underline">
                  Sign in to fill this faster (optional)
                </button>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">First name *</span>
                <input className={`${input} mt-1`} value={form.firstName} onChange={set('firstName')} autoComplete="given-name" required />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Last name</span>
                <input className={`${input} mt-1`} value={form.lastName} onChange={set('lastName')} autoComplete="family-name" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Mobile number *</span>
                <div className="flex mt-1">
                  <span className="border border-r-0 border-slate-300 rounded-l-lg px-3 flex items-center text-sm bg-slate-50 text-slate-600">+91</span>
                  <input className={`${input} rounded-l-none`} type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="10-digit mobile" required />
                </div>
                <span className="text-[11px] text-slate-500">The front desk will contact you on this number if needed.</span>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Email (optional)</span>
                <input className={`${input} mt-1`} type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="For your booking voucher" />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Special requests (optional)</span>
                <textarea className={`${input} mt-1`} rows={2} value={form.specialRequests} onChange={set('specialRequests')} placeholder="Early check-in, extra bed, arrival time…" />
              </label>
            </div>
          </div>

          {/* Payment */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 md:p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">How would you like to pay?</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {[
                { v: 'Pay at Hotel', title: 'Pay at hotel', text: 'Nothing to pay now. Pay by cash, UPI or card when you arrive.', tag: 'Most popular' },
                { v: 'PhonePe', title: `Pay now ${inr(plan.total)}`, text: 'UPI, cards or net banking via PhonePe. Secure checkout.', tag: 'Fastest check-in' },
              ].map((o) => (
                <label key={o.v} className={`relative cursor-pointer rounded-xl border-2 p-4 transition-colors ${form.paymentMethod === o.v ? 'border-black bg-[#fdfaf5]' : 'border-slate-200 hover:border-slate-400'}`}>
                  <input type="radio" name="paymentMethod" value={o.v} checked={form.paymentMethod === o.v} onChange={set('paymentMethod')} className="sr-only" />
                  <span className="absolute top-3 right-3 text-[10px] font-bold uppercase tracking-wider text-[#8B735B]">{o.tag}</span>
                  <div className="flex items-center gap-2">
                    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${form.paymentMethod === o.v ? 'border-black' : 'border-slate-300'}`}>
                      {form.paymentMethod === o.v && <span className="w-2 h-2 rounded-full bg-black" />}
                    </span>
                    <span className="font-bold text-sm text-slate-900">{o.title}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 pl-6">{o.text}</p>
                </label>
              ))}
            </div>

            <div className="mt-5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <button type="button" onClick={() => setShowPolicies((s) => !s)} className="w-full flex items-center justify-between p-3 font-semibold text-slate-800">
                Hotel policies <ChevronDown size={16} className={`transition-transform ${showPolicies ? 'rotate-180' : ''}`} />
              </button>
              {showPolicies && (
                <ul className="px-4 pb-4 space-y-1.5 list-disc list-inside">
                  <li>Full refund if cancelled 4 or more days before check-in. No refund within 0–3 days of check-in, or for a no-show.</li>
                  <li>Refunds are processed within 7 working days.</li>
                  <li>Valid photo ID needed for every adult at check-in.</li>
                  <li>Early check-in and late check-out depend on availability and may cost extra.</li>
                  <li>Peak season and group bookings may have their own terms; we will tell you before you arrive.</li>
                </ul>
              )}
            </div>

            {error && (
              <div className="mt-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm p-3 flex gap-2"><AlertCircle size={16} className="shrink-0 mt-0.5" /> {error}</div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-5 w-full bg-black text-white font-bold uppercase tracking-widest text-sm py-4 rounded-xl hover:bg-[#8B735B] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {busy ? <><Loader2 size={18} className="animate-spin" /> {payNow ? 'Opening PhonePe…' : 'Booking…'}</> : payNow ? `Pay ${inr(plan.total)} & confirm` : 'Confirm booking · pay at hotel'}
            </button>
            <p className="text-[11px] text-slate-500 text-center mt-3">
              By booking you agree to our <a href="/terms" target="_blank" className="underline">terms</a>, <a href="/refund-policy" target="_blank" className="underline">refund</a> and <a href="/privacy-policy" target="_blank" className="underline">privacy</a> policies.
            </p>
          </div>
        </form>

        {/* Summary */}
        <aside className="order-1 lg:order-2 lg:sticky lg:top-32 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="flex gap-3 p-4 border-b border-slate-100">
            <img src={imageUrl(room.images[0])} alt={room.title} className="w-24 h-20 object-cover rounded-lg" />
            <div className="min-w-0">
              <div className="flex text-amber-400"><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /><Star size={12} fill="currentColor" /></div>
              <div className="font-bold text-slate-900 leading-tight">{room.title}</div>
              <div className="text-xs text-slate-500">Hotel Bhopal Inn · {plan.label}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-100 border-b border-slate-100 text-sm">
            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1"><CalendarDays size={11} /> Check-in</div>
              <div className="font-semibold">{niceDate(stay.checkIn)}</div>
              <div className="text-[11px] text-slate-500">from 12 PM</div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Check-out</div>
              <div className="font-semibold">{niceDate(stay.checkOut)}</div>
              <div className="text-[11px] text-slate-500">by 11 AM</div>
            </div>
          </div>
          <div className="p-4 border-b border-slate-100 text-xs text-slate-600 flex items-center gap-1.5">
            <Users size={13} /> {guestsLabel(guests)} · 1 room · {nights} night{nights > 1 ? 's' : ''}
          </div>
          <div className="p-4 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-slate-600">Room ({nights} night{nights > 1 ? 's' : ''})</span><span>{inr(plan.roomRate)}</span></div>
            {plan.mealPlan > 0 && <div className="flex justify-between"><span className="text-slate-600">Meals ({plan.short})</span><span>{inr(plan.mealPlan)}</span></div>}
            {plan.extraAdult > 0 && <div className="flex justify-between"><span className="text-slate-600">Extra adult</span><span>{inr(plan.extraAdult)}</span></div>}
            {plan.child > 0 && <div className="flex justify-between"><span className="text-slate-600">Child charges</span><span>{inr(plan.child)}</span></div>}
            <div className="flex justify-between pt-3 border-t border-slate-200 text-base font-bold">
              <span>Total</span><span>{inr(plan.total)}</span>
            </div>
            <div className="text-[11px] text-slate-500 text-right -mt-1">Taxes included · no booking fee</div>
          </div>
          <div className="px-4 pb-4 space-y-1.5 text-xs">
            {cancelUntil && <div className="text-emerald-700 flex items-center gap-1.5"><Check size={13} /> Free cancellation till {niceDate(cancelUntil, 'd MMM')}</div>}
            <div className="text-emerald-700 flex items-center gap-1.5"><Check size={13} /> Room held for you right away</div>
            {room.roomsLeft <= 3 && <div className="text-red-600 font-semibold flex items-center gap-1.5"><AlertCircle size={13} /> Only {room.roomsLeft} left for these dates</div>}
          </div>
        </aside>
      </div>

      <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
};

export default Booking;
