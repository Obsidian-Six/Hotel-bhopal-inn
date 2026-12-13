import React, { useState } from 'react';
import {
  ChevronLeft, ChevronRight, BedDouble, Eye, Users, Wifi, Wind, Tv, ShowerHead, Sparkles,
  Check, Coffee, UtensilsCrossed, BedSingle, Flame, Fan, Images,
} from 'lucide-react';
import { imageUrl, inr, niceDate, freeCancelUntil } from './bookingUtils';

const AMENITY_ICONS = {
  ac: Wind, 'wi-fi': Wifi, wifi: Wifi, tv: Tv, 'hot water': ShowerHead, toiletries: Sparkles,
  'premium linen': BedSingle, 'hair dryer': Fan, 'private balcony': Eye, heater: Flame,
};
const amenityIcon = (a) => AMENITY_ICONS[String(a).toLowerCase()] || Check;
const PLAN_ICONS = { EP: BedDouble, CP: Coffee, MAP: UtensilsCrossed };

const Gallery = ({ images, title, soldOut }) => {
  const list = images.length ? images : [''];
  const [i, setI] = useState(0);
  const go = (d) => setI((p) => (p + d + list.length) % list.length);
  return (
    <div className="relative aspect-[4/3] md:aspect-auto md:h-full min-h-[220px] bg-slate-200 overflow-hidden group">
      <img
        src={imageUrl(list[i])}
        alt={`${title} photo ${i + 1}`}
        loading="lazy"
        className={`absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 ${soldOut ? 'grayscale' : ''}`}
      />
      {list.length > 1 && (
        <>
          <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow opacity-90 hover:opacity-100">
            <ChevronLeft size={16} />
          </button>
          <button type="button" aria-label="Next photo" onClick={() => go(1)} className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow opacity-90 hover:opacity-100">
            <ChevronRight size={16} />
          </button>
          <div className="absolute bottom-2 right-2 bg-black/70 text-white text-[11px] px-2 py-0.5 rounded-full flex items-center gap-1">
            <Images size={12} /> {i + 1}/{list.length}
          </div>
        </>
      )}
    </div>
  );
};

const RoomResultCard = ({ room, nights, checkIn, onReserve, onOtherDates }) => {
  const [showAll, setShowAll] = useState(false);
  const soldOut = !room.available;
  const cancelUntil = freeCancelUntil(checkIn);
  const basePlan = room.plans.find((p) => p.code === 'EP') || room.plans[0];
  const cutTotal = room.cutPrice ? room.cutPrice * nights : 0;
  const saving = cutTotal && basePlan ? Math.round(((cutTotal - basePlan.roomRate) / cutTotal) * 100) : 0;
  const amenities = showAll ? room.amenities : room.amenities.slice(0, 6);

  return (
    <article className={`bg-white rounded-2xl border ${soldOut ? 'border-slate-200 opacity-90' : 'border-slate-200 hover:shadow-[0_16px_40px_rgba(0,0,0,0.08)]'} overflow-hidden transition-shadow`}>
      <div className="grid md:grid-cols-[340px_1fr]">
        <Gallery images={room.images} title={room.title} soldOut={soldOut} />

        <div className="p-5 md:p-6 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {room.tags.filter((t) => !['AC', 'Wi-Fi'].includes(t)).slice(0, 2).map((t) => (
                  <span key={t} className="text-[10px] font-bold uppercase tracking-wider bg-[#f3ebdf] text-[#665038] px-2 py-0.5 rounded">{t}</span>
                ))}
              </div>
              <h3 className="text-xl md:text-2xl font-serif font-bold text-slate-900">{room.title}</h3>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-slate-600">
                {room.details.bedType && <span className="flex items-center gap-1"><BedDouble size={14} /> {room.details.bedType}</span>}
                {room.details.maxOccupancy && <span className="flex items-center gap-1"><Users size={14} /> {room.details.maxOccupancy}</span>}
                {room.details.view && <span className="flex items-center gap-1"><Eye size={14} /> {room.details.view}</span>}
              </div>
            </div>
            {!soldOut && room.roomsLeft <= 3 && (
              <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-100 px-2.5 py-1 rounded-full">
                Only {room.roomsLeft} room{room.roomsLeft > 1 ? 's' : ''} left
              </span>
            )}
          </div>

          <p className="text-sm text-slate-600 mt-3 line-clamp-2">{room.description}</p>

          <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3">
            {amenities.map((a) => {
              const Icon = amenityIcon(a);
              return <span key={a} className="flex items-center gap-1.5 text-xs text-slate-700"><Icon size={14} className="text-[#8B735B]" /> {a}</span>;
            })}
            {room.amenities.length > 6 && !showAll && (
              <button type="button" onClick={() => setShowAll(true)} className="text-xs font-semibold text-[#8B735B] underline">+{room.amenities.length - 6} more</button>
            )}
          </div>

          {soldOut ? (
            <div className="mt-5 rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-800">Sold out for your dates</div>
                <div className="text-xs text-slate-500">
                  No room free on {room.soldOutNights.slice(0, 3).map((d) => niceDate(d, 'd MMM')).join(', ')}
                  {room.soldOutNights.length > 3 ? '…' : ''}. Other dates may be open.
                </div>
              </div>
              <button type="button" onClick={onOtherDates} className="text-xs font-bold uppercase tracking-widest border border-black px-4 py-2.5 rounded-md hover:bg-black hover:text-white">
                See other dates
              </button>
            </div>
          ) : (
            <div className="mt-5 border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
              {room.plans.map((p) => {
                const Icon = PLAN_ICONS[p.code] || BedDouble;
                return (
                  <div key={p.code} className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-[#fdfaf5]">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
                        <Icon size={16} className="text-[#8B735B]" /> {p.label}
                      </div>
                      <ul className="mt-1 space-y-0.5 text-[12px]">
                        {cancelUntil && (
                          <li className="text-emerald-700 flex items-center gap-1"><Check size={12} /> Free cancellation till {niceDate(cancelUntil, 'd MMM')}</li>
                        )}
                        <li className="text-emerald-700 flex items-center gap-1"><Check size={12} /> No prepayment · pay at hotel</li>
                        <li className="text-slate-500 flex items-center gap-1"><Check size={12} /> Or pay now online by UPI / card</li>
                      </ul>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="text-right">
                        {p.code === 'EP' && cutTotal > p.roomRate && (
                          <div className="text-xs text-slate-400 line-through">{inr(cutTotal)}</div>
                        )}
                        <div className="text-xl font-bold text-slate-900 leading-tight">{inr(p.total)}</div>
                        <div className="text-[11px] text-slate-500">
                          {nights} night{nights > 1 ? 's' : ''} · {inr(p.perNight)}/night · taxes incl.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onReserve(room, p)}
                        className="shrink-0 bg-black text-white text-xs font-bold uppercase tracking-widest px-5 py-3 rounded-md hover:bg-[#8B735B] transition-colors"
                      >
                        Reserve
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {!soldOut && saving > 0 && (
            <div className="mt-2 text-[11px] font-semibold text-emerald-700">Save {saving}% on the room rate when you book here</div>
          )}
        </div>
      </div>
    </article>
  );
};

export default RoomResultCard;
