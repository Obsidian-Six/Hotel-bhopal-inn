import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import config from '../../config';
import { ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react';
import { socket } from '@/lib/socket';

// Quick "do we have rooms?" screen: free rooms per night, by type and by room number.
const API_BASE = config.API_URL;
const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dayName = (ymd) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
const dayNum = (ymd) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = (ymd) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

const tone = (free, total) => {
  if (free < 0) return { box: 'bg-rose-700 text-white border-rose-800', word: 'Overbooked' };
  if (free === 0) return { box: 'bg-rose-100 text-rose-800 border-rose-300', word: 'Full' };
  if (free <= Math.max(2, Math.round(total * 0.2))) return { box: 'bg-amber-50 text-amber-800 border-amber-300', word: 'Few left' };
  return { box: 'bg-emerald-50 text-emerald-800 border-emerald-300', word: 'Available' };
};

const RoomAvailability = () => {
  const [from, setFrom] = useState(istToday());
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(istToday());
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [stay, setStay] = useState({ in: '', out: '' });
  const [stayResult, setStayResult] = useState(null);
  const [roomInfo, setRoomInfo] = useState(null);

  const load = useCallback(async (start) => {
    setLoading(true); setErr('');
    try {
      const res = await axios.get(`${API_BASE}/api/inventory/availability?from=${start}&days=14`);
      setData(res.data);
    } catch (e) { setErr(e.response?.data?.message || 'Could not load rooms'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(from); }, [from, load]);
  useEffect(() => {
    const refresh = () => load(from);
    socket.on('booking_updated', refresh);
    socket.on('inventory_updated', refresh);
    return () => { socket.off('booking_updated', refresh); socket.off('inventory_updated', refresh); };
  }, [from, load]);

  const checkStay = async () => {
    if (!stay.in || !stay.out || stay.out <= stay.in) { alert('Choose a check-in and a later check-out date'); return; }
    const n = Math.round((Date.parse(stay.out) - Date.parse(stay.in)) / 86400000);
    if (n > 60) { alert('Choose a stay of 60 nights or less'); return; }
    try {
      const res = await axios.get(`${API_BASE}/api/inventory/availability?from=${stay.in}&days=${n}`);
      const nights = res.data.nights;
      const types = nights[0].types.map(t => {
        const perNight = nights.map(nt => nt.types.find(x => x.id === t.id));
        const minFree = Math.min(...perNight.map(x => x.free));
        // room numbers open on every night of the stay
        const openAll = t.rooms.filter(r => perNight.every(x => (x.rooms.find(y => y.number === r.number) || {}).state === 'open')).map(r => r.number);
        return { name: t.name, total: t.total, free: minFree, openAll };
      });
      setStayResult({ ...stay, nights: n, types, totalFree: types.reduce((a, t) => a + Math.max(0, t.free), 0) });
    } catch (e) { alert(e.response?.data?.message || 'Could not check'); }
  };

  const night = data?.nights?.find(n => n.date === selected) || data?.nights?.[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-[#1A2B48]">Room Availability</h2>
          <p className="text-xs text-slate-500">Tap a day to see which rooms are free. Updates by itself when a booking changes.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setFrom(addDays(from, -14))} className="p-2 border border-slate-300 bg-white hover:bg-slate-50" aria-label="Earlier"><ChevronLeft size={18} /></button>
          <input type="date" value={from} onChange={e => { if (e.target.value) { setFrom(e.target.value); setSelected(e.target.value); } }} className="border border-slate-300 px-3 py-2 text-sm bg-white" />
          <button onClick={() => setFrom(addDays(from, 14))} className="p-2 border border-slate-300 bg-white hover:bg-slate-50" aria-label="Later"><ChevronRight size={18} /></button>
          <button onClick={() => { setFrom(istToday()); setSelected(istToday()); }} className="px-3 py-2 text-xs font-bold uppercase border border-[#1A2B48] text-[#1A2B48] bg-white">Today</button>
          <button onClick={() => load(from)} className="p-2 border border-slate-300 bg-white" aria-label="Refresh"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button>
        </div>
      </div>

      {err && <div className="p-3 bg-rose-50 text-rose-700 text-sm">{err}</div>}

      {/* 14-day strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
        {(data?.nights || []).map(n => {
          const t = tone(n.overbooked ? -1 : n.totalFree, n.totalRooms);
          const isSel = night && n.date === night.date;
          return (
            <button key={n.date} onClick={() => setSelected(n.date)}
              className={`border-2 p-3 text-left transition-all ${t.box} ${isSel ? 'ring-4 ring-[#1A2B48]/40 scale-[1.02]' : 'hover:scale-[1.02]'}`}>
              <div className="text-[11px] font-bold uppercase opacity-80">{n.date === data.today ? 'Tonight' : dayName(n.date)} · {dayNum(n.date)}</div>
              <div className="text-3xl font-black leading-tight">{n.totalFree}<span className="text-sm font-bold opacity-70"> / {n.totalRooms} free</span></div>
              <div className="text-[11px] font-semibold">{n.overbooked ? 'Overbooked' : `${n.totalBooked} sold · ${t.word}`}</div>
            </button>
          );
        })}
      </div>

      {/* Selected night detail */}
      {night && (
        <div className="bg-white border border-slate-200">
          <div className="p-4 border-b bg-[#1A2B48] text-white flex flex-wrap justify-between items-center gap-2">
            <div>
              <div className="text-xs uppercase opacity-80">Night of</div>
              <div className="text-lg font-black">{longDate(night.date)}</div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-black">{night.totalFree} free</div>
              <div className="text-xs opacity-80">{night.totalBooked} sold of {night.totalRooms} rooms</div>
            </div>
          </div>
          <div className="p-4 grid gap-4 md:grid-cols-3">
            {night.types.map(t => {
              const tt = tone(t.free, t.total);
              return (
                <div key={t.id} className="border border-slate-200">
                  <div className={`p-3 border-b-2 ${tt.box}`}>
                    <div className="font-black">{t.name}</div>
                    <div className="text-2xl font-black">{t.free < 0 ? `${-t.free} over` : `${t.free} free`} <span className="text-xs font-bold opacity-70">of {t.total}</span></div>
                  </div>
                  <div className="p-3 grid grid-cols-4 gap-2">
                    {t.rooms.map(r => (
                      <button key={r.number} type="button" onClick={() => r.booking && setRoomInfo({ number: r.number, type: t.name, ...r.booking })}
                        title={r.booking ? `${r.booking.guest} · ${r.booking.status}` : r.state === 'repair' ? 'Under maintenance' : 'Not given to anyone'}
                        className={`p-2 text-center border-2 text-sm font-black ${r.state === 'booked' ? 'bg-rose-100 border-rose-300 text-rose-800 cursor-pointer' : r.state === 'repair' ? 'bg-slate-200 border-slate-300 text-slate-500 cursor-default' : 'bg-emerald-100 border-emerald-400 text-emerald-800 cursor-default'}`}>
                        {r.number}
                        <div className="text-[9px] font-semibold truncate">{r.booking ? r.booking.guest.split(' ')[0] : r.state === 'repair' ? 'Repair' : r.cleaning ? 'Free · clean' : 'Free'}</div>
                      </button>
                    ))}
                  </div>
                  {(t.noRoomYet.length > 0 || t.blocked > 0) && (
                    <div className="px-3 pb-3 space-y-1">
                      {t.noRoomYet.length > 0 && (
                        <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 p-2">
                          <b>{t.noRoomYet.length} more sold, room number not given yet</b> (gets a green room at check-in):
                          <div className="mt-1">{t.noRoomYet.map(b => b.guest + (b.source ? ` (${b.source})` : '')).join(', ')}</div>
                        </div>
                      )}
                      {t.blocked > 0 && <div className="text-[11px] bg-orange-50 border border-orange-200 text-orange-800 p-2"><b>{t.blocked} blocked</b> in the Inventory Calendar</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="px-4 pb-4 text-[11px] text-slate-500 flex flex-wrap gap-4">
            <span><span className="inline-block w-3 h-3 bg-emerald-100 border border-emerald-400 align-middle mr-1" />Free room</span>
            <span><span className="inline-block w-3 h-3 bg-rose-100 border border-rose-300 align-middle mr-1" />Booked (tap to see guest)</span>
            <span><span className="inline-block w-3 h-3 bg-slate-200 border border-slate-300 align-middle mr-1" />Under repair (tonight)</span>
            <span>"Free" = what you can still sell after counting bookings with no room number.</span>
          </div>
        </div>
      )}

      {/* Check a stay (several nights) */}
      <div className="bg-white border border-slate-200 p-4 space-y-3">
        <div className="font-black text-[#1A2B48]">Check a stay</div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-bold text-slate-500">Check-in<input type="date" value={stay.in} onChange={e => setStay({ ...stay, in: e.target.value })} className="block border border-slate-300 px-3 py-2 text-sm mt-1" /></label>
          <label className="text-xs font-bold text-slate-500">Check-out<input type="date" value={stay.out} min={stay.in || undefined} onChange={e => setStay({ ...stay, out: e.target.value })} className="block border border-slate-300 px-3 py-2 text-sm mt-1" /></label>
          <button onClick={checkStay} className="bg-[#1A2B48] text-white px-5 py-2 text-sm font-bold">Check</button>
        </div>
        {stayResult && (
          <div className="space-y-2">
            <div className="text-sm"><b>{stayResult.totalFree} rooms</b> free for all {stayResult.nights} night{stayResult.nights === 1 ? '' : 's'} ({dayNum(stayResult.in)} → {dayNum(stayResult.out)})</div>
            <div className="grid gap-2 md:grid-cols-3">
              {stayResult.types.map(t => {
                const tt = tone(t.free, t.total);
                return (
                  <div key={t.name} className={`border-2 p-3 ${tt.box}`}>
                    <div className="font-black">{t.name}</div>
                    <div className="text-xl font-black">{t.free < 0 ? 'Overbooked' : `${t.free} free`}</div>
                    {t.openAll.length > 0 && <div className="text-[11px]">Same room all nights: {t.openAll.join(', ')}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {roomInfo && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" onClick={() => setRoomInfo(null)}>
          <div className="bg-white w-full max-w-sm shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center p-4 bg-[#1A2B48] text-white">
              <div className="font-black">Room {roomInfo.number} · {roomInfo.type}</div>
              <button onClick={() => setRoomInfo(null)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="p-4 text-sm space-y-1">
              <div className="text-lg font-bold">{roomInfo.guest}</div>
              {roomInfo.phone && <div><a className="text-blue-700 underline" href={`tel:${roomInfo.phone}`}>{roomInfo.phone}</a></div>}
              <div>{dayNum(roomInfo.checkIn)} → {dayNum(roomInfo.checkOut)} · {roomInfo.status}</div>
              {roomInfo.source && <div>Source: {roomInfo.source}</div>}
              {roomInfo.group && <div>Group: {roomInfo.group}</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RoomAvailability;
