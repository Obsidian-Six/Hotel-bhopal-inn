import React, { useState } from 'react';
import axios from 'axios';
import config from '../../config';
import { Search, UserX, ChevronDown, ChevronUp, Plus, Camera } from 'lucide-react';

// Super Admin only: which room and stay a bad review belongs to, who cleaned / checked / was on duty
// (read from the Daily Ops papers), and the penalty for each person.
// Owner's rules: Cleaning/bedsheet → Housekeeping · Service → Front desk + Supervisor · Water / Food → Supervisor
const API = config.API_URL;
export const CATS = ['Cleaning / bedsheet', 'Service', 'Water', 'Food', 'Maintenance', 'Other'];
export const ROLE_LABEL = { housekeeping: 'Housekeeping', supervisor: 'Supervisor', front_desk: 'Front desk', problem: 'Problem reported' };
const RULE_TEXT = { 'Cleaning / bedsheet': 'Housekeeping', Service: 'Front desk + Supervisor', Water: 'Supervisor', Food: 'Supervisor', Maintenance: 'Supervisor', Other: 'No one' };
const day = (s) => (s ? new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—');
const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : '');
const errMsg = (e) => e.response?.data?.message || 'Could not save';

const Person = ({ r, x, onChanged }) => {
  const [name, setName] = useState(x.name === '?' ? '' : x.name);
  const [amt, setAmt] = useState(String(x.penalty || 0));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const put = async (body) => {
    setBusy(true); setErr('');
    try {
      const n = name.trim();
      await axios.put(`${API}/api/guest-reviews/${r._id}/responsible/${x._id}`, { ...(n && n !== x.name ? { name: n } : {}), penalty: Number(amt) || 0, ...body });
      onChanged();
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  const fine = Number(amt) || 0;
  const decided = x.status !== 'Proposed';
  return (
    <div className={`rounded-lg border-2 p-3 ${x.status === 'Applied' ? 'border-rose-300 bg-rose-50' : x.status === 'Waived' ? 'border-slate-200 bg-slate-50' : 'border-amber-300 bg-amber-50'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-black uppercase bg-[#1A2B48] text-white px-2 py-0.5 rounded">{ROLE_LABEL[x.role] || x.role}</span>
        {x.name === '?' && !decided
          ? <input value={name} onChange={e => setName(e.target.value)} placeholder="Name not on the papers. Write it" className="flex-1 min-w-[160px] border-2 border-rose-300 rounded-lg p-2 text-sm" />
          : <span className="font-black text-[#1A2B48]">{x.name === '?' ? 'Unknown' : x.name}</span>}
        {decided && <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${x.status === 'Applied' ? 'bg-rose-600 text-white' : 'bg-slate-400 text-white'}`}>
          {x.status === 'Applied' ? (x.penalty > 0 ? `Fined ₹${x.penalty}` : 'Warning given') : 'No penalty'}</span>}
      </div>
      {x.why && <p className="text-xs text-slate-600 mt-1">{x.why}</p>}
      {decided ? (
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <span className="text-[11px] text-slate-500">{x.decidedBy ? `${x.decidedBy} · ` : ''}{when(x.decidedAt)}</span>
          <button disabled={busy} onClick={() => put({ status: 'Proposed' })} className="text-[11px] font-bold underline text-slate-500">Undo</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <span className="text-xs font-bold text-slate-600">Penalty ₹</span>
          <input value={amt} onChange={e => setAmt(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" className="w-24 border-2 border-slate-200 rounded-lg p-2 text-sm" />
          <button disabled={busy} onClick={() => put({ status: 'Applied' })} className="bg-rose-600 text-white px-3 py-2 rounded-lg text-xs font-black uppercase disabled:opacity-50">{fine > 0 ? `Fine ₹${fine}` : 'Give warning'}</button>
          <button disabled={busy} onClick={() => put({ status: 'Waived' })} className="bg-white border-2 border-slate-200 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold uppercase disabled:opacity-50">Not their fault</button>
          <button disabled={busy} onClick={() => put({ remove: true })} className="text-[11px] font-bold underline text-slate-400 flex items-center gap-1"><UserX size={12} />Remove</button>
        </div>
      )}
      {err && <p className="text-xs font-bold text-rose-600 mt-1">{err}</p>}
    </div>
  );
};

const AddPerson = ({ r, onChanged, onClose }) => {
  const [f, setF] = useState({ role: 'housekeeping', name: '', penalty: '0' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr('');
    try { await axios.post(`${API}/api/guest-reviews/${r._id}/responsible`, { ...f, penalty: Number(f.penalty) || 0 }); onClose(); onChanged(); }
    catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2 bg-slate-50 rounded-lg p-2">
      <select value={f.role} onChange={e => setF({ ...f, role: e.target.value })} className="border-2 border-slate-200 rounded-lg p-2 text-sm">
        <option value="housekeeping">Housekeeping</option><option value="supervisor">Supervisor</option><option value="front_desk">Front desk</option>
      </select>
      <input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Name" className="flex-1 min-w-[120px] border-2 border-slate-200 rounded-lg p-2 text-sm" />
      <span className="text-xs font-bold text-slate-600">₹</span>
      <input value={f.penalty} onChange={e => setF({ ...f, penalty: e.target.value.replace(/[^0-9]/g, '') })} inputMode="numeric" className="w-20 border-2 border-slate-200 rounded-lg p-2 text-sm" />
      <button disabled={busy} onClick={save} className="bg-[#1A2B48] text-white px-3 py-2 rounded-lg text-xs font-black uppercase disabled:opacity-50">Add</button>
      {err && <p className="w-full text-xs font-bold text-rose-600">{err}</p>}
    </div>
  );
};

const ReviewStaffPanel = ({ r, onChanged }) => {
  const [edit, setEdit] = useState(!r.room || !r.stayFrom);
  const [f, setF] = useState({ room: r.room || '', stayFrom: r.stayFrom || '', stayTo: r.stayTo || '', categories: r.categories?.length ? r.categories : [] });
  const [find, setFind] = useState({ name: r.guestName || '', date: r.stayFrom || '' });
  const [stays, setStays] = useState(null);
  const [booking, setBooking] = useState(undefined);
  const [showTrace, setShowTrace] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const search = async () => {
    setErr('');
    try { const { data } = await axios.get(`${API}/api/guest-reviews/stays`, { params: find }); setStays(Array.isArray(data) ? data : []); }
    catch (e) { setErr(errMsg(e)); }
  };
  const pick = (s) => { setBooking(s._id); setF({ ...f, room: s.room, stayFrom: s.from, stayTo: s.to }); setStays(null); };
  const toggle = (c) => setF({ ...f, categories: f.categories.includes(c) ? f.categories.filter(x => x !== c) : [...f.categories, c] });
  const trace = async () => {
    setBusy(true); setErr('');
    try {
      await axios.post(`${API}/api/guest-reviews/${r._id}/trace`, { ...(booking !== undefined ? { booking } : {}), ...f });
      setEdit(false); setBooking(undefined); onChanged();
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };

  const people = r.responsible || [];
  const events = r.trace || [];
  return (
    <div className="mt-3 border-t-4 border-[#1A2B48] pt-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-black uppercase text-[#1A2B48]">Who is responsible <span className="text-slate-400 normal-case font-bold">· only you see this</span></p>
        {!edit && <button onClick={() => setEdit(true)} className="text-[11px] font-bold underline text-slate-500">Change room / dates / problem</button>}
      </div>

      {!edit && (
        <p className="text-sm text-slate-700">
          <b>Room {r.room || '?'}</b> · stayed {day(r.stayFrom)} → {day(r.stayTo)}
          {r.categories?.length > 0 && <> · {r.categories.map(c => <span key={c} className="inline-block text-[10px] font-black uppercase bg-rose-100 text-rose-800 px-2 py-0.5 rounded ml-1">{c}</span>)}</>}
        </p>
      )}

      {edit && (
        <div className="bg-slate-50 rounded-lg p-3 space-y-2">
          <p className="text-xs font-bold text-slate-600">1. Find the guest's stay</p>
          <div className="flex flex-wrap gap-2">
            <input value={find.name} onChange={e => setFind({ ...find, name: e.target.value })} placeholder="Guest name" className="flex-1 min-w-[140px] border-2 border-slate-200 rounded-lg p-2 text-sm" />
            <input type="date" value={find.date} onChange={e => setFind({ ...find, date: e.target.value })} className="border-2 border-slate-200 rounded-lg p-2 text-sm" />
            <button onClick={search} className="bg-[#1A2B48] text-white px-3 py-2 rounded-lg text-xs font-black uppercase flex items-center gap-1"><Search size={14} />Search</button>
          </div>
          {stays && (stays.length === 0 ? <p className="text-xs text-slate-500">No stay found. Write the room and dates below.</p> : (
            <div className="space-y-1">
              {stays.map(s => (
                <button key={s._id} onClick={() => pick(s)} className="w-full text-left bg-white border-2 border-slate-200 hover:border-[#1A2B48] rounded-lg p-2 text-xs">
                  <b>{s.guest || 'Guest'}</b> · Room {s.room || '?'} · {day(s.from)} → {day(s.to)} · {s.source}{s.ref ? ` · ${s.ref}` : ''} · {s.status}
                </button>
              ))}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600">Room</span>
            <input value={f.room} onChange={e => { setBooking(undefined); setF({ ...f, room: e.target.value.replace(/[^0-9A-Za-z]/g, '') }); }} className="w-20 border-2 border-slate-200 rounded-lg p-2 text-sm" />
            <span className="text-xs font-bold text-slate-600">From</span>
            <input type="date" value={f.stayFrom} onChange={e => setF({ ...f, stayFrom: e.target.value })} className="border-2 border-slate-200 rounded-lg p-2 text-sm" />
            <span className="text-xs font-bold text-slate-600">To</span>
            <input type="date" value={f.stayTo} onChange={e => setF({ ...f, stayTo: e.target.value })} className="border-2 border-slate-200 rounded-lg p-2 text-sm" />
          </div>
          <p className="text-xs font-bold text-slate-600">2. What was the problem?</p>
          <div className="flex flex-wrap gap-2">
            {CATS.map(c => (
              <button key={c} type="button" onClick={() => toggle(c)} className={`px-3 py-2 rounded-lg text-xs font-bold border-2 text-left ${f.categories.includes(c) ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-700 border-slate-200'}`}>
                {c}<span className="block text-[9px] font-semibold opacity-80">→ {RULE_TEXT[c]}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button disabled={busy || !f.room || !f.stayFrom || !f.categories.length} onClick={trace} className="bg-rose-600 text-white px-4 py-2.5 rounded-lg text-xs font-black uppercase disabled:opacity-40">{busy ? 'Checking papers…' : '3. Find staff'}</button>
            {r.room && r.stayFrom && <button onClick={() => setEdit(false)} className="text-xs font-bold underline text-slate-500">Cancel</button>}
          </div>
        </div>
      )}

      {r.traceNote && <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">{r.traceNote}</p>}

      {people.length > 0 && <div className="space-y-2">{people.map(x => <Person key={x._id + x.status + x.name} r={r} x={x} onChanged={onChanged} />)}</div>}
      {r.tracedAt && people.length === 0 && !r.traceNote && <p className="text-xs text-slate-500">No one to penalise for this problem type.</p>}

      <div className="flex flex-wrap gap-3 items-center">
        {!adding && <button onClick={() => setAdding(true)} className="text-[11px] font-bold underline text-slate-500 flex items-center gap-1"><Plus size={12} />Add a person</button>}
        {events.length > 0 && <button onClick={() => setShowTrace(!showTrace)} className="text-[11px] font-bold underline text-slate-500 flex items-center gap-1">
          {showTrace ? <ChevronUp size={12} /> : <ChevronDown size={12} />}What the daily papers show ({events.length})</button>}
      </div>
      {adding && <AddPerson r={r} onChanged={onChanged} onClose={() => setAdding(false)} />}
      {showTrace && (
        <div className="bg-slate-50 rounded-lg p-2 max-h-72 overflow-y-auto space-y-1">
          {events.map((e, i) => (
            <p key={i} className={`text-xs ${e.room ? 'text-slate-800' : 'text-slate-500'}`}>
              <b>{day(e.date)}{e.at ? ' ' + String(e.at).slice(11, 16) : ''}</b> · {ROLE_LABEL[e.role] || e.role} · <b>{e.by || '—'}</b> · {e.what}
              {e.photos > 0 && <span className="inline-flex items-center gap-0.5 ml-1 text-slate-400"><Camera size={11} />{e.photos}</span>}
            </p>
          ))}
        </div>
      )}
      {err && <p className="text-xs font-bold text-rose-600">{err}</p>}
    </div>
  );
};

export const Penalties = () => {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState('');
  React.useEffect(() => {
    setData(null);
    axios.get(`${API}/api/guest-reviews/penalties`, { params: { days } }).then(r => setData(r.data)).catch(() => setData({ people: [] }));
  }, [days]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold text-slate-600">Bad reviews per staff member, last</p>
        {[30, 90, 365].map(d => <button key={d} onClick={() => setDays(d)} className={`px-3 py-1.5 rounded-lg text-xs font-black ${days === d ? 'bg-[#1A2B48] text-white' : 'bg-white border text-slate-600'}`}>{d} days</button>)}
      </div>
      <p className="text-xs text-slate-500">First bad review in 30 days is a warning, then ₹500 each time. You decide on each review card.</p>
      {!data ? <p className="text-sm text-slate-400">Loading…</p> : data.people.length === 0 ? <p className="text-sm text-slate-400">No staff linked to bad reviews yet.</p> : (
        <div className="space-y-2">
          {data.people.map(p => (
            <div key={p.name} className="bg-white rounded-lg shadow p-3">
              <button onClick={() => setOpen(open === p.name ? '' : p.name)} className="w-full flex flex-wrap items-center justify-between gap-2 text-left">
                <span><b className="text-[#1A2B48]">{p.name}</b> <span className="text-xs text-slate-500">{p.roles.join(', ')}</span></span>
                <span className="flex flex-wrap gap-1 text-[10px] font-black uppercase">
                  <span className="bg-slate-100 px-2 py-0.5 rounded">{p.reviews} bad review{p.reviews > 1 ? 's' : ''}</span>
                  {p.warnings > 0 && <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded">{p.warnings} warning{p.warnings > 1 ? 's' : ''}</span>}
                  {p.fines > 0 && <span className="bg-rose-600 text-white px-2 py-0.5 rounded">₹{p.fineTotal} fines</span>}
                  {p.pending > 0 && <span className="bg-amber-500 text-slate-900 px-2 py-0.5 rounded">{p.pending} to decide</span>}
                  {p.waived > 0 && <span className="bg-slate-200 text-slate-600 px-2 py-0.5 rounded">{p.waived} not their fault</span>}
                </span>
              </button>
              {open === p.name && (
                <div className="mt-2 border-t pt-2 space-y-1">
                  {p.items.map((it, i) => (
                    <p key={i} className="text-xs text-slate-600">
                      <b>{new Date(it.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</b> · {it.platform} · {it.guest || 'Guest'} · Room {it.room || '?'} · {(it.categories || []).join(', ')} ·{' '}
                      <b>{it.status === 'Applied' ? (it.penalty > 0 ? `Fined ₹${it.penalty}` : 'Warning') : it.status === 'Waived' ? 'Not their fault' : 'To decide'}</b>
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ReviewStaffPanel;
