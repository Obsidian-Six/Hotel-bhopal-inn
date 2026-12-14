import React from 'react';
import { parseISO, format } from 'date-fns';
import { inr } from './bookingUtils';

// Next days at a glance: lowest price per night and how many rooms are left. Tap a day to move the stay there.
const DateStrip = ({ days, checkIn, checkOut, onPick, loading }) => {
  if (!days?.length) {
    return loading ? <div className="h-[86px] rounded-xl bg-white/60 animate-pulse" /> : null;
  }
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 snap-x">
      {days.map((d) => {
        const inStay = d.date >= checkIn && d.date < checkOut;
        const soldOut = !d.free;
        const few = d.free > 0 && d.free <= 3;
        const dt = parseISO(d.date);
        return (
          <button
            key={d.date}
            type="button"
            onClick={() => onPick(d.date)}
            disabled={soldOut}
            title={soldOut ? 'Sold out' : `${d.free} rooms free from ${inr(d.fromPrice)}`}
            className={`snap-start shrink-0 w-[84px] rounded-xl border px-2 py-2.5 text-center transition-all ${
              inStay
                ? 'bg-black border-black text-white'
                : soldOut
                  ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-white border-slate-200 hover:border-[#8B735B] hover:-translate-y-0.5'
            }`}
          >
            <div className={`text-[10px] font-bold uppercase tracking-wider ${inStay ? 'text-[#BFA37E]' : 'text-slate-500'}`}>{format(dt, 'EEE')}</div>
            <div className="text-sm font-bold leading-tight">{format(dt, 'd MMM')}</div>
            <div className={`text-xs mt-1 font-semibold ${inStay ? 'text-white' : soldOut ? '' : 'text-emerald-700'}`}>
              {soldOut ? 'Sold out' : inr(d.fromPrice)}
            </div>
            <div className={`text-[10px] ${inStay ? 'text-white/70' : few ? 'text-red-600 font-semibold' : 'text-slate-400'}`}>
              {soldOut ? ' ' : few ? `${d.free} left` : `${d.free} free`}
            </div>
          </button>
        );
      })}
    </div>
  );
};

export default DateStrip;
