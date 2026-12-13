import React, { useEffect, useState } from 'react';
import axios from 'axios';
import config from '../../config';
import { AlertTriangle, Phone, Plus, X, CheckCircle2, Star, Clock, RefreshCw, ExternalLink, HelpCircle } from 'lucide-react';

// Guest Reviews: negative reviews (OTAs + Google) come first in red with a 24-hour action tracker.
// Review notices with no score or text are shown in amber: open the platform, read it, then mark it.
const API = config.API_URL;
const PLATFORMS = ['MakeMyTrip', 'Booking.com', 'Agoda', 'Airbnb', 'Google', 'Other'];
const fmt = d => d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : '';
const hoursLeft = d => d ? Math.round((new Date(d) - Date.now()) / 3600000) : null;
const STEPS = [
  ['Called guest', 'What did the guest say?'],
  ['Guest not reachable', 'Optional note (e.g. phone switched off)'],
  ['Issue noted', 'What exactly was the problem?'],
  ['Fixed', 'What did you fix / offer?'],
  ['Replied on OTA', 'Optional: your reply text'],
  ['Closed', 'Final outcome']
];
const STATUS_CLS = { Open: 'bg-rose-600 text-white', Called: 'bg-amber-500 text-slate-900', Fixing: 'bg-amber-500 text-slate-900', Replied: 'bg-sky-600 text-white', Closed: 'bg-emerald-600 text-white' };

const ReviewCard = ({ r, onChanged }) => {
  const [step, setStep] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const b = r.booking;
  const phone = b?.guestDetails?.phone;
  const left = hoursLeft(r.dueAt);
  const open = r.negative && r.status !== 'Closed';
  const toCheck = r.needsCheck && !r.negative && r.status !== 'Closed';
  const mmtLive = ['MakeMyTrip', 'Goibibo'].includes(r.platform) && (open || toCheck) && left !== null && left > 0;
  const overdue = open && left !== null && left < 0;

  const save = async () => {
    setBusy(true); setErr('');
    try { await axios.post(`${API}/api/guest-reviews/${r._id}/action`, { step, note }); setStep(''); setNote(''); onChanged(); }
    catch (e) { setErr(e.response?.data?.message || 'Could not save'); }
    finally { setBusy(false); }
  };
  const setNeg = async (negative) => { await axios.put(`${API}/api/guest-reviews/${r._id}/negative`, { negative }); onChanged(); };
  const toggleNeg = () => setNeg(!r.negative);

  return (
    <div className={`bg-white rounded-lg shadow border-l-8 ${open ? (overdue ? 'border-rose-800' : 'border-rose-500') : toCheck ? 'border-amber-400' : r.negative ? 'border-emerald-500' : 'border-slate-200'} p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black uppercase bg-slate-100 px-2 py-0.5 rounded">{r.platform}</span>
            {r.rating ? <span className={`text-sm font-black flex items-center gap-1 ${r.negative ? 'text-rose-600' : 'text-emerald-600'}`}><Star size={14} />{r.rating}/{r.outOf}</span> : null}
            {mmtLive && <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-rose-700 text-white animate-pulse">MMT: {left}h left before it can't be changed</span>}
            {toCheck && <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-400 text-slate-900">Check this review</span>}
            {r.negative && <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${STATUS_CLS[r.status] || 'bg-slate-500 text-white'}`}>{r.status}</span>}
            {overdue && <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-rose-900 text-white">Overdue {Math.abs(left)}h</span>}
            {open && !overdue && left !== null && <span className="text-[10px] font-bold text-rose-700 flex items-center gap-1"><Clock size={12} />{left}h left to act</span>}
          </div>
          <p className="font-black text-[#1A2B48] mt-1">{r.guestName || 'Guest'}{b?.roomUnit?.roomNumber ? ` · Room ${b.roomUnit.roomNumber}` : ''}</p>
          <p className="text-[11px] text-slate-500">{fmt(r.reviewDate)}{b ? ` · stayed ${new Date(b.checkInDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} → ${new Date(b.checkOutDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}` : ' · booking not matched'}{r.manual ? ` · added by ${r.addedBy || 'staff'}` : ''}</p>
        </div>
        {phone && <a href={`tel:${phone}`} className="bg-emerald-600 text-white px-4 py-2.5 rounded-lg font-black text-xs uppercase flex items-center gap-2"><Phone size={14} />Call {phone}</a>}
      </div>
      {r.title && <p className="font-bold text-slate-800 mt-2">“{r.title}”</p>}
      {r.text ? <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">{r.text}</p> : <p className="text-xs text-slate-400 mt-1 italic">The email had no review text. Open the platform to read it.</p>}
      {r.link && <a href={r.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 underline mt-1"><ExternalLink size={12} />Open on {r.platform}</a>}
      {toCheck && (
        <div className="mt-3 border-t pt-3">
          <p className="text-xs text-amber-800 font-semibold mb-2">{r.platform} sent a review notice without the score or text. Open {r.platform}, read the review, then choose:</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setNeg(true)} className="px-3 py-2 rounded-lg text-xs font-black uppercase bg-rose-600 text-white">It is negative</button>
            <button type="button" onClick={() => setNeg(false)} className="px-3 py-2 rounded-lg text-xs font-black uppercase bg-emerald-600 text-white">It is fine</button>
          </div>
        </div>
      )}
      {r.flags?.length > 0 && <p className="text-[11px] text-rose-700 font-semibold mt-2">Flagged: {r.flags.join(', ')}</p>}

      {r.actions?.length > 0 && (
        <div className="mt-3 border-t pt-2 space-y-1">
          {r.actions.map((a, i) => <p key={i} className="text-xs text-slate-600"><b>{a.step}</b>{a.note ? ` — ${a.note}` : ''} <span className="text-slate-400">· {a.by} · {fmt(a.at)}</span></p>)}
        </div>
      )}

      {r.negative && (
        <div className="mt-3 border-t pt-3">
          <div className="flex flex-wrap gap-2">
            {(r.status === 'Closed' ? [['Reopened', 'Why reopen?']] : STEPS).map(([s]) => (
              <button key={s} type="button" onClick={() => { setStep(s); setErr(''); }} className={`px-3 py-2 rounded-lg text-xs font-bold border-2 ${step === s ? 'bg-[#1A2B48] text-white border-[#1A2B48]' : 'bg-white text-slate-700 border-slate-200'}`}>{s}</button>
            ))}
          </div>
          {step && (
            <div className="mt-2 flex flex-col sm:flex-row gap-2">
              <input value={note} onChange={e => setNote(e.target.value)} placeholder={(STEPS.find(x => x[0] === step) || [, 'Note'])[1]} className="flex-1 border-2 border-slate-200 rounded-lg p-2.5 text-sm" />
              <button disabled={busy} onClick={save} className="bg-[#1A2B48] text-white px-5 py-2.5 rounded-lg font-black text-xs uppercase disabled:opacity-50">Save</button>
            </div>
          )}
          {err && <p className="text-xs font-bold text-rose-600 mt-1">{err}</p>}
        </div>
      )}
      {!toCheck && <button type="button" onClick={toggleNeg} className="mt-2 text-[10px] font-bold uppercase text-slate-400 underline">{r.negative ? 'Not a negative review' : 'Mark as negative'}</button>}
    </div>
  );
};

const AddReview = ({ onClose, onSaved }) => {
  const [f, setF] = useState({ platform: 'MakeMyTrip', guestName: '', rating: '', outOf: 5, text: '', otaRef: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr('');
    try { await axios.post(`${API}/api/guest-reviews`, f); onSaved(); }
    catch (e) { setErr(e.response?.data?.message || 'Could not save'); }
    finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[150] bg-black/60 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-lg rounded-t-xl sm:rounded-xl p-5 space-y-3" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-center"><h3 className="font-black text-[#1A2B48] uppercase">Add a review</h3><button onClick={onClose}><X /></button></div>
        <div className="flex flex-wrap gap-2">{PLATFORMS.map(p => <button key={p} type="button" onClick={() => setF({ ...f, platform: p, outOf: p === 'Booking.com' ? 10 : 5 })} className={`px-3 py-2 rounded-lg text-xs font-bold border-2 ${f.platform === p ? 'bg-[#1A2B48] text-white border-[#1A2B48]' : 'border-slate-200'}`}>{p}</button>)}</div>
        <input value={f.guestName} onChange={e => setF({ ...f, guestName: e.target.value })} placeholder="Guest name" className="w-full border-2 border-slate-200 rounded-lg p-2.5 text-sm" />
        <div className="flex gap-2 items-center">
          <input value={f.rating} onChange={e => setF({ ...f, rating: e.target.value })} inputMode="decimal" placeholder="Score" className="w-24 border-2 border-slate-200 rounded-lg p-2.5 text-sm" />
          <span className="text-sm text-slate-500">out of {f.outOf}</span>
          <input value={f.otaRef} onChange={e => setF({ ...f, otaRef: e.target.value })} placeholder="Booking ID (optional)" className="flex-1 border-2 border-slate-200 rounded-lg p-2.5 text-sm" />
        </div>
        <textarea value={f.text} onChange={e => setF({ ...f, text: e.target.value })} rows={4} placeholder="Paste the review text" className="w-full border-2 border-slate-200 rounded-lg p-2.5 text-sm" />
        {err && <p className="text-sm font-bold text-rose-600">{err}</p>}
        <button disabled={busy} onClick={save} className="w-full bg-[#1A2B48] text-white py-3.5 rounded-lg font-black uppercase text-xs disabled:opacity-50">Save review</button>
      </div>
    </div>
  );
};

const ago = d => {
  if (!d) return 'never';
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

// Where reviews come from, and whether each source is working right now
const Sources = ({ src, onRescan, busy, result }) => {
  if (!src) return null;
  const inboxOk = src.inbox?.enabled && src.inbox?.lastOkAt && !src.inbox?.lastError && (Date.now() - new Date(src.inbox.lastOkAt)) < 30 * 60000;
  const g = src.google || {};
  const googleOk = g.configured && !g.lastError;
  const counts = Object.fromEntries((src.last30Days || []).map(x => [x._id, x]));
  const line = (ok, label, detail) => (
    <div className="flex items-start gap-2 text-sm">
      {ok ? <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" /> : <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />}
      <p><b>{label}</b> <span className="text-slate-600">{detail}</span></p>
    </div>
  );
  return (
    <div className="bg-white border rounded-lg p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-black uppercase text-slate-500">Where reviews come from</p>
        <button disabled={busy} onClick={onRescan} className="bg-white border-2 border-[#1A2B48] text-[#1A2B48] px-3 py-2 rounded-lg font-black text-xs uppercase flex items-center gap-1 disabled:opacity-50">
          <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />{busy ? 'Checking…' : 'Check for reviews now'}
        </button>
      </div>
      {line(inboxOk, 'Hotel inbox' + (src.inbox?.email ? ` (${src.inbox.email})` : '') + ':',
        !src.inbox ? 'not linked. Super Admin → Booking Email to link it.' :
        !src.inbox.enabled ? 'switched off. Super Admin → Booking Email to switch it on.' :
        src.inbox.lastError ? `NOT WORKING: ${src.inbox.lastError}. Last good check ${ago(src.inbox.lastOkAt)}.` :
        `last checked ${ago(src.inbox.lastOkAt)}. Reads MakeMyTrip, Goibibo, Booking.com, Agoda, Airbnb and Google review emails.`)}
      {line(googleOk, 'Google:',
        !g.configured ? 'not set up on the server, so Google reviews only come from Google\'s emails to the inbox.' :
        g.lastError ? `NOT WORKING: ${g.lastError}` :
        `checked ${ago(g.lastOkAt)} (every 30 min).${g.rating ? ` Google rating ${g.rating} from ${g.total} reviews.` : ''}`)}
      <p className="text-xs text-slate-500">Last 30 days: {['Google', 'MakeMyTrip', 'Goibibo', 'Booking.com', 'Agoda', 'Airbnb'].map(p => `${p} ${counts[p]?.total || 0}${counts[p]?.negative ? ` (${counts[p].negative} bad)` : ''}`).join(' · ')}</p>
      <p className="text-xs text-slate-500 flex items-start gap-1"><HelpCircle size={12} className="shrink-0 mt-0.5" />MakeMyTrip, Booking.com and Agoda often email only “you have a new review” without the text. Those show here in amber so you can open the platform and mark them.</p>
      {result && (
        <p className={`text-xs font-bold ${result.errors?.length ? 'text-rose-700' : 'text-emerald-700'}`}>
          {result.errors?.length ? result.errors.join(' · ') + ' · ' : ''}
          {result.google ? `Google: ${result.google.added} new. ` : ''}
          {result.inbox ? `Inbox: ${result.inbox.found} review emails found, ${result.inbox.saved} new. ` : ''}
          {result.read ? `${result.read.reviews} reviews added (${result.read.negative} negative, ${result.read.toCheck} to check).` : ''}
        </p>
      )}
    </div>
  );
};

const GuestReviews = () => {
  const [filter, setFilter] = useState('open');
  const [list, setList] = useState([]);
  const [sum, setSum] = useState(null);
  const [adding, setAdding] = useState(false);
  const [src, setSrc] = useState(null);
  const [scan, setScan] = useState({ busy: false, result: null });
  const loadSources = () => axios.get(`${API}/api/guest-reviews/sources`).then(r => setSrc(r.data)).catch(() => {});
  const rescan = async () => {
    setScan({ busy: true, result: null });
    try { const r = await axios.post(`${API}/api/guest-reviews/rescan`, { days: 30 }, { timeout: 240000 }); setScan({ busy: false, result: r.data }); }
    catch (e) { setScan({ busy: false, result: { errors: [e.response?.data?.message || 'Could not check right now'] } }); }
    load(); loadSources();
  };
  useEffect(() => { loadSources(); const t = setInterval(loadSources, 5 * 60000); return () => clearInterval(t); }, []);
  const load = () => {
    axios.get(`${API}/api/guest-reviews?filter=${filter}`).then(r => setList(Array.isArray(r.data) ? r.data : [])).catch(() => setList([]));
    axios.get(`${API}/api/guest-reviews/summary`).then(r => setSum(r.data)).catch(() => {});
  };
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [filter]);
  const tab = (k, l) => <button onClick={() => setFilter(k)} className={`px-4 py-2 rounded-lg text-xs font-black uppercase ${filter === k ? 'bg-[#1A2B48] text-white' : 'bg-white text-slate-600 border'}`}>{l}</button>;
  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-black text-[#1A2B48] uppercase">Guest Reviews</h2>
        <button onClick={() => setAdding(true)} className="bg-[#1A2B48] text-white px-4 py-2.5 rounded-lg font-black text-xs uppercase flex items-center gap-1"><Plus size={14} />Add review</button>
      </div>
      {sum && sum.openNegative > 0 ? (
        <div className="bg-rose-600 text-white rounded-lg p-4 flex items-center gap-3"><AlertTriangle size={28} className="shrink-0" />
          <div><p className="font-black text-lg">{sum.openNegative} negative review{sum.openNegative > 1 ? 's' : ''} need action</p><p className="text-sm opacity-90">{sum.overdue ? `${sum.overdue} past the 24-hour limit. ` : ''}Call the guest, record what happened, fix it, then reply on the platform.</p></div>
        </div>
      ) : sum && sum.toCheck > 0 ? null : sum && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-3 font-bold text-sm flex items-center gap-2"><CheckCircle2 size={18} />No open negative reviews.</div>}
      {sum && sum.mmtUrgent > 0 && (
        <div className="bg-rose-800 text-white rounded-lg p-4 flex items-center gap-3"><AlertTriangle size={28} className="shrink-0" />
          <div><p className="font-black text-lg">{sum.mmtUrgent} MakeMyTrip review{sum.mmtUrgent > 1 ? 's' : ''}: act today</p>
            <p className="text-sm opacity-90">MMT reviews can't be changed after 1 day. {sum.mmtItems.map(r => `${r.guestName || 'guest'}${r.rating ? ` ${r.rating}/${r.outOf}` : ''}: ${Math.max(0, Math.round((new Date(r.dueAt) - Date.now()) / 3600000))}h left`).join(' · ')}</p></div>
        </div>
      )}
      {sum && sum.toCheck > 0 && (
        <div className="bg-amber-100 border border-amber-300 text-amber-900 rounded-lg p-3 font-bold text-sm flex items-center gap-2"><HelpCircle size={18} className="shrink-0" />
          {sum.toCheck} review{sum.toCheck > 1 ? 's' : ''} came in without a score or text. Open the platform, read {sum.toCheck > 1 ? 'them' : 'it'} and mark negative or fine.</div>
      )}
      <Sources src={src} onRescan={rescan} busy={scan.busy} result={scan.result} />
      <div className="flex flex-wrap gap-2">{tab('open', 'Needs action')}{tab('negative', 'All negative')}{tab('positive', 'Positive')}{tab('all', 'All')}</div>
      <div className="space-y-3">
        {list.length === 0 ? <p className="text-sm text-slate-400">Nothing here.</p> : list.map(r => <ReviewCard key={r._id} r={r} onChanged={load} />)}
      </div>
      {adding && <AddReview onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
    </div>
  );
};

export default GuestReviews;
