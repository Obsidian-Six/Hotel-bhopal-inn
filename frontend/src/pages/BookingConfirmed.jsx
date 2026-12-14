import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { CheckCircle2, Clock, AlertCircle, MessageCircle, Phone, MapPin, Loader2, CalendarDays, Users } from 'lucide-react';
import SiteLayout from '@/site/SiteLayout';
import { useAuth } from '@/lib/AuthContext';
import { API_BASE, HOTEL_PHONE, HOTEL_PHONE_LABEL, HOTEL_WHATSAPP, inr, niceDate, imageUrl, nightsOf, freeCancelUntil } from '@/components/booking/bookingUtils';

const PLAN_LABEL = { EP: 'Room only', CP: 'Room with breakfast', MAP: 'Breakfast + dinner', AP: 'All meals' };

// Shown after a website booking, and where PhonePe sends the guest back. Works without signing in.
const BookingConfirmed = () => {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const id = params.get('id');
  const t = params.get('t');
  const paymentStatus = params.get('paymentStatus');
  const [b, setB] = useState(null);
  const [err, setErr] = useState('');
  const [paying, setPaying] = useState(false);
  const [payErr, setPayErr] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!id || !t) { setErr('missing'); return; }
    axios.get(`${API_BASE}/api/bookings/public/${id}`, { params: { t } })
      .then((r) => setB(r.data))
      .catch(() => setErr('notfound'));
  }, [id, t]);

  const payNow = async () => {
    setPaying(true);
    setPayErr('');
    try {
      const r = await axios.post(`${API_BASE}/api/bookings/phonepe-pay`, { bookingId: id });
      if (r.data?.redirectUrl) { window.location.href = r.data.redirectUrl; return; }
      setPayErr('Online payment is not available right now. You can pay at the hotel.');
    } catch (e) {
      setPayErr(e.response?.data?.message || 'Online payment is not available right now. You can pay at the hotel.');
    }
    setPaying(false);
  };

  const paid = b && b.paid > 0 && b.balance <= 0;
  const partPaid = b && b.paid > 0 && b.balance > 0;
  const payFailed = !!b && !paid && (['failed', 'error', 'unavailable'].includes(paymentStatus || '') || b.onlineState === 'FAILED');
  const payPending = !!b && !paid && !payFailed && (paymentStatus === 'pending' || b.onlineState === 'PENDING');
  const cancelled = b?.status === 'Cancelled';
  const nights = b ? nightsOf(b.checkIn, b.checkOut) : 0;
  const cancelUntil = b ? freeCancelUntil(b.checkIn) : null;
  const waText = b ? encodeURIComponent(`Hi, my booking ref is ${b.ref} (${b.room}, ${niceDate(b.checkIn, 'd MMM')} to ${niceDate(b.checkOut, 'd MMM')}).`) : '';

  let head;
  if (cancelled) head = { Icon: AlertCircle, tone: 'text-ink-soft bg-sand', title: 'This booking is cancelled', text: 'Contact us if you think this is a mistake.' };
  else if (paid) head = { Icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50', title: 'Booking confirmed and paid', text: `Thank you ${b.guest.split(' ')[0]}! Your room is ready for you.` };
  else if (payPending) head = { Icon: Clock, tone: 'text-amber-700 bg-amber-50', title: 'Booking confirmed · payment processing', text: 'PhonePe has not confirmed your payment yet. Your room is held. If money was taken, our team will match it with PhonePe; you will not pay twice.' };
  else if (payFailed) head = { Icon: AlertCircle, tone: 'text-amber-700 bg-amber-50', title: 'Room held · payment not completed', text: 'Your room is reserved. Try paying again below, or simply pay at the hotel.' };
  else if (b) head = { Icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50', title: 'Booking confirmed', text: `Thank you ${b.guest.split(' ')[0]}! Pay at the hotel when you arrive.` };

  return (
    <SiteLayout className="pb-24">
      <div className="pt-10 md:pt-14">
        <div className="wrap max-w-3xl">
          {err ? (
            <div className="bg-white rounded-[24px] border border-line p-8 text-center">
              <AlertCircle className="mx-auto text-ink-soft/70" size={36} />
              <h1 className="text-xl font-bold mt-3">We could not open this booking</h1>
              <p className="text-sm text-ink-soft mt-2">Your booking is still saved with us. Call or WhatsApp the front desk and we will confirm it for you.</p>
              <div className="flex justify-center gap-3 mt-5">
                <a href={`tel:${HOTEL_PHONE}`} className="pill-line">Call {HOTEL_PHONE_LABEL}</a>
                {user && <Link to="/my-bookings" className="pill-ink">My bookings</Link>}
              </div>
            </div>
          ) : !b ? (
            <div className="flex justify-center py-24"><Loader2 className="animate-spin text-clay" size={32} /></div>
          ) : (
            <>
              <div className={`rounded-2xl p-6 flex gap-4 items-start ${head.tone}`}>
                <head.Icon size={32} className="shrink-0" />
                <div>
                  <h1 className="font-display text-[28px] md:text-[34px] leading-tight text-ink">{head.title}</h1>
                  <p className="text-sm mt-1 text-ink/80">{head.text}</p>
                  <p className="text-sm mt-3">Booking ref: <span className="font-mono font-bold text-ink tracking-wider">{b.ref}</span></p>
                </div>
              </div>

              <div className="bg-white rounded-[24px] border border-line mt-5 overflow-hidden">
                <div className="flex gap-4 p-5 border-b border-line">
                  <img src={imageUrl(b.image)} alt={b.room} className="w-28 h-24 object-cover rounded-lg" />
                  <div>
                    <div className="text-xs text-ink-soft">Hotel Bhopal Inn</div>
                    <div className="font-display text-[22px]">{b.room}</div>
                    <div className="text-xs text-ink-soft">{PLAN_LABEL[b.plan] || 'Room only'}</div>
                    <div className="text-xs text-ink-soft mt-1 flex items-center gap-1"><Users size={12} /> {b.adults} adult{b.adults > 1 ? 's' : ''}{b.children ? `, ${b.children} child` : ''} · {b.guest}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-line border-b border-line">
                  <div className="p-5">
                    <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-soft flex items-center gap-1"><CalendarDays size={11} /> Check-in</div>
                    <div className="font-semibold">{niceDate(b.checkIn, 'EEE, d MMM yyyy')}</div>
                    <div className="text-xs text-ink-soft">from 12 PM</div>
                  </div>
                  <div className="p-5">
                    <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-soft">Check-out · {nights} night{nights > 1 ? 's' : ''}</div>
                    <div className="font-semibold">{niceDate(b.checkOut, 'EEE, d MMM yyyy')}</div>
                    <div className="text-xs text-ink-soft">by 11 AM</div>
                  </div>
                </div>
                <div className="p-5 space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-ink-soft">Total (taxes incl.)</span><span className="font-bold">{inr(b.total)}</span></div>
                  {b.paid > 0 && <div className="flex justify-between text-emerald-700"><span>Paid online</span><span>{inr(b.paid)}</span></div>}
                  {b.balance > 0 && <div className="flex justify-between"><span className="text-ink-soft">{partPaid ? 'Balance at hotel' : 'To pay at hotel'}</span><span className="font-bold">{inr(b.balance)}</span></div>}
                  {cancelUntil && !cancelled && <div className="text-xs text-emerald-700 pt-1">Free cancellation till {niceDate(cancelUntil, 'd MMM')}. To cancel, WhatsApp us your booking ref.</div>}
                </div>
                {!cancelled && b.balance > 0 && (payFailed || payPending || b.paymentMode !== 'Pay at Hotel') && (
                  <div className="px-5 pb-5">
                    <button type="button" onClick={payNow} disabled={paying} className="pill-clay w-full">
                      {paying ? 'Opening PhonePe…' : `Pay ${inr(b.balance)} online now`}
                    </button>
                    {payErr && <p className="text-xs text-red-600 mt-2">{payErr}</p>}
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-3 gap-3 mt-5 text-sm">
                <a href={`https://wa.me/${HOTEL_WHATSAPP}?text=${waText}`} target="_blank" rel="noopener noreferrer" className="bg-white rounded-2xl border border-line p-4 hover:border-emerald-500">
                  <div className="font-semibold flex items-center gap-1.5 text-emerald-700"><MessageCircle size={15} /> WhatsApp the hotel</div>
                  <div className="text-xs text-ink-soft mt-1">Arrival time, requests, changes</div>
                </a>
                <a href={`tel:${HOTEL_PHONE}`} className="bg-white rounded-2xl border border-line p-4 hover:border-ink">
                  <div className="font-semibold flex items-center gap-1.5"><Phone size={15} /> {HOTEL_PHONE_LABEL}</div>
                  <div className="text-xs text-ink-soft mt-1">Call the front desk</div>
                </a>
                <a href="https://maps.google.com/?q=2/213,+Danish+Nagar,+Bagmugaliya,+Bhopal,+Madhya+Pradesh+462026" target="_blank" rel="noopener noreferrer" className="bg-white rounded-2xl border border-line p-4 hover:border-ink">
                  <div className="font-semibold flex items-center gap-1.5"><MapPin size={15} /> Get directions</div>
                  <div className="text-xs text-ink-soft mt-1">2/213, Danish Nagar, Bhopal</div>
                </a>
              </div>
              <p className="text-xs text-ink-soft text-center mt-6">
                Save this page link to see your booking again.{user ? <> Also in <Link className="underline" to="/my-bookings">My bookings</Link>.</> : null}
              </p>
            </>
          )}
        </div>
      </div>
    </SiteLayout>
  );
};

export default BookingConfirmed;
