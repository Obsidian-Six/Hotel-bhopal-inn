import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  ArrowLeft, Lock, Star, Check, Loader2, AlertCircle, CalendarDays, Users, Coffee, UtensilsCrossed, BedDouble,
  BadgePercent, Wallet, Clock3, CalendarX2, AirVent, Wifi, ShowerHead, ConciergeBell, Car, Tv, HeartHandshake,
} from 'lucide-react';
import SiteLayout from '@/site/SiteLayout';
import useSeo from '@/site/useSeo';
import { seoFor } from '@/site/seoPages';
import LoginModal from '@/components/layout/LoginModal';
import { useAuth } from '@/lib/AuthContext';
import { countEvent } from '@/lib/visitCount';
import StaySearchBar from '@/components/booking/StaySearchBar';
import DateStrip from '@/components/booking/DateStrip';
import RoomResultCard from '@/components/booking/RoomResultCard';
import {
  API_BASE, DIRECT_BENEFITS, HOTEL_AMENITIES, HOTEL_PHONE, HOTEL_PHONE_LABEL, HOTEL_WHATSAPP, MAX_ADULTS, MAX_CHILDREN,
  todayYmd, shiftYmd, nightsOf, niceDate, inr, imageUrl, freeCancelUntil, guestsLabel,
} from '@/components/booking/bookingUtils';

const PLAN_ICONS = { EP: BedDouble, CP: Coffee, MAP: UtensilsCrossed };
const PERK_ICONS = { breakfast: Coffee, discount: BadgePercent, payathotel: Wallet, flexible: Clock3, cancel: CalendarX2 };
const AMENITY_ICONS = { ac: AirVent, wifi: Wifi, water: ShowerHead, desk: ConciergeBell, breakfast: Coffee, food: UtensilsCrossed, parking: Car, tv: Tv, couple: HeartHandshake };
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
  useSeo(seoFor('/booking'));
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

  const reserve = (room) => {
    setSelection({ room });
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const nights = result?.nights || nightsOf(searched.checkIn, searched.checkOut);
  const available = result?.rooms?.filter((r) => r.available) || [];
  const cheapest = available.length ? Math.min(...available.map((r) => r.plans[0]?.perNight || Infinity)) : null;

  return (
    <SiteLayout className="pb-24 bg-ivory">
      <div className="pt-5 md:pt-12">
        {selection ? (
          <CheckoutStep
            key={selection.room._id}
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
              <div className="pb-5 md:pt-4 md:pb-8">
                <p className="eyebrow mb-3 hidden md:block">Official website</p>
                <h1 className="display-lg">Book your stay</h1>
                <p className="hidden md:block text-[16px] text-ink-soft mt-3">Live availability · our lowest price · no booking fees</p>
                <p className="mt-3 md:mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-[14px] sm:text-[15px] font-semibold text-emerald-800">
                  <Coffee size={16} aria-hidden="true" /> Free breakfast with every room booked here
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

            {/* Date strip */}
            <section ref={stripRef} className="container mx-auto px-4 max-w-6xl mt-6 md:mt-8 scroll-mt-32">
              <div className="text-[13px] text-ink-soft mb-3">Lowest price per night · tap a date to change</div>
              <DateStrip days={days} loading={daysLoading} checkIn={searched.checkIn} checkOut={searched.checkOut} onPick={pickStripDay} />
            </section>

            {/* Results */}
            <section ref={resultsRef} className="container mx-auto px-4 max-w-6xl mt-6 md:mt-8 scroll-mt-32">
              <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
                <div>
                  <h2 className="display-sm">
                    {loading ? 'Checking live availability…' : `${available.length} of ${result?.rooms?.length || 0} room types available`}
                  </h2>
                  <p className="text-[14px] text-ink-soft mt-1">
                    {niceDate(searched.checkIn)} → {niceDate(searched.checkOut)} · {nights} night{nights > 1 ? 's' : ''} · {guestsLabel(searched)}
                  </p>
                </div>
                {!loading && cheapest && cheapest !== Infinity && (
                  <div className="text-[14px] text-ink-soft">From <span className="font-display text-[22px] text-ink">{inr(cheapest)}</span> / night</div>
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
                  {[0, 1, 2].map((i) => <div key={i} className="h-64 rounded-2xl bg-white border border-line animate-pulse" />)}
                </div>
              ) : (
                <div className={`space-y-5 transition-opacity ${loading ? 'opacity-50 pointer-events-none' : ''}`}>
                  {available.length === 0 && result?.rooms?.length > 0 && (
                    <div className="rounded-2xl border border-line bg-white p-5 text-sm text-ink/80">
                      We are full for these dates. Try a date from the strip above, or{' '}
                      <a className="font-bold text-clay underline" href={`https://wa.me/${HOTEL_WHATSAPP}`} target="_blank" rel="noopener noreferrer">WhatsApp us</a>{' '}
                      and we will try to help.
                    </div>
                  )}
                  {result?.rooms?.map((room) => (
                    <div id={`room-${room._id}`} key={room._id} className="scroll-mt-32">
                      <RoomResultCard
                        room={room}
                        nights={nights}
                        onSelect={reserve}
                        onOtherDates={() => stripRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Why book direct: below the rooms, so prices come first on a phone */}
              <section className="mt-10" aria-label="Why book on our website">
                <ul className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                  {DIRECT_BENEFITS.map((b, i) => {
                    const Icon = PERK_ICONS[b.key] || Check;
                    return (
                      <li key={b.key} className={`rounded-2xl border p-4 sm:p-5 ${i === 0 ? 'col-span-2 lg:col-span-1 border-emerald-200 bg-emerald-50' : 'border-line bg-white'}`}>
                        <Icon size={22} strokeWidth={1.5} className={i === 0 ? 'text-emerald-700' : 'text-clay'} aria-hidden="true" />
                        <p className="mt-3 font-medium text-[15px] sm:text-[16px] leading-snug">{b.title}</p>
                        <p className="mt-1 text-[13px] sm:text-[14px] leading-relaxed text-ink-soft">{b.text}</p>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <StayIncludes />
              <HotelFacts />
            </section>
          </>
        )}
      </div>
    </SiteLayout>
  );
};

const StayIncludes = () => (
  <div className="mt-12 rounded-[28px] bg-sand px-5 py-8 sm:px-10 sm:py-10">
    <h2 className="display-sm text-center">Every stay includes</h2>
    <ul className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-6">
      {HOTEL_AMENITIES.map((a) => {
        const Icon = AMENITY_ICONS[a.key] || Check;
        return (
          <li key={a.key} className="flex flex-col items-center text-center gap-2.5">
            <Icon size={28} strokeWidth={1.25} aria-hidden="true" />
            <span className="text-[14px] leading-snug">{a.title}</span>
          </li>
        );
      })}
    </ul>
  </div>
);

const HotelFacts = () => (
  <p className="mt-10 text-[14px] text-ink-soft text-center leading-relaxed">
    Check-in 12 PM · Check-out 11 AM · 2/213, Danish Nagar, Bhopal · Questions?{' '}
    <a className="text-clay underline underline-offset-4" href={`tel:${HOTEL_PHONE}`}>{HOTEL_PHONE_LABEL}</a> or{' '}
    <a className="font-semibold text-emerald-700" href={`https://wa.me/${HOTEL_WHATSAPP}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
  </p>
);

// ---------------- Step 2: guest details + payment ----------------
const CheckoutStep = ({ selection, stay, guests, nights, user, onBack, onSoldOut, navigate }) => {
  const { room } = selection;
  const canPayAtHotel = !!room.payAtHotel;
  const [planCode, setPlanCode] = useState(() => room.plans[0]?.code);
  const plan = room.plans.find((p) => p.code === planCode) || room.plans[0];
  const [loginOpen, setLoginOpen] = useState(false);
  const [showRequests, setShowRequests] = useState(false);
  const [showPolicies, setShowPolicies] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone || '',
    email: user?.email || '',
    specialRequests: '',
    paymentMethod: canPayAtHotel ? 'Pay at Hotel' : 'PhonePe',
  });

  useEffect(() => { countEvent('checkout'); }, []);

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
  const base = room.plans[0];
  const freeBreakfast = room.plans.some((p) => p.code === 'CP' && p.mealPlan === 0);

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
      countEvent('booked');
      const confirmUrl = `/booking/confirmed?id=${b._id}&t=${b.publicToken}`;
      try { localStorage.setItem('lastWebsiteBooking', JSON.stringify({ id: b._id, t: b.publicToken })); } catch { /* ignore */ }

      if (payNow) {
        try {
          const pay = await axios.post(`${API_BASE}/api/bookings/phonepe-pay`, { bookingId: b._id });
          if (pay.data?.redirectUrl) {
            window.location.href = pay.data.redirectUrl;
            return;
          }
        } catch { /* falls through to the confirmation page, which offers to pay again */ }
        navigate(`${confirmUrl}&paymentStatus=unavailable`);
        return;
      }

      try { await axios.post(`${API_BASE}/api/bookings/${b._id}/notify`); } catch { /* email alert is best effort */ }
      navigate(confirmUrl);
    } catch (err) {
      const d = err.response?.data;
      if (err.response?.status === 409 && d?.payAtHotelClosed) {
        // Got busy while the guest was filling the form: switch to online payment.
        setForm((f) => ({ ...f, paymentMethod: 'PhonePe' }));
        setError(d.message);
        setBusy(false);
        return;
      }
      if (err.response?.status === 409) return onSoldOut(d?.message || 'That room just sold out. Please pick another.');
      setError(d?.message || 'Could not complete the booking. Please try again, or call us.');
      setBusy(false);
    }
  };

  const input = 'field';
  const step = 'font-display text-[22px] text-ink mb-4';

  return (
    <div className="container mx-auto px-4 max-w-5xl">
      <button type="button" onClick={onBack} className="mb-6 text-[15px] text-ink/80 flex items-center gap-1.5 hover:text-ink">
        <ArrowLeft size={16} /> All rooms
      </button>

      <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        <form onSubmit={submit} className="bg-white rounded-[24px] border border-line p-5 md:p-6 space-y-7 order-2 lg:order-1">
          {/* 1. Meals */}
          <div>
            <h2 className={step}>1. Meals</h2>
            {freeBreakfast && (
              <p className="-mt-2 mb-3 flex items-center gap-2 text-[14px] font-semibold text-emerald-700">
                <Coffee size={15} aria-hidden="true" /> Breakfast is free because you are booking direct.
              </p>
            )}
            <div className={`grid gap-2 ${room.plans.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {room.plans.map((p) => {
                const Icon = PLAN_ICONS[p.code] || BedDouble;
                const on = p.code === planCode;
                const extra = Math.round((p.total - base.total) / Math.max(1, nights));
                return (
                  <button
                    type="button"
                    key={p.code}
                    onClick={() => setPlanCode(p.code)}
                    className={`rounded-2xl border-2 p-3.5 text-left transition-colors ${on ? 'border-ink bg-sand' : 'border-line hover:border-ink/50'}`}
                  >
                    <Icon size={16} className="text-clay" />
                    <div className="text-xs sm:text-sm font-semibold text-ink mt-1 leading-tight">{p.label}</div>
                    <div className={`text-[11px] mt-0.5 ${extra > 0 ? 'text-ink-soft' : 'font-semibold text-emerald-700'}`}>{extra > 0 ? `+${inr(extra)}/night` : (p.code === 'CP' ? 'Free' : 'Included')}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Guest */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-display text-[22px] text-ink">2. Your details</h2>
              {user ? (
                <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1"><Lock size={12} /> Signed in as {user.firstName}</span>
              ) : (
                <button type="button" onClick={() => setLoginOpen(true)} className="text-xs font-semibold text-clay underline">
                  Sign in (optional)
                </button>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input aria-label="First name" placeholder="First name *" className={input} value={form.firstName} onChange={set('firstName')} autoComplete="given-name" required />
              <input aria-label="Last name" placeholder="Last name" className={input} value={form.lastName} onChange={set('lastName')} autoComplete="family-name" />
              <div className="flex">
                <span className="border border-r-0 border-line rounded-l-xl px-3 flex items-center text-[15px] bg-sand text-ink-soft">+91</span>
                <input aria-label="Mobile number" placeholder="Mobile number *" className={`${input} !rounded-l-none`} type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" required />
              </div>
              <input aria-label="Email" placeholder="Email (optional)" className={input} type="email" value={form.email} onChange={set('email')} autoComplete="email" />
            </div>
            {showRequests ? (
              <textarea className={`${input} mt-3`} rows={2} value={form.specialRequests} onChange={set('specialRequests')} placeholder="Early check-in, extra bed, arrival time…" autoFocus />
            ) : (
              <button type="button" onClick={() => setShowRequests(true)} className="mt-2 text-xs font-semibold text-clay">+ Add a special request</button>
            )}
          </div>

          {/* 3. Payment */}
          <div>
            <h2 className={step}>3. Payment</h2>
            {canPayAtHotel ? (
              <div className="grid sm:grid-cols-2 gap-2">
                {[
                  { v: 'Pay at Hotel', title: 'Pay at hotel', text: 'Nothing to pay now' },
                  { v: 'PhonePe', title: 'Pay now online', text: 'UPI, card or net banking' },
                ].map((o) => {
                  const on = form.paymentMethod === o.v;
                  return (
                    <label key={o.v} className={`cursor-pointer rounded-2xl border-2 p-4 flex items-start gap-2.5 transition-colors ${on ? 'border-ink bg-sand' : 'border-line hover:border-ink/50'}`}>
                      <input type="radio" name="paymentMethod" value={o.v} checked={on} onChange={set('paymentMethod')} className="sr-only" />
                      <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${on ? 'border-ink' : 'border-line'}`}>
                        {on && <span className="w-2 h-2 rounded-full bg-ink" />}
                      </span>
                      <span>
                        <span className="block font-bold text-sm text-ink">{o.title}</span>
                        <span className="block text-xs text-ink-soft">{o.text}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <span className="font-bold">These dates are in high demand.</span> Pay online now (UPI, card or net banking) to confirm your room. Pay at hotel is open on quieter dates.
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm p-3 flex gap-2"><AlertCircle size={16} className="shrink-0 mt-0.5" /> {error}</div>
          )}

          <div>
            <button
              type="submit"
              disabled={busy}
              className="pill-clay w-full !py-4 text-[16px]"
            >
              {busy ? <><Loader2 size={18} className="animate-spin" /> {payNow ? 'Opening PhonePe…' : 'Booking…'}</> : payNow ? `Pay ${inr(plan.total)} & book` : `Book now · pay ${inr(plan.total)} at hotel`}
            </button>
            <p className="text-[11px] text-ink-soft text-center mt-3">
              By booking you agree to our <a href="/terms" target="_blank" className="underline">terms</a> and{' '}
              <button type="button" onClick={() => setShowPolicies((v) => !v)} className="underline">hotel policies</button>.
            </p>
            {showPolicies && (
              <ul className="mt-3 text-[11px] text-ink-soft space-y-1 list-disc list-inside bg-sand rounded-lg p-3">
                <li>Free cancellation with a full refund up to 6 days before check-in. Within 6 days of check-in the booking cannot be cancelled or refunded, and no-shows are not refunded.</li>
                <li>Refunds are processed within 7 working days.</li>
                <li>Valid photo ID needed for every adult at check-in.</li>
                <li>Early check-in and late check-out depend on availability and may cost extra.</li>
              </ul>
            )}
          </div>
        </form>

        {/* Summary */}
        <aside className="order-1 lg:order-2 lg:sticky lg:top-32 bg-white rounded-[24px] border border-line overflow-hidden">
          <div className="flex gap-3 p-4 border-b border-line">
            <img src={imageUrl(room.images[0])} alt={room.title} className="w-20 h-16 object-cover rounded-lg" />
            <div className="min-w-0">
              <div className="flex text-clay"><Star size={11} fill="currentColor" strokeWidth={0} /><Star size={11} fill="currentColor" strokeWidth={0} /><Star size={11} fill="currentColor" strokeWidth={0} /></div>
              <div className="font-display text-[20px] text-ink leading-tight">{room.title}</div>
              <div className="text-xs text-ink-soft">{plan.label}</div>
            </div>
          </div>
          <div className="p-4 border-b border-line text-sm space-y-1">
            <div className="flex items-center gap-1.5 font-semibold"><CalendarDays size={14} className="text-ink-soft" /> {niceDate(stay.checkIn, 'd MMM')} → {niceDate(stay.checkOut, 'd MMM')} · {nights} night{nights > 1 ? 's' : ''}</div>
            <div className="flex items-center gap-1.5 text-xs text-ink-soft"><Users size={13} /> {guestsLabel(guests)}</div>
          </div>
          <div className="p-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-ink-soft"><span>Room</span><span>{inr(plan.roomRate)}</span></div>
            {freeBreakfast && <div className="flex justify-between font-semibold text-emerald-700"><span>Breakfast</span><span>Free</span></div>}
            {plan.mealPlan > 0 && <div className="flex justify-between text-ink-soft"><span>{freeBreakfast ? 'Dinner' : 'Meals'}</span><span>{inr(plan.mealPlan)}</span></div>}
            {plan.extraPersons > 0 && <div className="flex justify-between text-ink-soft"><span>Extra guests</span><span>{inr(plan.extraPersons)}</span></div>}
            <div className="flex justify-between pt-3 border-t border-line text-[18px] font-medium items-baseline">
              <span>Total</span>
              <span className="text-right">
                {plan.mrp > plan.total && <span className="block text-[13px] text-ink-soft/70 line-through">{inr(plan.mrp)}</span>}
                <span className="font-display text-[26px] font-normal">{inr(plan.total)}</span>
              </span>
            </div>
            {plan.saving > 0 && <div className="text-[13px] font-semibold text-emerald-700">You save {inr(plan.saving)} by booking direct</div>}
            <div className="text-[11px] text-ink-soft">Taxes included · no booking fee</div>
            {cancelUntil && <div className="text-xs text-emerald-700 flex items-center gap-1.5 pt-1"><Check size={13} /> Free cancellation till {niceDate(cancelUntil, 'd MMM')}</div>}
          </div>
        </aside>
      </div>

      <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
};

export default Booking;
