import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Clock, ShieldCheck } from 'lucide-react';
import config from '../../config';
import { dayText, timeText } from '../../lib/useStaffAccess';

const API = `${config.API_URL}/api/staff-access`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const field = 'w-full border border-slate-300 rounded p-2.5 text-sm font-semibold bg-white focus:outline-none focus:border-[#1A2B48]';
const label = 'block text-[11px] font-bold text-slate-500 mb-1';

// Owner only: open or stop temporary staff access, and see every change made during it
const StaffAccessPanel = () => {
  const [access, setAccess] = useState(null);
  const [changes, setChanges] = useState([]);
  const [form, setForm] = useState({ fromDay: '', toDay: '', hours: '48' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [a, c] = await Promise.all([axios.get(API), axios.get(`${API}/changes`)]);
      setAccess(a.data); setChanges(c.data); setError('');
    } catch (e) { setError(e.response?.data?.message || 'Could not load staff access.'); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const act = async (fn) => {
    setBusy(true); setError('');
    try { await fn(); await load(); } catch (e) { setError(e.response?.data?.message || 'That did not work. Please try again.'); } finally { setBusy(false); }
  };
  const start = (e) => { e.preventDefault(); act(() => axios.post(API, { ...form, hours: Number(form.hours) })); };
  const stop = () => { if (window.confirm('Stop staff access now? They can then change only the last 2 days again.')) act(() => axios.post(`${API}/stop`)); };

  return (
    <section className="bg-white p-4 sm:p-6 rounded-sm border border-slate-200 shadow-xs space-y-4" aria-label="Temporary staff access">
      <div>
        <h2 className="text-lg font-black text-[#1A2B48] flex items-center gap-2"><Clock size={18} /> Temporary staff access</h2>
        <p className="text-xs text-slate-500 mt-1">Lets Staff Admin correct old bookings, payments and expenses for the dates you choose. It ends by itself. Staff still can’t delete a booking or change a cash handover.</p>
      </div>
      {error && <p role="alert" className="text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded p-3">{error}</p>}

      {access?.active && (
        <div className="bg-emerald-50 border border-emerald-300 rounded p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-emerald-900"><b>Open until {timeText(access.endsAt)}</b><br />Staff can change {dayText(access.fromDay)} to {dayText(access.toDay)}.</p>
          <button type="button" disabled={busy} onClick={stop} className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white px-4 py-2.5 rounded text-xs font-black uppercase">Stop access now</button>
        </div>
      )}
      {access && !access.active && (
        <form onSubmit={start} className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
          <div><label className={label} htmlFor="sa-from">First date</label><input id="sa-from" type="date" required max={today()} value={form.fromDay} onChange={e => setForm({ ...form, fromDay: e.target.value })} className={field} /></div>
          <div><label className={label} htmlFor="sa-to">Last date</label><input id="sa-to" type="date" required max={today()} value={form.toDay} onChange={e => setForm({ ...form, toDay: e.target.value })} className={field} /></div>
          <div><label className={label} htmlFor="sa-hours">Open for</label>
            <select id="sa-hours" value={form.hours} onChange={e => setForm({ ...form, hours: e.target.value })} className={field}>
              <option value="6">6 hours</option><option value="24">1 day</option><option value="48">2 days</option><option value="72">3 days</option><option value="168">7 days</option>
            </select></div>
          <button type="submit" disabled={busy} className="bg-[#1A2B48] hover:bg-black disabled:opacity-50 text-white px-4 py-3 rounded text-xs font-black uppercase">Give access</button>
        </form>
      )}

      <div>
        <h3 className="text-sm font-black text-[#1A2B48] flex items-center gap-2"><ShieldCheck size={15} /> Changes made by staff ({changes.length}{changes.length === 500 ? '+' : ''})</h3>
        {changes.length === 0 ? <p className="text-sm text-slate-500 mt-2">No changes yet.</p> : (
          <ul className="mt-2 divide-y divide-slate-100 border border-slate-200 rounded max-h-96 overflow-y-auto">
            {changes.map(c => (
              <li key={c._id} className="px-3 py-2.5 text-sm">
                <p className="font-bold text-slate-800">{c.action}: {c.subject || '-'}{c.day ? <span className="font-semibold text-slate-500"> · for {dayText(c.day)}</span> : null}</p>
                <p className="text-slate-700 break-words">{c.details}</p>
                <p className="text-[11px] text-slate-500">{timeText(c.at)} · {c.by}{c.email ? ` (${c.email})` : ''}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default StaffAccessPanel;
