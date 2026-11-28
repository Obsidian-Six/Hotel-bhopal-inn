import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import config from '../../config';
import { X, ArrowRightLeft } from 'lucide-react';

// Move a guest to another room. Reason + what happened are required; rate stays the same unless staff change it.
const API = config.API_URL;
const inr = n => '₹' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN');
const REASONS = [
  ['Room not clean', 'Dirty'], ['AC / fan problem', 'Maintenance'], ['Washroom / water problem', 'Maintenance'],
  ['Hot water / geyser problem', 'Maintenance'], ['Noise / disturbance', 'Dirty'], ['Bed / linen issue', 'Dirty'],
  ['Guest asked to change', 'Dirty'], ['Upgrade', 'Dirty'], ['Other', 'Dirty']
];
const dayKey = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const RoomMove = ({ booking, onClose, onDone }) => {
  const [units, setUnits] = useState([]);
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [oldStatus, setOldStatus] = useState('Dirty');
  const [rateMode, setRateMode] = useState('same');
  const [newRate, setNewRate] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const inHouse = booking.status === 'Checked-In';
  const oldRate = Number(booking.financials?.roomTariff) || 0;

  useEffect(() => { axios.get(`${API}/api/inventory/units`).then(r => setUnits(Array.isArray(r.data) ? r.data : [])).catch(() => setUnits([])); }, []);

  const free = useMemo(() => units
    .filter(u => !/test/i.test(u.roomNumber) && String(u._id) !== String(booking.roomUnit?._id) && u.status === 'Available')
    .sort((a, b) => String(a.roomNumber).localeCompare(String(b.roomNumber), undefined, { numeric: true })), [units, booking]);
  const byType = useMemo(() => {
    const g = {}; free.forEach(u => { const t = u.category?.title || 'Other'; (g[t] = g[t] || []).push(u); }); return g;
  }, [free]);

  const nightsLeft = (() => {
    const from = Math.max(new Date(dayKey(new Date()) + 'T00:00:00Z'), new Date(dayKey(booking.checkInDate) + 'T00:00:00Z'));
    return Math.max(0, Math.round((new Date(dayKey(booking.checkOutDate) + 'T00:00:00Z') - from) / 86400000));
  })();
  const rooms = Math.max(1, Number(booking.numberOfRooms) || 1);
  const diff = rateMode === 'new' && Number(newRate) > 0 ? (Number(newRate) - oldRate) * nightsLeft * rooms : 0;

  const pickTarget = u => {
    setTarget(u);
    if (rateMode === 'new' || !newRate) setNewRate((u.category?.details?.startingPrice || u.category?.startingPrice) ? String(u.category?.details?.startingPrice || u.category?.startingPrice) : String(oldRate || ''));
  };
  const pickReason = (r, st) => { setReason(r); setOldStatus(st); };

  const submit = async () => {
    setErr('');
    if (!target) return setErr('Pick the new room.');
    if (!reason) return setErr('Choose the reason.');
    if (details.trim().length < 3) return setErr('Write what the issue was.');
    if (rateMode === 'new' && !(Number(newRate) > 0)) return setErr('Enter the new rate per night.');
    setBusy(true);
    try {
      const r = await axios.post(`${API}/api/bookings/${booking._id}/change-room`, {
        roomUnitId: target._id, reason, details: details.trim(), rateMode, newRate: Number(newRate), oldRoomStatus: oldStatus
      });
      onDone(r.data);
    } catch (e) {
      setErr(e.response?.data?.message || 'Could not change the room.');
    } finally { setBusy(false); }
  };

  const chip = on => `px-3 py-2 rounded-lg text-sm font-bold border-2 ${on ? 'bg-[#1A2B48] text-white border-[#1A2B48]' : 'bg-white text-slate-700 border-slate-200'}`;

  return (
    <div className="fixed inset-0 z-[160] bg-black/60 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-2xl max-h-[94vh] flex flex-col rounded-t-xl sm:rounded-xl shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="p-4 border-b flex items-start justify-between">
          <div>
            <h3 className="text-lg font-black text-[#1A2B48] flex items-center gap-2"><ArrowRightLeft size={18} />Move room</h3>
            <p className="text-sm text-slate-500">{booking.guestDetails?.firstName} {booking.guestDetails?.lastName} · now in room <b>{booking.roomUnit?.roomNumber || '—'}</b> ({booking.roomCategory?.title})</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1"><X /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          <div>
            <p className="text-[11px] font-black uppercase text-slate-500 mb-2">1. New room (clean & available)</p>
            {!free.length ? <p className="text-sm text-rose-600 font-semibold">No clean available room right now. Mark a room clean in Housekeeping first.</p> :
              Object.entries(byType).map(([t, us]) => (
                <div key={t} className="mb-2">
                  <p className="text-xs font-bold text-slate-500 mb-1">{t}</p>
                  <div className="flex flex-wrap gap-2">{us.map(u => <button key={u._id} type="button" className={chip(target && target._id === u._id)} onClick={() => pickTarget(u)}>{u.roomNumber}</button>)}</div>
                </div>
              ))}
          </div>

          <div>
            <p className="text-[11px] font-black uppercase text-slate-500 mb-2">2. Why is the guest moving?</p>
            <div className="flex flex-wrap gap-2">{REASONS.map(([r, st]) => <button key={r} type="button" className={chip(reason === r)} onClick={() => pickReason(r, st)}>{r}</button>)}</div>
            <textarea value={details} onChange={e => setDetails(e.target.value)} rows={2} placeholder="What exactly was the issue? e.g. AC not cooling, bathroom tap leaking"
              className="w-full border-2 border-slate-200 rounded-lg p-3 text-sm mt-3 focus:outline-none focus:border-[#1A2B48]" />
          </div>

          {inHouse && (
            <div>
              <p className="text-[11px] font-black uppercase text-slate-500 mb-2">3. Old room {booking.roomUnit?.roomNumber} becomes</p>
              <div className="flex gap-2">
                <button type="button" className={chip(oldStatus === 'Dirty')} onClick={() => setOldStatus('Dirty')}>Dirty (needs cleaning)</button>
                <button type="button" className={chip(oldStatus === 'Maintenance')} onClick={() => setOldStatus('Maintenance')}>Maintenance (needs repair)</button>
              </div>
            </div>
          )}

          <div>
            <p className="text-[11px] font-black uppercase text-slate-500 mb-2">{inHouse ? '4' : '3'}. Room rate</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chip(rateMode === 'same')} onClick={() => setRateMode('same')}>Keep same rate ({inr(oldRate)}/night)</button>
              <button type="button" className={chip(rateMode === 'new')} onClick={() => setRateMode('new')}>Change rate from today</button>
            </div>
            {rateMode === 'new' && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input value={newRate} onChange={e => setNewRate(e.target.value)} inputMode="decimal" placeholder="New rate per night" className="w-40 border-2 border-slate-200 rounded-lg p-2.5 text-sm" />
                <span className="text-sm text-slate-600">{nightsLeft} night(s) left{rooms > 1 ? ` × ${rooms} rooms` : ''} → bill <b className={diff > 0 ? 'text-rose-600' : 'text-emerald-700'}>{diff >= 0 ? '+' : ''}{inr(diff)}</b></span>
              </div>
            )}
          </div>
          {err && <p className="text-sm font-bold text-rose-600">{err}</p>}
        </div>

        <div className="border-t p-3">
          <button disabled={busy} onClick={submit} className="w-full bg-[#1A2B48] text-white py-4 rounded-lg font-black uppercase text-sm disabled:opacity-50">
            {busy ? 'Moving…' : target ? `Move to room ${target.roomNumber}` : 'Move room'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default RoomMove;
