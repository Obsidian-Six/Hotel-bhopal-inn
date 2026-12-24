import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, BedDouble, Users, Eye, Wallet, CreditCard, Coffee } from 'lucide-react';
import { imageUrl, inr } from './bookingUtils';

// Room photo slider: all photos are stacked and cross-fade, so a tap on the arrows (or a swipe)
// changes the photo at once instead of waiting for a big download.
const Photo = ({ images, title, soldOut }) => {
  const list = images.length ? images : [''];
  const [i, setI] = useState(0);
  const [touch, setTouch] = useState(null);
  const go = (d) => setI((p) => (p + d + list.length) % list.length);
  return (
    <div
      className="relative aspect-[16/9] sm:aspect-auto sm:h-full sm:min-h-[220px] bg-sand overflow-hidden select-none"
      onTouchStart={(e) => setTouch(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch === null) return;
        const dx = e.changedTouches[0].clientX - touch;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        setTouch(null);
      }}
    >
      {list.map((src, k) => (
        <img
          key={`${src}-${k}`}
          src={imageUrl(src, 960)}
          alt={k === i ? `${title} photo ${k + 1}` : ''}
          aria-hidden={k !== i}
          loading="lazy"
          decoding="async"
          draggable="false"
          onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${k === i ? 'opacity-100' : 'opacity-0'} ${soldOut ? 'grayscale' : ''}`}
        />
      ))}
      {list.length > 1 && (
        <>
          <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 flex items-center justify-center shadow hover:bg-white">
            <ChevronLeft size={18} />
          </button>
          <button type="button" aria-label="Next photo" onClick={() => go(1)} className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 flex items-center justify-center shadow hover:bg-white">
            <ChevronRight size={18} />
          </button>
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1.5">
            {list.map((_, k) => (
              <button key={k} type="button" aria-label={`Show photo ${k + 1}`} onClick={() => setI(k)} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

// One room type: photo, the key facts, one price and one button. Meal plan and payment are picked at checkout.
const RoomResultCard = ({ room, nights, onSelect, onOtherDates }) => {
  const soldOut = !room.available;
  const base = room.plans[0];
  const freeBreakfast = base.code === 'CP' && base.mealPlan === 0;
  const mrp = base.mrp > base.total ? base.mrp : 0;
  const off = mrp ? Math.round(((mrp - base.total) / mrp) * 100) : 0;

  return (
    <article className="bg-white rounded-[24px] border border-line overflow-hidden">
      <div className="grid sm:grid-cols-[320px_1fr]">
        <Photo images={room.images} title={room.title} soldOut={soldOut} />

        <div className="p-5 sm:p-6 flex flex-col gap-3">
          <div>
            <h3 className="font-display text-[26px] leading-tight text-ink">{room.title}</h3>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[14px] text-ink-soft">
              {room.details.bedType && <span className="flex items-center gap-1"><BedDouble size={14} /> {room.details.bedType}</span>}
              {room.details.maxOccupancy && <span className="flex items-center gap-1"><Users size={14} /> {room.details.maxOccupancy}</span>}
              {room.details.view && <span className="flex items-center gap-1"><Eye size={14} /> {room.details.view}</span>}
            </div>
            {room.amenities.length > 0 && (
              <p className="text-[14px] text-ink-soft mt-2">{room.amenities.slice(0, 5).join(' · ')}</p>
            )}
          </div>

          {soldOut ? (
            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line">
              <span className="text-sm font-semibold text-ink-soft">Sold out for your dates</span>
              <button type="button" onClick={onOtherDates} className="pill-line !py-2.5 text-[14px]">
                Other dates
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                {freeBreakfast && (
                  <span className="flex items-center gap-1 text-emerald-800 bg-emerald-100 px-2 py-1 rounded-full"><Coffee size={12} /> Free breakfast included</span>
                )}
                {room.payAtHotel ? (
                  <span className="flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full"><Wallet size={12} /> Pay at hotel available</span>
                ) : (
                  <span className="flex items-center gap-1 text-amber-800 bg-amber-50 px-2 py-1 rounded-full"><CreditCard size={12} /> Busy dates · pay online to confirm</span>
                )}
                {room.roomsLeft <= 3 && (
                  <span className="text-red-600 bg-red-50 px-2 py-1 rounded-full">Only {room.roomsLeft} left</span>
                )}
              </div>

              <div className="mt-auto flex items-end justify-between gap-3 pt-3 border-t border-line">
                <div>
                  {mrp > 0 && (
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[13px] text-ink-soft/70 line-through">{inr(mrp)}</span>
                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">{off}% off</span>
                    </div>
                  )}
                  <div className="font-display text-[30px] text-ink leading-none">{inr(base.total)}</div>
                  <div className="text-[11px] text-ink-soft mt-1">
                    {nights > 1 ? `${nights} nights · ${inr(base.perNight)}/night` : 'per night'} · {freeBreakfast ? 'breakfast & taxes incl.' : 'taxes incl.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelect(room)}
                  className="pill-clay"
                >
                  Book now
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </article>
  );
};

export default RoomResultCard;
