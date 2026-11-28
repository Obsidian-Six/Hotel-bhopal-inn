import React, { useEffect, useState } from 'react';
import axios from 'axios';
import config from '../../config';
import { Mail, CheckCircle2, AlertTriangle, RefreshCw, Lock } from 'lucide-react';

// Super Admin: link the hotel Gmail (App Password) so the software reads OTA booking and review emails.
const API = config.API_URL;
const fmt = d => d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : '—';

const BookingEmailLink = () => {
  const [st, setSt] = useState(null);
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = () => axios.get(`${API}/api/mail/link`).then(r => { setSt(r.data); if (r.data.email) setEmail(r.data.email); }).catch(() => setSt({ error: true }));
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, []);

  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await axios.put(`${API}/api/mail/link`, { email, appPassword: pass });
      setMsg({ ok: true, t: r.data.message }); setPass('');
      setTimeout(load, 4000);
    } catch (e) { setMsg({ ok: false, t: e.response?.data?.message || 'Could not link the email' }); }
    finally { setBusy(false); }
  };
  const syncNow = async () => {
    setBusy(true); setMsg(null);
    try { const r = await axios.post(`${API}/api/mail/sync-now`, {}); setMsg({ ok: !r.data.lastError, t: r.data.lastError ? r.data.lastError : `Checked. ${r.data.saved || 0} new OTA email(s).` }); load(); }
    catch (e) { setMsg({ ok: false, t: e.response?.data?.message || 'Check failed' }); }
    finally { setBusy(false); }
  };

  const [rm, setRm] = useState(null);
  const loadMap = () => axios.get(`${API}/api/mail/room-map`).then(r => setRm(r.data)).catch(() => {});
  useEffect(() => { loadMap(); }, []);
  const setMap = async (text, category) => {
    try { const r = await axios.put(`${API}/api/mail/room-map`, { text, category }); setMsg({ ok: true, t: `Saved. ${r.data.moved} upcoming booking(s) moved to this room type.` }); loadMap(); }
    catch (e) { setMsg({ ok: false, t: e.response?.data?.message || 'Could not save' }); }
  };
  const importNow = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await axios.post(`${API}/api/mail/process`, {});
      const t = Object.entries(r.data || {}).map(([k, v]) => `${v} ${k}`).join(' · ');
      setMsg({ ok: true, t: t ? `Done: ${t}` : 'Nothing new to import.' }); loadMap();
    } catch (e) { setMsg({ ok: false, t: e.response?.data?.message || 'Import failed' }); }
    finally { setBusy(false); }
  };

  const byPlatform = {};
  (st?.counts || []).forEach(c => { byPlatform[c.platform] = byPlatform[c.platform] || {}; byPlatform[c.platform][c.kind] = c.n; });
  const linked = st && st.enabled && st.hasPassword;

  return (
    <div className="max-w-3xl space-y-5">
      <div className="bg-white rounded-lg shadow p-5 sm:p-6">
        <h2 className="text-lg font-black text-[#1A2B48] uppercase flex items-center gap-2"><Mail size={20} />Booking Email</h2>
        <p className="text-sm text-slate-600 mt-1">The software reads this inbox every 3 minutes for MakeMyTrip, Booking.com, Agoda and Airbnb emails: new bookings, cancellations and reviews.</p>

        <div className={`mt-4 p-3 rounded-lg border-2 flex items-start gap-2 text-sm font-semibold ${linked && !st.lastError ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : st?.lastError ? 'bg-rose-50 border-rose-300 text-rose-800' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
          {linked && !st.lastError ? <CheckCircle2 size={18} className="shrink-0" /> : <AlertTriangle size={18} className="shrink-0" />}
          <div>
            {linked ? <>Linked to <b>{st.email}</b>. Last checked {fmt(st.lastCheckAt)}{st.lastOkAt ? ` · last success ${fmt(st.lastOkAt)}` : ''}.</> : 'Not linked yet.'}
            {st?.lastError && <div className="mt-1">Problem: {st.lastError}</div>}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 mt-4">
          <div>
            <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">Hotel Gmail address</label>
            <input value={email} onChange={e => setEmail(e.target.value)} placeholder="bhopalinn@gmail.com" className="w-full border-2 border-slate-200 rounded-lg p-3 text-sm focus:outline-none focus:border-[#1A2B48]" />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase text-slate-500 mb-1 flex items-center gap-1"><Lock size={11} />Google App Password (16 letters)</label>
            <input value={pass} onChange={e => setPass(e.target.value)} type="password" autoComplete="new-password" placeholder={st?.hasPassword ? 'Saved — type only to change it' : 'abcd efgh ijkl mnop'} className="w-full border-2 border-slate-200 rounded-lg p-3 text-sm focus:outline-none focus:border-[#1A2B48]" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <button disabled={busy || !email || (!pass && !st?.hasPassword)} onClick={save} className="bg-[#1A2B48] text-white px-5 py-3 rounded-lg font-black uppercase text-xs disabled:opacity-40">{busy ? 'Please wait…' : 'Test & Save'}</button>
          {linked && <button disabled={busy} onClick={syncNow} className="bg-white border-2 border-slate-200 px-5 py-3 rounded-lg font-black uppercase text-xs flex items-center gap-2 disabled:opacity-40"><RefreshCw size={14} />Check now</button>}
          {linked && <button disabled={busy} onClick={importNow} className="bg-emerald-600 text-white px-5 py-3 rounded-lg font-black uppercase text-xs disabled:opacity-40">Import bookings & reviews now</button>}
        </div>
        {msg && <p className={`mt-3 text-sm font-bold ${msg.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{msg.t}</p>}
        <p className="text-xs text-slate-500 mt-4">The App Password only lets the software read email. It is stored encrypted and is never shown again. You can cancel it any time in your Google account (Security → App passwords).</p>
      </div>

      {linked && (
        <div className="bg-white rounded-lg shadow p-5 sm:p-6">
          <h3 className="text-sm font-black uppercase text-slate-600 mb-3">OTA emails found</h3>
          {!Object.keys(byPlatform).length ? <p className="text-sm text-slate-500">None yet. The first check looks back 120 days and can take a few minutes.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-[10px] uppercase text-slate-400 text-left"><th className="py-1">Platform</th><th>Bookings</th><th>Changes</th><th>Cancellations</th><th>Reviews</th><th>Other</th></tr></thead>
              <tbody>{Object.entries(byPlatform).map(([p, k]) => (
                <tr key={p} className="border-t"><td className="py-2 font-bold">{p}</td><td>{k.booking || 0}</td><td>{k.modification || 0}</td><td>{k.cancellation || 0}</td><td>{k.review || 0}</td><td>{(k.other || 0) + (k.message || 0) + (k.unknown || 0)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}

      {linked && rm && rm.map.length > 0 && (
        <div className="bg-white rounded-lg shadow p-5 sm:p-6">
          <h3 className="text-sm font-black uppercase text-slate-600">OTA room names → your room types</h3>
          <p className="text-xs text-slate-500 mt-1 mb-3">Each OTA calls your rooms by its own name. Pick which of your room types each one is. Rows in amber are still a guess.</p>
          <div className="space-y-2">
            {rm.map.map(m => (
              <div key={m.platform + m.text} className={`flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-lg border-2 ${m.confirmed ? 'border-slate-200' : 'border-amber-300 bg-amber-50'}`}>
                <div className="flex-1 text-sm"><span className="text-[10px] font-black uppercase bg-[#1A2B48] text-white px-1.5 py-0.5 rounded mr-2">{m.platform}</span><b>{m.label}</b> <span className="text-xs text-slate-500">· {m.bookings} booking(s)</span></div>
                <select value={m.confirmed ? m.category : ''} onChange={e => e.target.value && setMap(m.text, e.target.value)} className="border-2 border-slate-200 rounded-lg p-2 text-sm font-bold min-w-[200px]">
                  <option value="">{m.confirmed ? '' : `Guess: ${(rm.rooms.find(r => r._id === m.category) || {}).name || '—'} (pick to confirm)`}</option>
                  {rm.rooms.map(r => <option key={r._id} value={r._id}>{r.name}</option>)}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default BookingEmailLink;
