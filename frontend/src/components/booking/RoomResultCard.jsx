import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, BedDouble, Users, Eye, Check, Wallet, CreditCard } from 'lucide-react';
import { imageUrl, inr } from './bookingUtils';

const Photo = ({ images, title, soldOut }) => {
  const list = images.length ? images : [''];
  const [i, setI] = useState(0);
  const go = (d) => setI((p) => (p + d + list.length) % list.length);
  return (
    <div className="relative aspect-[4/3] sm:aspect-auto sm:h-full min-h-[200px] bg-slate-200 overflow-hidden">
      <img
        src={imageUrl(list[i])}
        alt={`${title} photo ${i + 1}`}
        loading="lazy"
        className={`absolute inset-0 w-full h-full object-cover ${soldOut ? 'grayscale' : ''}`}
      />
      {list.length > 1 && (
        <>
          <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow">
            <ChevronLeft size={16} />
          </button>
          <button type="button" aria-label="Next photo" onClick={() => go(1)} className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow">
            <ChevronRight size={16} />
          </button>
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
            {list.map((_, k) => <span key={k} className={`w-1.5 h-1.5 rounded-full ${k === i ? 'bg-white' : 'bg-white/50'}`} />)}
          </div>
        </>
      )}
    </div>
  );
};

// One room type: photo, the key facts, one price and one button. Meal plan and payment are picked at checkout.
const RoomResultCard = ({ room, nights, onSelect, onOtherDates }) => {
  const soldOut = !room.available;
  const base = room.plans.find((p) => p.code === 'EP') || room.plans[0];
  const cutTotal = room.cutPrice ? room.cutPrice * nights : 0;

  return (
    <article className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="grid sm:grid-cols-[280px_1fr]">
        <Photo images={room.images} title={room.title} soldOut={soldOut} />

        <div className="p-5 flex flex-col gap-3">
          <div>
            <h3 className="text-xl font-serif font-bold text-slate-900">{room.title}</h3>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-600">
              {room.details.bedType && <span className="flex items-center gap-1"><BedDouble size={14} /> {room.details.bedType}</span>}
              {room.details.maxOccupancy && <span className="flex items-center gap-1"><Users size={14} /> {room.details.maxOccupancy}</span>}
              {room.details.view && <span className="flex items-center gap-1"><Eye size={14} /> {room.details.view}</span>}
            </div>
            {room.amenities.length > 0 && (
              <p className="text-xs text-slate-500 mt-2">{room.amenities.slice(0, 5).join(' · ')}</p>
            )}
          </div>

          {soldOut ? (
            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <span className="text-sm font-semibold text-slate-500">Sold out for your dates</span>
              <button type="button" onClick={onOtherDates} className="text-xs font-bold uppercase tracking-widest border border-black px-4 py-2.5 rounded-lg hover:bg-black hover:text-white">
                Other dates
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                {room.payAtHotel ? (
                  <span className="flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full"><Wallet size={12} /> Pay at hotel available</span>
                ) : (
                  <span className="flex items-center gap-1 text-amber-800 bg-amber-50 px-2 py-1 rounded-full"><CreditCard size={12} /> Busy dates · pay online to confirm</span>
                )}
                {room.roomsLeft <= 3 && (
                  <span className="text-red-600 bg-red-50 px-2 py-1 rounded-full">Only {room.roomsLeft} left</span>
                )}
              </div>

              <div className="mt-auto flex items-end justify-between gap-3 pt-3 border-t border-slate-100">
                <div>
                  {cutTotal > base.roomRate && <div className="text-xs text-slate-400 line-through">{inr(cutTotal)}</div>}
                  <div className="text-2xl font-bold text-slate-900 leading-none">{inr(base.total)}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {nights > 1 ? `${nights} nights · ${inr(base.perNight)}/night` : 'per night'} · taxes incl.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelect(room)}
                  className="bg-black text-white text-xs font-bold uppercase tracking-widest px-6 py-3.5 rounded-lg hover:bg-[#8B735B] transition-colors flex items-center gap-1.5"
                >
                  <Check size={14} /> Book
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
