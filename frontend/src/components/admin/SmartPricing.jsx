import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import config from '../../config';
import { RefreshCw, ChevronLeft, ChevronRight, Search, Settings2, X } from 'lucide-react';
import { socket } from '@/lib/socket';

// Smart pricing: the website price per room type and night, following the lowest price the booking
// platforms show for the hotel on quiet nights, and holding the standard rate on busy ones.
const API = `${config.API_URL}/api/pricing`;
const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const rs = (n) => `₹${Math.round(Number(n || 0)).toLocaleString('en-IN')}`;
const when = (d) => d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
const dayLabel = (ymd) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

const RULE = {
  beat: { cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', word: 'Below platforms' },
  floor: { cls: 'bg-slate-100 text-slate-700 border-slate-300', word: 'Floor price' },
  busy: { cls: 'bg-amber-50 text-amber-800 border-amber-200', word: 'Busy night' },
  standard: { cls: 'bg-white text-slate-700 border-slate-200', word: 'Standard rate' },
  manual: { cls: 'bg-sky-50 text-sky-800 border-sky-300', word: 'Set by hand' },
};
const VIA = { platforms: 'read from platforms', calendar: 'Google price calendar', manual: 'typed by hand' };

const input = 'border border-slate-300 px-2 py-1.5 text-sm w-full focus:outline-none focus:border-[#BFA37E]';
const btn = 'px-3 py-1.5 text-xs font-bold uppercase tracking-wider disabled:opacity-50';

const SmartPricing = ({ isSuperAdmin }) => {
  const [from, setFrom] = useState(istToday());
  const [board, setBoard] = useState(null);
  const [status, setStatus] = useState(null);
  const [rules, setRules] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [showSetup, setShowSetup] = useState(false);
  const [key, setKey] = useState('');
  const [q, setQ] = useState('Hotel Bhopal Inn Bhopal');
  const [found, setFound] = useState(null);
  const [openNight, setOpenNight] = useState('');
  const [edit, setEdit] = useState(null); // { roomId, from, to, price }
  const [market, setMarket] = useState(null); // { from, to, price, source }

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const [b, s] = await Promise.all([axios.get(`${API}/board?from=${from}&days=14`), axios.get(`${API}/status`)]);
      setBoard(b.data); setStatus(s.data);
      setRules(r => r || {
        enabled: s.data.enabled, beatBy: s.data.beatBy, busyAt: s.data.busyAt, mrpMarkup: s.data.mrpMarkup, detailDays: s.data.detailDays, calendarDays: s.data.calendarDays,
        floors: Object.fromEntries(s.data.rooms.map(x => [x._id, x.floorSet ? x.floor : ''])),
      });
      if (isSuperAdmin && (!s.data.keyIn || !s.data.propertyToken)) setShowSetup(true);
    } catch (e) { setErr(e.response?.data?.message || 'Could not load prices'); }
    finally { setLoading(false); }
  }, [from, isSuperAdmin]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const refresh = () => load();
    socket.on('pricing_updated', refresh);
    socket.on('booking_updated', refresh);
    return () => { socket.off('pricing_updated', refresh); socket.off('booking_updated', refresh); };
  }, [load]);

  const act = async (name, fn, okMsg) => {
    setBusy(name); setErr(''); setMsg('');
    try { const r = await fn(); setMsg(typeof okMsg === 'function' ? okMsg(r) : okMsg || ''); await load(); return r; }
    catch (e) { setErr(e.response?.data?.message || 'Something went wrong'); }
    finally { setBusy(''); }
  };

  const saveRules = () => act('rules', () => axios.put(`${API}/settings`, {
    ...rules,
    floors: Object.entries(rules.floors).filter(([, v]) => Number(v) > 0).map(([roomCategory, price]) => ({ roomCategory, price: Number(price) })),
  }), 'Rules saved. Website prices follow them straight away.');

  const toggle = () => act('rules', () => axios.put(`${API}/settings`, { enabled: !status.enabled }), status.enabled ? 'Smart pricing is off. The website shows standard rates.' : 'Smart pricing is on.')
    .then(() => setRules(r => r && { ...r, enabled: !status.enabled }));

  const saveKey = () => act('key', () => axios.post(`${API}/key`, { key: key.trim() }), r => {
    setKey('');
    const a = r?.data?.account;
    return `Key saved${a?.left != null ? `. ${a.left} searches left this month on the ${a.plan || 'SerpApi'} plan.` : '.'}`;
  });
  const findHotel = () => act('find', async () => { const r = await axios.get(`${API}/find-hotel`, { params: { q } }); setFound(r.data.results); return r; }, r => r?.data?.results?.length ? 'Pick your hotel below.' : 'No hotels found. Try the name with the area, e.g. "Hotel Bhopal Inn MP Nagar".');
  const pick = (h) => act('pick', () => axios.post(`${API}/listing`, { token: h.token, name: h.name }), `Listing saved: ${h.name}.`).then(() => setFound(null));
  const runNow = () => act('run', () => axios.post(`${API}/run`), r => r?.data?.message || 'Done.');

  const saveOverride = (clear) => act('edit', () => axios.post(`${API}/override`, { roomCategory: edit.roomId, from: edit.from, to: edit.to || edit.from, price: clear ? null : edit.price }),
    clear ? 'Back to the smart price.' : 'Price set by hand. It stays until you clear it.').then(() => setEdit(null));
  const saveMarket = () => act('market', () => axios.post(`${API}/market`, market), 'Platform price saved. Website prices updated.').then(() => setMarket(null));

  const roomTitle = (id) => board?.rooms.find(r => String(r._id) === String(id))?.title || '';
  const searchesPerMonth = rules ? 30 * ((Number(rules.detailDays) || 0) + ((Number(rules.calendarDays) || 0) > (Number(rules.detailDays) || 0) ? 1 : 0)) : 0;
  const last = status?.lastRun;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-serif text-slate-800">Smart Pricing</h2>
          <p className="text-sm text-slate-500 max-w-2xl">On quiet nights the website price goes {status ? rs(status.beatBy) : '₹100'} below the lowest price on MakeMyTrip, Goibibo, Booking.com, Agoda and other sites. On busy nights ({status?.busyAt ?? 60}% booked or more) it keeps the standard rate. A price you set by hand always wins.</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          {status && (
            <span className={`px-2 py-1 text-xs font-bold uppercase tracking-wider ${status.enabled ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'}`}>{status.enabled ? 'On' : 'Off'}</span>
          )}
          {isSuperAdmin && status && (
            <>
              <button onClick={toggle} disabled={!!busy} className={`${btn} border border-slate-300 bg-white`}>{status.enabled ? 'Turn off' : 'Turn on'}</button>
              <button onClick={runNow} disabled={!!busy || !status.keyIn || !status.propertyToken} className={`${btn} bg-[#BFA37E] text-white flex items-center gap-1`}>
                <RefreshCw size={14} className={busy === 'run' ? 'animate-spin' : ''} /> Check platform prices now
              </button>
              <button onClick={() => setShowSetup(v => !v)} className={`${btn} border border-slate-300 bg-white flex items-center gap-1`}><Settings2 size={14} /> Setup & rules</button>
            </>
          )}
        </div>
      </div>

      {last?.at && (
        <div className={`text-xs px-3 py-2 border ${last.ok ? 'border-slate-200 bg-slate-50 text-slate-600' : 'border-rose-300 bg-rose-50 text-rose-800'}`}>
          Last platform check {when(last.at)}: {last.message}{status?.keyIn ? ' Checks run every day at 6 AM.' : ''}
        </div>
      )}
      {err && <div className="text-sm px-3 py-2 border border-rose-300 bg-rose-50 text-rose-800">{err}</div>}
      {msg && <div className="text-sm px-3 py-2 border border-emerald-300 bg-emerald-50 text-emerald-800">{msg}</div>}

      {isSuperAdmin && showSetup && status && rules && (
        <div className="border border-slate-200 bg-white p-4 space-y-5">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">1. Connect price reading (SerpApi)</h3>
            <p className="text-xs text-slate-500 mb-2">Platform prices are read from Google Hotels' price comparison through SerpApi (serpapi.com). Make an account there and paste the API key from your dashboard. The daily check uses about {searchesPerMonth} searches a month with the settings below.</p>
            {status.keyIn ? (
              <div className="flex items-center gap-3 text-sm">
                <span className="text-emerald-700 font-semibold">Connected{status.keyIn === 'server' ? ' (key set on the server)' : ''}</span>
                {status.keyIn === 'admin' && <button className={`${btn} border border-slate-300`} disabled={!!busy} onClick={() => window.confirm('Remove the SerpApi key? Prices stop updating from platforms.') && act('key', () => axios.delete(`${API}/key`), 'Key removed.')}>Remove key</button>}
              </div>
            ) : (
              <div className="flex gap-2 max-w-xl">
                <input className={input} type="password" placeholder="SerpApi API key" value={key} onChange={e => setKey(e.target.value)} autoComplete="off" />
                <button className={`${btn} bg-slate-800 text-white`} disabled={!!busy || !key.trim()} onClick={saveKey}>Save</button>
              </div>
            )}
          </div>

          <div>
            <h3 className="font-bold text-slate-800 text-sm">2. Your hotel on Google</h3>
            {status.propertyToken && <p className="text-sm text-emerald-700 mb-2">Using: {status.propertyName || 'saved listing'}</p>}
            <div className="flex gap-2 max-w-xl">
              <input className={input} value={q} onChange={e => setQ(e.target.value)} />
              <button className={`${btn} bg-slate-800 text-white flex items-center gap-1`} disabled={!!busy || !status.keyIn} onClick={findHotel}><Search size={14} /> Find</button>
            </div>
            {found && (
              <div className="mt-2 border border-slate-200 divide-y max-w-xl">
                {found.map(h => (
                  <button key={h.token} onClick={() => pick(h)} className="w-full text-left px-3 py-2 hover:bg-slate-50">
                    <div className="text-sm font-semibold text-slate-800">{h.name}{h.price ? <span className="font-normal text-slate-500"> · from {rs(h.price)}</span> : null}</div>
                    <div className="text-xs text-slate-500 truncate">{h.address}{h.rating ? ` · ${h.rating}★` : ''}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="font-bold text-slate-800 text-sm mb-2">3. Rules</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-w-3xl">
              <label className="text-xs text-slate-600">Beat the lowest platform price by (₹)
                <input className={input} type="number" min="0" value={rules.beatBy} onChange={e => setRules({ ...rules, beatBy: e.target.value })} />
              </label>
              <label className="text-xs text-slate-600">Busy night from (% booked)
                <input className={input} type="number" min="1" max="100" value={rules.busyAt} onChange={e => setRules({ ...rules, busyAt: e.target.value })} />
              </label>
              <label className="text-xs text-slate-600">Crossed-out MRP, % above the price (0 hides it)
                <input className={input} type="number" min="0" max="200" value={rules.mrpMarkup} onChange={e => setRules({ ...rules, mrpMarkup: e.target.value })} />
              </label>
              <label className="text-xs text-slate-600">Read each platform for the next (nights)
                <input className={input} type="number" min="0" max="60" value={rules.detailDays} onChange={e => setRules({ ...rules, detailDays: e.target.value })} />
              </label>
              <label className="text-xs text-slate-600">Google price calendar up to (days ahead)
                <input className={input} type="number" min="0" max="365" value={rules.calendarDays} onChange={e => setRules({ ...rules, calendarDays: e.target.value })} />
              </label>
            </div>
            <p className="text-xs text-slate-500 mt-3 mb-1">Never sell below (per night, taxes included). Left empty, the floor is 70% of the standard rate.</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-w-3xl">
              {status.rooms.map(r => (
                <label key={r._id} className="text-xs text-slate-600">{r.title} <span className="text-slate-400">(standard {rs(r.standard)})</span>
                  <input className={input} type="number" min="0" placeholder={String(Math.round(r.standard * 0.7))} value={rules.floors[r._id] ?? ''} onChange={e => setRules({ ...rules, floors: { ...rules.floors, [r._id]: e.target.value } })} />
                </label>
              ))}
            </div>
            <button className={`${btn} bg-[#BFA37E] text-white mt-3`} disabled={!!busy} onClick={saveRules}>Save rules</button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button className={`${btn} border border-slate-300 bg-white`} disabled={from <= istToday()} onClick={() => setFrom(f => (addDays(f, -14) < istToday() ? istToday() : addDays(f, -14)))}><ChevronLeft size={14} /></button>
          <input type="date" className="border border-slate-300 px-2 py-1 text-sm" min={istToday()} value={from} onChange={e => e.target.value && setFrom(e.target.value)} />
          <button className={`${btn} border border-slate-300 bg-white`} onClick={() => setFrom(f => addDays(f, 14))}><ChevronRight size={14} /></button>
          {loading && <RefreshCw size={14} className="animate-spin text-slate-400" />}
        </div>
        <div className="flex gap-2">
          <button className={`${btn} border border-slate-300 bg-white`} onClick={() => setMarket({ from, to: from, price: '', source: '' })}>Enter a platform price</button>
          <button className={`${btn} border border-slate-300 bg-white`} onClick={() => setEdit({ roomId: board?.rooms[0]?._id, from, to: from, price: '' })}>Set a price by hand</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-[11px]">
        {Object.entries(RULE).map(([k, v]) => <span key={k} className={`border px-2 py-0.5 ${v.cls}`}>{v.word}</span>)}
      </div>

      {board && (
        <div className="overflow-x-auto border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="text-left px-3 py-2">Night</th>
                <th className="text-left px-3 py-2">Booked</th>
                <th className="text-left px-3 py-2">Lowest on platforms</th>
                {board.rooms.map(r => <th key={r._id} className="text-left px-3 py-2 whitespace-nowrap">{r.title}<div className="normal-case font-normal tracking-normal">standard {rs(r.standard)}</div></th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {board.nights.map(n => (
                <React.Fragment key={n.date}>
                  <tr className="align-top">
                    <td className="px-3 py-2 whitespace-nowrap font-semibold text-slate-700">{dayLabel(n.date)}</td>
                    <td className="px-3 py-2"><span className={n.occupancy >= (status?.busyAt ?? 60) ? 'text-amber-700 font-semibold' : 'text-slate-600'}>{n.occupancy}%</span></td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {n.market ? (
                        <button className="text-left" onClick={() => setOpenNight(o => (o === n.date ? '' : n.date))}>
                          <span className="font-semibold text-slate-800">{rs(n.market.lowest)}</span>
                          <span className="text-xs text-slate-500"> {n.market.source}</span>
                          <div className="text-[11px] text-slate-400">{VIA[n.market.via]} · {when(n.market.at)}</div>
                        </button>
                      ) : <span className="text-xs text-slate-400">Not read yet</span>}
                    </td>
                    {n.cells.map(c => {
                      const r = RULE[c.rule] || RULE.standard;
                      return (
                        <td key={c.roomId} className="px-3 py-2">
                          <button title={c.reason} onClick={() => setEdit({ roomId: c.roomId, from: n.date, to: n.date, price: c.price, wasManual: c.source === 'manual' })}
                            className={`border px-2 py-1 text-left w-full min-w-[110px] ${r.cls} ${c.closed || c.free <= 0 ? 'opacity-50' : ''}`}>
                            <div className="font-semibold">{rs(c.price)}</div>
                            <div className="text-[11px] leading-tight">{c.closed ? 'Closed' : c.free <= 0 ? 'Sold out' : r.word}</div>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                  {openNight === n.date && n.market && (
                    <tr className="bg-slate-50">
                      <td colSpan={3 + board.rooms.length} className="px-3 py-2 text-xs text-slate-600">
                        {n.market.sources.length ? n.market.sources.map(s => <span key={s.name} className="inline-block mr-4">{s.name}: <b>{rs(s.price)}</b></span>) : <span>{n.market.source}: <b>{rs(n.market.lowest)}</b></span>}
                        <span className="text-slate-400"> · one night, 2 adults, taxes included, cheapest room</span>
                        <button className="ml-3 underline text-rose-700" onClick={() => window.confirm(`Remove the platform price for ${dayLabel(n.date)}?`) && act('market', () => axios.delete(`${API}/market/${n.date}`), 'Platform price removed.')}>Remove</button>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-slate-500">Google shows the price of the hotel's cheapest room, so the other room types keep their usual difference above it. Prices end in 9 and include taxes, the same as the website.</p>

      {edit && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setEdit(null)}>
          <div className="bg-white w-full max-w-md p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center"><h3 className="font-bold text-slate-800">Set the website price by hand</h3><button onClick={() => setEdit(null)}><X size={18} /></button></div>
            <label className="text-xs text-slate-600 block">Room type
              <select className={input} value={edit.roomId} onChange={e => setEdit({ ...edit, roomId: e.target.value })}>
                {board.rooms.map(r => <option key={r._id} value={r._id}>{r.title}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-600">From<input type="date" className={input} min={istToday()} value={edit.from} onChange={e => setEdit({ ...edit, from: e.target.value, to: edit.to < e.target.value ? e.target.value : edit.to })} /></label>
              <label className="text-xs text-slate-600">To<input type="date" className={input} min={edit.from} value={edit.to} onChange={e => setEdit({ ...edit, to: e.target.value })} /></label>
            </div>
            <label className="text-xs text-slate-600 block">Price per night (₹, taxes included)
              <input type="number" className={input} value={edit.price} onChange={e => setEdit({ ...edit, price: e.target.value })} />
            </label>
            <p className="text-xs text-slate-500">A price set by hand stays for {roomTitle(edit.roomId)} on these nights until you clear it, whatever the platforms do.</p>
            <div className="flex gap-2 justify-end">
              <button className={`${btn} border border-slate-300`} disabled={!!busy} onClick={() => saveOverride(true)}>Clear, use smart price</button>
              <button className={`${btn} bg-[#BFA37E] text-white`} disabled={!!busy || !(Number(edit.price) > 0)} onClick={() => saveOverride(false)}>Save price</button>
            </div>
          </div>
        </div>
      )}

      {market && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setMarket(null)}>
          <div className="bg-white w-full max-w-md p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center"><h3 className="font-bold text-slate-800">Enter the lowest platform price</h3><button onClick={() => setMarket(null)}><X size={18} /></button></div>
            <p className="text-xs text-slate-500">For nights the daily check could not read, or to correct it. Use the cheapest price you see for the hotel's cheapest room, one night, 2 adults, taxes included. The next daily check replaces it.</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-600">From<input type="date" className={input} min={istToday()} value={market.from} onChange={e => setMarket({ ...market, from: e.target.value, to: market.to < e.target.value ? e.target.value : market.to })} /></label>
              <label className="text-xs text-slate-600">To<input type="date" className={input} min={market.from} value={market.to} onChange={e => setMarket({ ...market, to: e.target.value })} /></label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-600">Price (₹)<input type="number" className={input} value={market.price} onChange={e => setMarket({ ...market, price: e.target.value })} /></label>
              <label className="text-xs text-slate-600">Seen on<input className={input} placeholder="MakeMyTrip" value={market.source} onChange={e => setMarket({ ...market, source: e.target.value })} /></label>
            </div>
            <div className="flex justify-end"><button className={`${btn} bg-[#BFA37E] text-white`} disabled={!!busy || !(Number(market.price) > 0)} onClick={saveMarket}>Save</button></div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SmartPricing;
