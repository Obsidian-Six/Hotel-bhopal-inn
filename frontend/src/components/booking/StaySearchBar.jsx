import React, { useEffect, useState } from 'react';
import { CalendarDays, Users, Minus, Plus, Search, ChevronDown } from 'lucide-react';
import { parseISO } from 'date-fns';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { ymd, niceDate, nightsOf, guestsLabel, MAX_ADULTS, MAX_CHILDREN } from './bookingUtils';

const Counter = ({ label, hint, value, min, max, onChange }) => (
  <div className="flex items-center justify-between py-3">
    <div>
      <div className="text-sm font-semibold text-slate-900">{label}</div>
      <div className="text-[11px] text-slate-500">{hint}</div>
    </div>
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label={`Fewer ${label}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="w-9 h-9 rounded-full border border-slate-300 flex items-center justify-center text-slate-700 hover:border-black disabled:opacity-30 disabled:hover:border-slate-300"
      >
        <Minus size={14} />
      </button>
      <span className="w-5 text-center font-bold tabular-nums">{value}</span>
      <button
        type="button"
        aria-label={`More ${label}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className="w-9 h-9 rounded-full border border-slate-300 flex items-center justify-center text-slate-700 hover:border-black disabled:opacity-30 disabled:hover:border-slate-300"
      >
        <Plus size={14} />
      </button>
    </div>
  </div>
);

const useIsWide = () => {
  const [wide, setWide] = useState(typeof window !== 'undefined' ? window.innerWidth >= 768 : true);
  useEffect(() => {
    const on = () => setWide(window.innerWidth >= 768);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return wide;
};

// Check-in / check-out / guests bar, in the style of the big booking sites.
const StaySearchBar = ({ stay, guests, onStayChange, onGuestsChange, onSearch }) => {
  const wide = useIsWide();
  const [dateOpen, setDateOpen] = useState(false);
  const [guestOpen, setGuestOpen] = useState(false);
  const [draft, setDraft] = useState({ from: parseISO(stay.checkIn), to: parseISO(stay.checkOut) });
  const [waitingForCheckout, setWaiting] = useState(false);

  useEffect(() => {
    setDraft({ from: parseISO(stay.checkIn), to: parseISO(stay.checkOut) });
  }, [stay.checkIn, stay.checkOut]);

  const today = new Date(new Date().setHours(0, 0, 0, 0));
  const nights = nightsOf(stay.checkIn, stay.checkOut);

  const pickDay = (_range, day) => {
    // First click = check-in, second click = check-out (like Booking.com).
    if (!waitingForCheckout || !draft.from || day <= draft.from) {
      setWaiting(true);
      setDraft({ from: day, to: undefined });
      return;
    }
    setWaiting(false);
    setDraft({ from: draft.from, to: day });
    onStayChange({ checkIn: ymd(draft.from), checkOut: ymd(day) });
    setDateOpen(false);
  };

  const openDates = (open) => {
    setDateOpen(open);
    if (open) setWaiting(false);
    else setDraft({ from: parseISO(stay.checkIn), to: parseISO(stay.checkOut) });
  };

  const cell = 'flex-1 min-w-0 text-left px-4 py-3 bg-white hover:bg-slate-50 transition-colors';

  return (
    <div className={`bg-[#BFA37E] p-1 rounded-xl shadow-[0_12px_40px_rgba(0,0,0,0.12)]`}>
      <div className="flex flex-col md:flex-row gap-1">
        <Popover open={dateOpen} onOpenChange={openDates}>
          <PopoverTrigger asChild>
            <button type="button" className={`${cell} rounded-lg md:rounded-r-none md:flex-[2] flex items-center gap-3`}>
              <CalendarDays className="text-[#8B735B] shrink-0" size={20} />
              <div className="grid grid-cols-2 gap-4 w-full">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Check-in</div>
                  <div className="text-sm font-semibold text-slate-900 truncate">{niceDate(stay.checkIn)}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    Check-out · {nights} night{nights > 1 ? 's' : ''}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 truncate">{niceDate(stay.checkOut)}</div>
                </div>
              </div>
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0 z-[300]" align="start">
            <div className="px-4 pt-3 text-xs font-semibold text-slate-600">
              {waitingForCheckout ? 'Now pick your check-out date' : 'Pick your check-in date'}
            </div>
            <Calendar
              mode="range"
              selected={draft}
              onSelect={pickDay}
              defaultMonth={draft.from}
              numberOfMonths={wide ? 2 : 1}
              disabled={{ before: today }}
              className="p-3"
              classNames={{
                range_start: 'bg-black text-white rounded-l-md',
                range_end: 'bg-black text-white rounded-r-md',
                range_middle: 'bg-[#f3ebdf] text-[#665038] rounded-none',
              }}
            />
          </PopoverContent>
        </Popover>

        <Popover open={guestOpen} onOpenChange={setGuestOpen}>
          <PopoverTrigger asChild>
            <button type="button" className={`${cell} rounded-lg md:rounded-none md:flex-1 flex items-center gap-3`}>
              <Users className="text-[#8B735B] shrink-0" size={20} />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Guests · 1 room</div>
                <div className="text-sm font-semibold text-slate-900 truncate">{guestsLabel(guests)}</div>
              </div>
              <ChevronDown size={16} className="text-slate-400" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-80 z-[300] p-5" align="end">
            <div className="divide-y divide-slate-100">
              <Counter label="Adults" hint="Age 12+" value={guests.adults} min={1} max={MAX_ADULTS} onChange={(v) => onGuestsChange({ ...guests, adults: v })} />
              <Counter label="Children" hint="Age 5–11" value={guests.children} min={0} max={MAX_CHILDREN} onChange={(v) => onGuestsChange({ ...guests, children: v })} />
              <Counter label="Infants" hint="Under 5 · stay free" value={guests.infants} min={0} max={3} onChange={(v) => onGuestsChange({ ...guests, infants: v })} />
            </div>
            <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
              Up to {MAX_ADULTS} adults per room (3rd adult on an extra bed). Booking more rooms or a group?{' '}
              <a className="text-[#8B735B] font-semibold underline" href="https://wa.me/916267276957?text=Hi%2C%20I%20want%20to%20book%20more%20than%20one%20room" target="_blank" rel="noopener noreferrer">WhatsApp us</a>.
            </p>
            <button type="button" onClick={() => setGuestOpen(false)} className="mt-4 w-full py-2.5 bg-black text-white text-xs font-bold uppercase tracking-widest rounded-md hover:bg-[#8B735B]">
              Done
            </button>
          </PopoverContent>
        </Popover>

        <button
          type="button"
          onClick={onSearch}
          className="md:w-48 rounded-lg md:rounded-l-none bg-black text-white font-bold text-sm uppercase tracking-widest flex items-center justify-center gap-2 py-4 hover:bg-[#2b2b2b] transition-colors"
        >
          <Search size={16} /> Check rooms
        </button>
      </div>
    </div>
  );
};

export default StaySearchBar;
