import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import config from '../../config';
import { ChevronLeft, ChevronRight, ChevronDown, RefreshCw, X } from 'lucide-react';
import { socket } from '@/lib/socket';

// "Do we have rooms?" — one line per date: date, rooms free, rooms sold.
// Tap a date to see each room type, room numbers, and move bookings off an overbooked type.
const API_BASE = config.API_URL;
const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const fmt = (ymd, o) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', ...o });
const dateLabel = (ymd, today) => ymd === today ? 'Today' : ymd === addDays(today, 1) ? 'Tomorrow' : fmt(ymd, { weekday: 'long' });
const short = (name) => (name || '').replace(/ Room$/i, '');

const freeStyle = (free) => free < 0 ? 'bg-rose-600 text-white' : free === 0 ? 'bg-rose-100 text-rose-700' : free <= 3 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800';
const freeText = (free) => free < 0 ? `${-free} over` : `${free} free`;

const RoomAvailability = () => {
  const [from, setFrom] = useState(istToday());
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [stay, setStay] = useState({ in: '', out: '' });
  const [stayResult, setStayResult] = useState(null);
  const [roomInfo, setRoomInfo] = useState(null);
  const [moveTo, setMoveTo] = useState({});
  const [moving, setMoving] = useState('');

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

  const moveBooking = async (b, fromType) => {
    const target = moveTo[b.id];
    if (!target) { alert('Choose the room type to move this booking to'); return; }
    const tName = data.nights[0].types.find(t => t.id === target)?.name || 'the new type';
    if (!window.confirm(`Move ${b.guest} (${fmt(b.checkIn, { day: 'numeric', month: 'short' })} → ${fmt(b.checkOut, { day: 'numeric', month: 'short' })}) from ${short(fromType)} to ${short(tName)}?\n\nThe rate and payments stay the same.`)) return;
    setMoving(b.id);
    try {
      try {
        await axios.post(`${API_BASE}/api/bookings/${b.id}/change-type`, { roomCategory: target });
      } catch (e) {
        if (e.response?.status === 409 && e.response?.data?.requiresForce) {
          if (!window.confirm(`${e.response.data.message}.\n\nMove anyway?`)) return;
          await axios.post(`${API_BASE}/api/bookings/${b.id}/change-type`, { roomCategory: target, force: true });
        } else throw e;
      }
      await load(from);
    } catch (e) { alert(e.response?.data?.message || 'Could not move the booking'); }
    finally { setMoving(''); }
  };

  const checkStay = async () => {
    if (!stay.in || !stay.out || stay.out <= stay.in) { alert('Choose a check-in and a later check-out date'); return; }
    const n = Math.round((Date.parse(stay.out) - Date.parse(stay.in)) / 86400000);
    if (n > 60) { alert('Choose a stay of 60 nights or less'); return; }
    try {
      const res = await axios.get(`${API_BASE}/api/inventory/availability?from=${stay.in}&days=${n}`);
      const nights = res.data.nights;
      const types = nights[0].types.map(t => {
        const perNight = nights.map(nt => nt.types.find(x => x.id === t.id));
        return { name: t.name, free: Math.max(0, Math.min(...perNight.map(x => x.free))) };
      });
      const totalFree = Math.max(0, Math.min(...nights.map(x => x.totalFree)));
      setStayResult({ ...stay, nights: n, types, totalFree });
    } catch (e) { alert(e.response?.data?.message || 'Could not check'); }
  };

  const today = data?.today || istToday();
  const typeNames = data?.nights?.[0]?.types || [];

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-[#1A2B48]">Room Availability</h2>
          <p className="text-sm text-slate-600">How many rooms are free on each date. Tap a date for details.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setFrom(addDays(from, -14))} className="p-2 border border-slate-300 bg-white" aria-label="Earlier dates"><ChevronLeft size={18} /></button>
          <input type="date" value={from} onChange={e => e.target.value && setFrom(e.target.value)} className="border border-slate-300 px-3 py-2 text-sm bg-white" aria-label="Start date" />
          <button onClick={() => setFrom(addDays(from, 14))} className="p-2 border border-slate-300 bg-white" aria-label="Later dates"><ChevronRight size={18} /></button>
          <button onClick={() => { setFrom(istToday()); setOpen(null); }} className="px-3 py-2 text-xs font-bold uppercase border border-[#1A2B48] text-[#1A2B48] bg-white">Today</button>
          <button onClick={() => load(from)} className="p-2 border border-slate-300 bg-white" aria-label="Refresh"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button>
        </div>
      </div>

      {err && <div className="p-3 bg-rose-50 text-rose-700 text-sm">{err}</div>}

      {/* One line per date */}
      <div className="bg-white border border-slate-200 divide-y divide-slate-200">
        <div className="hidden md:grid grid-cols-12 gap-2 px-4 py-2 text-[11px] font-bold uppercase text-slate-500 bg-slate-50">
          <div className="col-span-3">Date</div>
          <div className="col-span-2">Rooms free</div>
          <div className="col-span-2">Sold</div>
          <div className="col-span-5">By room type</div>
        </div>
        {(data?.nights || []).map(n => {
          const isOpen = open === n.date;
          const free = n.totalFree;
          return (
            <div key={n.date}>
              <button onClick={() => setOpen(isOpen ? null : n.date)} className={`w-full grid grid-cols-12 gap-2 px-4 py-3 items-center text-left hover:bg-slate-50 ${isOpen ? 'bg-slate-50' : ''}`}>
                <div className="col-span-6 md:col-span-3">
                  <div className="font-black text-[#1A2B48]">{fmt(n.date, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                  <div className="text-xs text-slate-500">{dateLabel(n.date, today)}</div>
                </div>
                <div className="col-span-6 md:col-span-2 text-right md:text-left">
                  <span className={`inline-block px-3 py-1 font-black text-lg ${freeStyle(free)}`}>
                    {free < 0 ? `${-free} over` : `${free} of ${n.totalRooms}`}
                  </span>
                  <div className="text-[11px] text-slate-500">{free < 0 ? 'overbooked' : free === 0 ? 'full' : 'rooms free'}</div>
                </div>
                <div className="hidden md:block col-span-2 text-sm text-slate-700"><b>{n.totalBooked}</b> sold</div>
                <div className="col-span-12 md:col-span-5 flex flex-wrap items-center gap-1.5">
                  {n.types.map(t => (
                    <span key={t.id} className={`text-xs px-2 py-1 font-semibold ${freeStyle(t.free)}`}>{short(t.name)}: {freeText(t.free)}</span>
                  ))}
                  <ChevronDown size={16} className={`ml-auto text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </div>
              </button>

              {isOpen && (
                <div className="px-4 pb-5 pt-1 bg-slate-50 space-y-3">
                  <div className="text-sm text-slate-700">
                    <b>{fmt(n.date, { weekday: 'long', day: 'numeric', month: 'long' })}:</b> {n.totalRooms} rooms, {n.totalBooked} sold
                    {n.unsellable > 0 ? `, ${n.unsellable} blocked or under repair` : ''} → <b>{free < 0 ? `${-free} more sold than you have` : `${free} free`}</b>
                  </div>
                  {n.types.map(t => {
                    const others = n.types.filter(o => o.id !== t.id && o.free > 0);
                    return (
                      <div key={t.id} className="bg-white border border-slate-200">
                        <div className="flex flex-wrap justify-between items-center gap-2 px-3 py-2 border-b border-slate-100">
                          <div className="font-black text-[#1A2B48]">{short(t.name)} <span className="text-xs font-semibold text-slate-500">({t.total} rooms, {t.booked} sold)</span></div>
                          <span className={`px-2 py-1 text-sm font-black ${freeStyle(t.free)}`}>{freeText(t.free)}</span>
                        </div>
                        {t.free < 0 && (
                          <div className="mx-3 mt-3 p-2 bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                            <b>Overbooked by {-t.free}.</b> {t.noRoomYet.length ? `Move ${-t.free} booking${t.free === -1 ? '' : 's'} below to a type with free rooms.` : 'All these guests already have room numbers. Use Move room on Front Desk.'}
                          </div>
                        )}
                        {!(n.date === today || t.rooms.some(r => r.state !== 'open')) ? (
                          <div className="px-3 pt-3 text-xs text-slate-500">Room numbers for this date are given at check-in. Go by the free count.</div>
                        ) : (
                        <div className="p-3 flex flex-wrap gap-2">
                          {t.rooms.map(r => (
                            <button key={r.number} type="button" onClick={() => r.booking && setRoomInfo({ number: r.number, type: t.name, ...r.booking })}
                              className={`w-20 py-1.5 text-center border text-sm font-bold ${r.state === 'booked' ? 'bg-rose-50 border-rose-200 text-rose-700' : r.state === 'repair' ? 'bg-slate-100 border-slate-300 text-slate-400' : 'bg-emerald-50 border-emerald-300 text-emerald-700'}`}>
                              {r.number}
                              <div className="text-[10px] font-medium truncate px-1">{r.booking ? r.booking.guest.split(' ')[0] : r.state === 'repair' ? 'repair' : t.noRoomYet.length ? 'not given' : 'empty'}</div>
                            </button>
                          ))}
                        </div>
                        )}
                        {t.noRoomYet.length > 0 && (
                          <div className="px-3 pb-3">
                            <div className="text-xs font-bold text-slate-600 mb-1">Sold, room number given at check-in ({t.noRoomYet.length}):</div>
                            <div className="divide-y divide-slate-100 border border-slate-100">
                              {t.noRoomYet.map(b => (
                                <div key={b.id} className="flex flex-wrap items-center gap-2 px-2 py-1.5 text-sm">
                                  <div className="flex-1 min-w-[160px]">
                                    <b>{b.guest}</b> <span className="text-xs text-slate-500">{b.source}{b.group ? ` · ${b.group}` : ''} · {fmt(b.checkIn, { day: 'numeric', month: 'short' })} → {fmt(b.checkOut, { day: 'numeric', month: 'short' })}</span>
                                  </div>
                                  {(t.free < 0 || others.length > 0) && (
                                    <div className="flex items-center gap-1">
                                      <select value={moveTo[b.id] || ''} onChange={e => setMoveTo({ ...moveTo, [b.id]: e.target.value })} className="border border-slate-300 text-xs px-2 py-1 bg-white">
                                        <option value="">Move to…</option>
                                        {n.types.filter(o => o.id !== t.id).map(o => <option key={o.id} value={o.id}>{short(o.name)} ({freeText(o.free)})</option>)}
                                      </select>
                                      <button disabled={moving === b.id} onClick={() => moveBooking(b, t.name)} className="text-xs font-bold bg-[#1A2B48] text-white px-3 py-1 disabled:opacity-50">{moving === b.id ? 'Moving…' : 'Move'}</button>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {t.blocked > 0 && <div className="px-3 pb-3 text-xs text-orange-700">{t.blocked} blocked in the Inventory Calendar</div>}
                      </div>
                    );
                  })}
                  <div className="text-[11px] text-slate-500">Green = empty room · Red = guest given this room (tap for details) · Grey = under repair today</div>
                </div>
              )}
            </div>
          );
        })}
        {!data && !err && <div className="p-6 text-sm text-slate-500">Loading…</div>}
      </div>

      {/* Check a stay */}
      <div className="bg-white border border-slate-200 p-4 space-y-3">
        <div className="font-black text-[#1A2B48]">Check a stay (more than one night)</div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-bold text-slate-500">Check-in<input type="date" value={stay.in} onChange={e => setStay({ ...stay, in: e.target.value })} className="block border border-slate-300 px-3 py-2 text-sm mt-1" /></label>
          <label className="text-xs font-bold text-slate-500">Check-out<input type="date" value={stay.out} min={stay.in || undefined} onChange={e => setStay({ ...stay, out: e.target.value })} className="block border border-slate-300 px-3 py-2 text-sm mt-1" /></label>
          <button onClick={checkStay} className="bg-[#1A2B48] text-white px-5 py-2 text-sm font-bold">Check</button>
        </div>
        {stayResult && (
          <div className="text-sm">
            <div className="mb-2">
              {fmt(stayResult.in, { day: 'numeric', month: 'short' })} → {fmt(stayResult.out, { day: 'numeric', month: 'short' })} ({stayResult.nights} night{stayResult.nights === 1 ? '' : 's'}):{' '}
              <span className={`px-2 py-1 font-black ${freeStyle(stayResult.totalFree)}`}>{stayResult.totalFree} rooms free</span> for every night
            </div>
            <div className="flex flex-wrap gap-2">
              {stayResult.types.map(t => <span key={t.name} className={`text-xs px-2 py-1 font-semibold ${freeStyle(t.free)}`}>{short(t.name)}: {t.free} free</span>)}
            </div>
          </div>
        )}
      </div>

      {roomInfo && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" onClick={() => setRoomInfo(null)}>
          <div className="bg-white w-full max-w-sm shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center p-4 bg-[#1A2B48] text-white">
              <div className="font-black">Room {roomInfo.number} · {short(roomInfo.type)}</div>
              <button onClick={() => setRoomInfo(null)} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="p-4 text-sm space-y-1">
              <div className="text-lg font-bold">{roomInfo.guest}</div>
              {roomInfo.phone && <div><a className="text-blue-700 underline" href={`tel:${roomInfo.phone}`}>{roomInfo.phone}</a></div>}
              <div>{fmt(roomInfo.checkIn, { day: 'numeric', month: 'short' })} → {fmt(roomInfo.checkOut, { day: 'numeric', month: 'short' })} · {roomInfo.status}</div>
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
