import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import config from '../../config';
import { socket } from '@/lib/socket';
import { BellRing, X, Check, Ban, Printer, QrCode, RefreshCw, Globe } from 'lucide-react';
import { printKOT, foodOrdersOf } from './FoodBill';
import { HOTEL } from '@/site/hotel';

// Room service orders that guests place from the website menu or the QR code in their room.
// New orders wait here; Accept puts them on the guest's room bill as a Food Bill with a KOT
// (same as an order typed in at the desk), Reject tells the guest to call reception.
const API = config.API_URL;
const inr = n => '₹' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN');
const ago = d => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  return new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const REASONS = ['Item not available', 'Kitchen is closed now', 'Guest cancelled', 'Could not confirm with guest'];
const menuUrl = room => `${HOTEL.url}/menu${room ? `?room=${encodeURIComponent(room)}` : ''}`;

// A short two-note chime so the desk hears a new order.
const chime = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.start(t); o.stop(t + 0.4);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* no sound available */ }
};

// Printable sheet of QR codes: one per room plus one general menu card. A4, 6 per page.
export const printRoomQRs = async (rooms) => {
  const w = window.open('', '_blank', 'width=900,height=900');
  if (!w) { alert('Please allow pop-ups to print the QR codes.'); return; }
  w.document.write('<p style="font-family:Arial;padding:20px">Making QR codes…</p>');
  const list = [...rooms.map(r => ({ room: r })), { room: '' }];
  const cards = await Promise.all(list.map(async ({ room }) => {
    const img = await QRCode.toDataURL(menuUrl(room), { margin: 1, width: 520, errorCorrectionLevel: 'M', color: { dark: '#1B232B', light: '#ffffff' } });
    return `<div class="card">
      <p class="brand">${esc(HOTEL.name)}</p>
      <p class="big">${room ? `Order food to Room ${esc(room)}` : 'Order food online'}</p>
      <img src="${img}" alt="">
      <p class="how">Scan with your phone camera, pick your dishes, and we bring them to your room.</p>
      <p class="sm">${room ? 'Added to your room bill. Pay at checkout.' : 'Staying with us? Choose your room number when you order.'}</p>
      <p class="sm">Reception: ${esc(HOTEL.phoneLabel)}</p>
    </div>`;
  }));
  w.document.open();
  w.document.write(`<!DOCTYPE html><html><head><title>Room service QR codes</title><style>
    @page { size: A4; margin: 10mm; }
    body { font-family: Georgia, 'Times New Roman', serif; color:#1B232B; margin:0; }
    .grid { display:grid; grid-template-columns: 1fr 1fr; gap: 8mm; }
    .card { border:1px solid #cfc7ba; border-radius: 6mm; padding: 7mm 6mm; text-align:center; break-inside: avoid; height: 82mm; box-sizing: border-box; display:flex; flex-direction:column; align-items:center; justify-content:center; }
    .brand { font-size: 10pt; letter-spacing: .2em; text-transform: uppercase; margin:0 0 2mm; }
    .big { font-size: 15pt; margin:0 0 2mm; font-weight: bold; }
    img { width: 40mm; height: 40mm; }
    .how { font-family: Arial, sans-serif; font-size: 9pt; margin: 2mm 0 1mm; max-width: 70mm; }
    .sm { font-family: Arial, sans-serif; font-size: 8pt; margin: 0.5mm 0; color:#555; }
  </style></head><body><div class="grid">${cards.join('')}</div>
  <script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>`);
  w.document.close();
};

const RoomServiceOrders = ({ onBookingUpdated }) => {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('open'); // 'open' | 'today'
  const [orders, setOrders] = useState([]);
  const [newCount, setNewCount] = useState(0);
  const [unbilled, setUnbilled] = useState(0); // accepted, but not on a room bill yet
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [rejecting, setRejecting] = useState(null); // { id, reason }
  const [printKot, setPrintKot] = useState(true);
  const [msg, setMsg] = useState(null);
  const lastCount = useRef(null);

  const load = useCallback(async (v = view) => {
    setLoading(true);
    try {
      const r = await axios.get(`${API}/api/room-service/admin/orders`, { params: { view: v } });
      setOrders(r.data.orders || []);
      const n = r.data.newCount || 0;
      if (lastCount.current !== null && n > lastCount.current) chime();
      lastCount.current = n;
      setNewCount(n);
      setUnbilled(r.data.unbilledCount || 0);
    } catch { /* keep what we have */ } finally { setLoading(false); }
  }, [view]);

  useEffect(() => {
    load();
    const onUpdate = () => load();
    socket.on('room_service_updated', onUpdate);
    const t = setInterval(load, 60000); // in case the live connection drops
    return () => { socket.off('room_service_updated', onUpdate); clearInterval(t); };
  }, [load]);

  // step 'accept' = take a new order, 'bill' = put an accepted one on the room bill
  const send = async (o, step) => {
    const confirm = o.check === 'mismatch';
    if (confirm && !window.confirm(`The mobile number is not the one saved for ${o.inRoom} in Room ${o.roomNumber}.\n\nHave you confirmed this order with the guest?`)) return;
    setBusyId(o._id); setMsg(null);
    try {
      const r = await axios.post(`${API}/api/room-service/admin/orders/${o._id}/${step}`, { confirm });
      const { booking, kotNo, amount } = r.data;
      if (booking) {
        const kot = foodOrdersOf(booking).find(x => x.kotNo === kotNo);
        if (step === 'accept' && printKot && kot) printKOT(booking, kot);
        setMsg({ bad: false, t: `Room ${o.roomNumber}: ${kotNo} added to the room bill · ${inr(amount)}` });
        onBookingUpdated && onBookingUpdated(booking);
      } else {
        if (printKot) printKOT({ guestDetails: { firstName: o.guestName }, roomUnit: { roomNumber: o.roomNumber } }, { ...o, date: new Date(), staff: r.data.order?.handledBy });
        setMsg({ bad: false, t: `Room ${o.roomNumber}: accepted. Enter the check-in, then add it to the room bill here.` });
      }
      load();
    } catch (e) {
      setMsg({ bad: true, t: e.response?.data?.message || 'Could not save this order.' });
      load();
    } finally { setBusyId(''); }
  };

  const reject = async () => {
    if (!rejecting) return;
    setBusyId(rejecting.id); setMsg(null);
    try {
      await axios.post(`${API}/api/room-service/admin/orders/${rejecting.id}/reject`, { reason: rejecting.reason });
      setRejecting(null);
      load();
    } catch (e) {
      setMsg({ bad: true, t: e.response?.data?.message || 'Could not reject this order.' });
    } finally { setBusyId(''); }
  };

  const qrSheet = async () => {
    try {
      const r = await axios.get(`${API}/api/room-service/rooms`);
      await printRoomQRs(r.data.rooms || []);
    } catch { setMsg({ bad: true, t: 'Could not load the room list for QR codes.' }); }
  };

  const switchView = (v) => { setView(v); load(v); };

  return (
    <>
      <button
        onClick={() => { setOpen(true); load(); }}
        className={`relative px-5 py-2.5 rounded-sm text-[11px] font-black uppercase tracking-wider flex items-center gap-2 shadow-md transition-all hover:scale-[1.02] active:scale-95 border ${newCount ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700' : 'bg-white hover:bg-slate-50 text-[#1A2B48] border-slate-300'}`}
        title="Food orders guests placed from the website or room QR code"
      >
        <BellRing size={14} className={newCount ? 'animate-pulse' : ''} /> Room Service
        {newCount > 0 && <span className="ml-1 min-w-[20px] h-5 px-1.5 rounded-full bg-white text-emerald-700 text-[11px] font-black grid place-items-center">{newCount}</span>}
      </button>

      {unbilled > 0 && (
        <button onClick={() => { setOpen(true); switchView('open'); }} className="px-4 py-2.5 rounded-sm text-[11px] font-black uppercase tracking-wider bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300">
          {unbilled} food order{unbilled > 1 ? 's' : ''} not on a bill
        </button>
      )}

      {/* Reminder in the corner while orders are waiting and the inbox is closed */}
      {newCount > 0 && !open && (
        <button onClick={() => { setOpen(true); load(); }} className="fixed bottom-5 right-5 z-[140] flex items-center gap-3 bg-emerald-600 hover:bg-emerald-700 text-white pl-4 pr-5 py-3 rounded-lg shadow-2xl">
          <BellRing size={18} className="animate-bounce" />
          <span className="text-left"><span className="block text-sm font-black">{newCount} new room service order{newCount > 1 ? 's' : ''}</span><span className="block text-[11px] opacity-90">From guests on the website. Tap to open.</span></span>
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[150] bg-black/60 flex items-end sm:items-center justify-center sm:p-4" onClick={() => setOpen(false)}>
          <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-xl sm:rounded-xl shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <div>
                <h3 className="text-base font-black text-[#1A2B48] uppercase tracking-wide flex items-center gap-2"><BellRing size={18} className="text-emerald-600" /> Room Service Orders</h3>
                <p className="text-[11px] text-slate-500 font-semibold">Guests order from the website menu or the QR code in their room. Accept adds it to the room bill with a KOT.</p>
              </div>
              <button onClick={() => setOpen(false)} className="p-2 rounded hover:bg-slate-100" aria-label="Close"><X size={18} /></button>
            </div>

            <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-b bg-slate-50">
              <button onClick={() => switchView('open')} className={`px-3 py-1.5 rounded-sm text-[11px] font-black uppercase ${view === 'open' ? 'bg-[#1A2B48] text-white' : 'bg-white border text-slate-600'}`}>Waiting ({newCount + unbilled})</button>
              <button onClick={() => switchView('today')} className={`px-3 py-1.5 rounded-sm text-[11px] font-black uppercase ${view === 'today' ? 'bg-[#1A2B48] text-white' : 'bg-white border text-slate-600'}`}>All today</button>
              <button onClick={() => load()} className="p-1.5 rounded-sm bg-white border text-slate-600" title="Refresh"><RefreshCw size={13} className={loading ? 'animate-spin' : ''} /></button>
              <label className="ml-auto flex items-center gap-1.5 text-[11px] font-bold text-slate-600"><input type="checkbox" checked={printKot} onChange={e => setPrintKot(e.target.checked)} /> Print KOT on accept</label>
              <button onClick={qrSheet} className="px-3 py-1.5 rounded-sm text-[11px] font-black uppercase bg-amber-500 hover:bg-amber-600 text-slate-950 flex items-center gap-1.5"><QrCode size={13} /> Print room QR codes</button>
            </div>

            {msg && <div className={`mx-5 mt-3 px-3 py-2 rounded text-xs font-bold ${msg.bad ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>{msg.t}</div>}

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {!orders.length && (
                <div className="text-center py-12 text-slate-400">
                  <Globe size={28} className="mx-auto mb-2" />
                  <p className="text-sm font-bold">{view === 'open' ? 'No orders waiting.' : 'No room service orders today yet.'}</p>
                  <p className="text-xs mt-1">New orders appear here with a chime as soon as a guest places them.</p>
                </div>
              )}
              {orders.map(o => (
                <div key={o._id} className={`border rounded-lg p-4 ${o.status === 'New' ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-black text-[#1A2B48] leading-tight">Room {o.roomNumber}</p>
                      <p className="text-xs text-slate-600 font-semibold">{o.guestName || 'Guest'}{o.phone && <> · <a href={`tel:+91${o.phone}`} className="underline">{o.phone}</a></>} · {ago(o.createdAt)} · via {o.via}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-black text-[#1A2B48]">{inr(o.amount)}</p>
                      {o.status !== 'New' && (
                        <p className={`text-[11px] font-black uppercase ${o.status === 'Accepted' ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {o.status}{o.kotNo ? ` · ${o.kotNo}` : ''}{o.handledBy ? ` · ${o.handledBy}` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <table className="w-full mt-3 text-sm">
                    <tbody>
                      {(o.items || []).map((i, k) => (
                        <tr key={k} className="border-t border-slate-100">
                          <td className="py-1 w-8 font-black">{i.qty}×</td>
                          <td className="py-1">{i.name}</td>
                          <td className="py-1 text-right text-slate-500">{inr(i.qty * i.rate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {o.notes && <p className="mt-2 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded px-2 py-1.5"><b>Note:</b> {o.notes}</p>}
                  {o.status === 'Rejected' && o.rejectReason && <p className="mt-2 text-xs text-rose-700">Reason: {o.rejectReason}</p>}

                  {o.check === 'match' && <p className="mt-2 text-xs font-bold text-emerald-700">Mobile number matches the guest in this room.</p>}
                  {o.check === 'mismatch' && <p className="mt-2 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded px-2 py-1.5"><b>Check with the guest first.</b> Room {o.roomNumber} is checked in to {o.inRoom}, with a different mobile number.</p>}
                  {o.check === 'none' && <p className="mt-2 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded px-2 py-1.5"><b>No check-in entered for Room {o.roomNumber}.</b> {o.status === 'New' ? 'Call the guest to confirm. You can accept now and add it to the bill after the check-in is entered.' : 'Enter the check-in, then add this order to the bill.'}</p>}

                  {o.status === 'Accepted' && o.billed === false && (
                    <button disabled={busyId === o._id || o.check === 'none'} onClick={() => send(o, 'bill')} className="mt-3 w-full px-3 py-2.5 rounded-sm bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-[12px] font-black uppercase">
                      {busyId === o._id ? 'Saving…' : 'Add to room bill'}
                    </button>
                  )}

                  {o.status === 'New' && (rejecting && rejecting.id === o._id ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <select value={rejecting.reason} onChange={e => setRejecting({ ...rejecting, reason: e.target.value })} className="border rounded-sm px-2 py-1.5 text-xs font-semibold">
                        {REASONS.map(r => <option key={r}>{r}</option>)}
                      </select>
                      <button disabled={busyId === o._id} onClick={reject} className="px-3 py-1.5 rounded-sm bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black uppercase">Reject order</button>
                      <button onClick={() => setRejecting(null)} className="px-3 py-1.5 rounded-sm border text-[11px] font-black uppercase text-slate-600">Back</button>
                      <span className="text-[11px] text-slate-500">The guest sees this reason on their phone.</span>
                    </div>
                  ) : (
                    <div className="mt-3 flex gap-2">
                      <button disabled={busyId === o._id} onClick={() => send(o, 'accept')} className="flex-1 px-3 py-2.5 rounded-sm bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[12px] font-black uppercase flex items-center justify-center gap-1.5">
                        {printKot ? <Printer size={14} /> : <Check size={14} />} {busyId === o._id ? 'Saving…' : `Accept${printKot ? ' & print KOT' : ''}`}
                      </button>
                      <button disabled={busyId === o._id} onClick={() => setRejecting({ id: o._id, reason: REASONS[0] })} className="px-4 py-2.5 rounded-sm border border-rose-300 text-rose-700 hover:bg-rose-50 text-[12px] font-black uppercase flex items-center gap-1.5">
                        <Ban size={14} /> Reject
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default RoomServiceOrders;
