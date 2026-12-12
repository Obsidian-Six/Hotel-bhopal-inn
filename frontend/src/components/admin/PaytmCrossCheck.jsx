import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import config from '../../config';
import { RefreshCw, Upload, AlertTriangle, CheckCircle2, Clock, Link2, Unlink, ChevronDown, ChevronRight } from 'lucide-react';
import { socket } from '@/lib/socket';

// Paytm cross-check (Super Admin): what Paytm actually received vs the UPI/Card
// payments recorded in the CRM, with red flags to check by hand.
const API = `${config.API_URL}/api/paytm`;
const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const rs = (n) => `${Number(n) < 0 ? '−' : ''}₹${Math.abs(Number(n || 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const when = (d) => d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
const dayLabel = (ymd) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

const SEV = {
  high: 'border-rose-300 bg-rose-50',
  medium: 'border-amber-300 bg-amber-50',
  low: 'border-sky-200 bg-sky-50'
};
const SEV_TAG = { high: 'bg-rose-600 text-white', medium: 'bg-amber-500 text-white', low: 'bg-sky-600 text-white' };
const SEV_WORD = { high: 'Red flag', medium: 'Check', low: 'Confirm' };

const PaytmCrossCheck = () => {
  const [from, setFrom] = useState(addDays(istToday(), -6));
  const [to, setTo] = useState(istToday());
  const [data, setData] = useState(null);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [notes, setNotes] = useState({});
  const [linkPick, setLinkPick] = useState({});
  const [showChecked, setShowChecked] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [keys, setKeys] = useState({ mid: '', key: '' });
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const [r, s] = await Promise.all([
        axios.get(`${API}/reconcile?from=${from}&to=${to}`),
        axios.get(`${API}/status`)
      ]);
      setData(r.data); setStatus(s.data);
    } catch (e) { setErr(e.response?.data?.message || 'Could not load the Paytm cross-check'); }
    finally { setLoading(false); }
  }, [from, to]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const refresh = () => load();
    socket.on('paytm_updated', refresh);
    socket.on('finance_updated', refresh);
    return () => { socket.off('paytm_updated', refresh); socket.off('finance_updated', refresh); };
  }, [load]);

  const pullNow = async () => {
    setBusy('sync'); setMsg(''); setErr('');
    try {
      const fromDay = (Date.parse(to) - Date.parse(from)) / 86400000 > 29 ? addDays(to, -29) : from;
      const r = await axios.post(`${API}/sync`, { fromDay, toDay: to });
      setMsg(`Pulled from Paytm: ${r.data.fetched} payment(s), ${r.data.added} new.`);
      await load();
    } catch (e) { setErr(e.response?.data?.message || 'Could not pull from Paytm'); }
    finally { setBusy(''); }
  };

  const uploadReport = async (file) => {
    if (!file) return;
    setBusy('upload'); setMsg(''); setErr('');
    try {
      const fd = new FormData(); fd.append('file', file);
      const r = await axios.post(`${API}/upload`, fd);
      setMsg(`Report read: ${r.data.read} payment(s), ${r.data.added} new, ${r.data.alreadyHad} already saved${r.data.skipped ? `, ${r.data.skipped} row(s) skipped (failed or not payments)` : ''}.`);
      await load();
    } catch (e) { setErr(e.response?.data?.message || 'Could not read the report'); }
    finally { setBusy(''); if (fileRef.current) fileRef.current.value = ''; }
  };

  const connect = async () => {
    if (!keys.mid.trim() || !keys.key.trim()) { alert('Paste both the MID and the Merchant Key.'); return; }
    setBusy('keys'); setMsg(''); setErr('');
    try {
      await axios.post(`${API}/keys`, { mid: keys.mid.trim(), key: keys.key.trim() });
      setKeys({ mid: '', key: '' });
      setMsg('Paytm connected. Payments will now come in by themselves every 30 minutes. The first pull is running now.');
      await load();
    } catch (e) { setErr(e.response?.data?.message || 'Could not connect Paytm'); }
    finally { setBusy(''); }
  };

  const disconnect = async () => {
    if (!window.confirm('Disconnect Paytm? Payments already saved stay. Automatic pulls stop until you connect again.')) return;
    setBusy('keys');
    try { await axios.delete(`${API}/keys`); await load(); }
    catch (e) { alert(e.response?.data?.message || 'Could not disconnect'); }
    finally { setBusy(''); }
  };

  const scanInbox = async () => {
    setBusy('scan'); setMsg(''); setErr('');
    try {
      const r = await axios.post(`${API}/scan-inbox`, { days: 7 });
      setMsg(`Checked the hotel inbox (last 7 days): ${r.data.found} Paytm email(s), ${r.data.added} new payment(s).${r.data.notes?.length ? ' ' + r.data.notes.join(' · ') : ''}`);
      await load();
    } catch (e) { setErr(e.response?.data?.message || 'Could not check the inbox'); }
    finally { setBusy(''); }
  };

  const markChecked = async (f, undo) => {
    const note = (notes[f.key] || '').trim();
    if (!undo && !note) { alert('Write a short note on what you checked, e.g. "Guest paid cash instead, entry corrected".'); return; }
    setBusy(f.key);
    try { await axios.post(`${API}/checks`, { key: f.key, note, undo: !!undo }); await load(); }
    catch (e) { alert(e.response?.data?.message || 'Could not save'); }
    finally { setBusy(''); }
  };

  const link = async (txnId, ref) => {
    setBusy(txnId);
    try { await axios.post(`${API}/link`, { txnId, ref: ref || '' }); await load(); }
    catch (e) { alert(e.response?.data?.message || 'Could not link'); }
    finally { setBusy(''); }
  };

  // CRM entries that a Paytm payment could be linked to: not yet matched, within a day
  const linkOptions = (p) => (data?.crm || []).filter(c => c.status !== 'matched' && Math.abs(new Date(c.at) - new Date(p.paidAt)) < 36 * 3600000);

  const flags = data?.flags || [];
  const open = flags.filter(f => !f.checked);
  const done = flags.filter(f => f.checked);

  const renderFlag = (f) => (
    <div key={f.key} className={`border p-3 ${f.checked ? 'border-slate-200 bg-white opacity-80' : SEV[f.severity]}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {!f.checked && <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 ${SEV_TAG[f.severity]}`}>{SEV_WORD[f.severity]}</span>}
            {f.checked && <CheckCircle2 size={16} className="text-emerald-600" />}
            <span className="font-bold text-[#1A2B48] text-sm">{f.title}</span>
          </div>
          <p className="text-sm text-slate-700 mt-1">{f.detail}</p>
          <p className="text-xs text-slate-500 mt-1">
            {when(f.at)}
            {f.paytm && <> · Paytm {f.paytm.txnId}{f.paytm.rrn ? ` · UPI ref ${f.paytm.rrn}` : ''}{f.paytm.payerVpa ? ` · ${f.paytm.payerVpa}` : ''}{f.paytm.payerName ? ` · ${f.paytm.payerName}` : ''}</>}
            {f.crm && f.crm.bookingRef && <> · Booking #{f.crm.bookingRef}{f.crm.phone ? ` · ${f.crm.phone}` : ''}</>}
          </p>
          {f.checked && <p className="text-xs text-emerald-700 mt-1">Checked by {f.checked.by} on {when(f.checked.at)}: {f.checked.note}</p>}
        </div>
        <div className="text-right font-black text-[#1A2B48] whitespace-nowrap">{rs(f.amount)}</div>
      </div>

      {!f.checked && (
        <div className="mt-2 flex flex-col sm:flex-row gap-2">
          {f.type === 'paytm_not_in_crm' && f.paytm && linkOptions(f.paytm).length > 0 && (
            <div className="flex gap-2 flex-1">
              <select value={linkPick[f.key] || ''} onChange={e => setLinkPick({ ...linkPick, [f.key]: e.target.value })} className="border border-slate-300 bg-white text-xs px-2 py-1.5 flex-1 min-w-0">
                <option value="">Link to a CRM entry…</option>
                {linkOptions(f.paytm).map(c => <option key={c.ref} value={c.ref}>{when(c.at)} · {rs(c.amount)} {c.mode} · {c.guest || c.kind}</option>)}
              </select>
              <button disabled={!linkPick[f.key] || busy === f.paytm.txnId} onClick={() => link(f.paytm.txnId, linkPick[f.key])} className="px-2 py-1.5 text-xs font-bold uppercase bg-[#1A2B48] text-white disabled:opacity-40 flex items-center gap-1"><Link2 size={14} />Link</button>
            </div>
          )}
          <input value={notes[f.key] || ''} onChange={e => setNotes({ ...notes, [f.key]: e.target.value })} placeholder="What did you find? (required)" className="border border-slate-300 bg-white text-xs px-2 py-1.5 flex-1 min-w-0" />
          <button disabled={busy === f.key} onClick={() => markChecked(f)} className="px-3 py-1.5 text-xs font-bold uppercase bg-emerald-600 text-white disabled:opacity-40">Mark checked</button>
        </div>
      )}
      {f.checked && <button onClick={() => markChecked(f, true)} className="mt-1 text-xs underline text-slate-500">Open again</button>}
    </div>
  );

  const t = data?.totals;
  const diff = t ? Math.round((t.paytm - t.crm) * 100) / 100 : 0;

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-[#1A2B48]">Paytm Cross-Check</h2>
          <p className="text-sm text-slate-600">What Paytm actually received vs the {data?.modes?.join(' / ') || 'UPI / Card'} payments staff recorded. Anything that doesn't match is listed below to check by hand.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} className="border border-slate-300 px-2 py-2 text-sm bg-white" aria-label="From" />
          <span className="text-slate-400">to</span>
          <input type="date" value={to} min={from} onChange={e => e.target.value && setTo(e.target.value)} className="border border-slate-300 px-2 py-2 text-sm bg-white" aria-label="To" />
          <button onClick={load} className="p-2 border border-slate-300 bg-white" aria-label="Refresh"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button>
        </div>
      </div>

      {/* Connection + data in */}
      <div className="border border-slate-200 bg-white p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          {status?.configured ? (
            <span className={status.lastSyncOk === false ? 'text-rose-700' : 'text-emerald-700'}>
              {status.lastSyncOk === false ? `Paytm pull failed: ${status.lastError}` : `Connected to Paytm. Pulls every 30 minutes${status.lastSyncAt ? `, last at ${when(status.lastSyncAt)}` : ''}.`}
            </span>
          ) : (
            <span className="text-slate-700">Paytm is not connected yet. Connect it below, or upload the <b>Payments report</b> from the Paytm app or dashboard (CSV or Excel).</span>
          )}
          {status && <span className="block text-xs text-slate-500">{status.payments} Paytm payment(s) saved{status.latestPayment ? `, latest ${when(status.latestPayment)}` : ''}.</span>}
          {status && (status.inbox
            ? <span className="block text-xs text-slate-500">Paytm report emails sent to <b>{status.inbox}</b> are imported by themselves.{status.lastEmail ? ` Last one ${when(status.lastEmail.at)}: ${status.lastEmail.added} new payment(s)${status.lastEmail.note ? ` (${status.lastEmail.note})` : ''}.` : ' None received yet.'}</span>
            : <span className="block text-xs text-slate-500">Link the hotel inbox under Booking Email to import Paytm's daily report emails by themselves.</span>)}
        </div>
        <div className="flex gap-2">
          {status?.configured && (
            <button onClick={pullNow} disabled={!!busy} className="px-3 py-2 text-xs font-bold uppercase bg-[#1A2B48] text-white disabled:opacity-40 flex items-center gap-1">
              <RefreshCw size={14} className={busy === 'sync' ? 'animate-spin' : ''} />Pull from Paytm now
            </button>
          )}
          {status?.inbox && (
            <button onClick={scanInbox} disabled={!!busy} className="px-3 py-2 text-xs font-bold uppercase border border-[#1A2B48] text-[#1A2B48] bg-white disabled:opacity-40 flex items-center gap-1">
              <RefreshCw size={14} className={busy === 'scan' ? 'animate-spin' : ''} />{busy === 'scan' ? 'Checking inbox…' : 'Check inbox now'}
            </button>
          )}
          <input ref={fileRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={e => uploadReport(e.target.files?.[0])} />
          <button onClick={() => fileRef.current?.click()} disabled={!!busy} className="px-3 py-2 text-xs font-bold uppercase border border-[#1A2B48] text-[#1A2B48] bg-white disabled:opacity-40 flex items-center gap-1">
            <Upload size={14} />{busy === 'upload' ? 'Reading…' : 'Upload Paytm report'}
          </button>
        </div>
      </div>

      {status && !status.configured && (
        <div className="border border-[#BFA37E] bg-amber-50/50 p-3 space-y-2">
          <div className="font-bold text-[#1A2B48] text-sm">Connect Paytm (one time)</div>
          <p className="text-xs text-slate-600">On the Paytm business dashboard, open <b>Developer Settings → API Keys → Production</b>, copy the two codes, and paste them here. They are checked with Paytm and stored encrypted. Staff never see them.</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={keys.mid} onChange={e => setKeys({ ...keys, mid: e.target.value })} placeholder="MID (Merchant ID)" autoComplete="off" className="border border-slate-300 bg-white text-sm px-2 py-2 flex-1 min-w-0" />
            <input value={keys.key} onChange={e => setKeys({ ...keys, key: e.target.value })} placeholder="Merchant Key" type="password" autoComplete="new-password" className="border border-slate-300 bg-white text-sm px-2 py-2 flex-1 min-w-0" />
            <button onClick={connect} disabled={busy === 'keys'} className="px-4 py-2 text-xs font-bold uppercase bg-[#1A2B48] text-white disabled:opacity-40">{busy === 'keys' ? 'Checking with Paytm…' : 'Connect'}</button>
          </div>
        </div>
      )}
      {status?.configured && status.keysIn === 'admin' && (
        <p className="text-xs text-slate-500">Paytm account {status.mid} connected from this screen. <button onClick={disconnect} className="underline">Disconnect</button></p>
      )}

      {msg && <div className="p-3 bg-emerald-50 text-emerald-800 text-sm">{msg}</div>}
      {err && <div className="p-3 bg-rose-50 text-rose-700 text-sm">{err}</div>}

      {t && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div className="bg-white border border-slate-200 p-3"><div className="text-[10px] uppercase font-bold text-slate-500">Recorded in CRM</div><div className="text-lg font-black text-[#1A2B48]">{rs(t.crm)}</div></div>
          <div className="bg-white border border-slate-200 p-3"><div className="text-[10px] uppercase font-bold text-slate-500">Received on Paytm</div><div className="text-lg font-black text-[#1A2B48]">{rs(t.paytm)}</div>{t.refunds > 0 && <div className="text-xs text-rose-600">Refunds {rs(t.refunds)}</div>}</div>
          <div className={`border p-3 ${Math.abs(diff) < 1 ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}><div className="text-[10px] uppercase font-bold text-slate-500">Difference</div><div className={`text-lg font-black ${Math.abs(diff) < 1 ? 'text-emerald-700' : 'text-rose-700'}`}>{diff > 0 ? '+' : ''}{rs(diff)}</div><div className="text-xs text-slate-500">{diff < -0.5 ? 'CRM shows more than Paytm got' : diff > 0.5 ? 'Paytm got more than CRM shows' : 'Totals match'}</div></div>
          <div className={`border p-3 ${t.openFlags ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}><div className="text-[10px] uppercase font-bold text-slate-500">To check</div><div className={`text-lg font-black ${t.openFlags ? 'text-rose-700' : 'text-emerald-700'}`}>{t.openFlags} flag{t.openFlags === 1 ? '' : 's'}</div>{t.toConfirm > 0 && <div className="text-xs text-sky-700">{t.toConfirm} likely match{t.toConfirm === 1 ? '' : 'es'} to confirm</div>}</div>
        </div>
      )}

      {data?.dataUpTo && (
        <p className="text-xs text-slate-500 flex items-center gap-1"><Clock size={12} />Paytm data is complete up to {when(data.dataUpTo)}. Payments recorded after that show as "waiting", not flagged.{data.totals.waiting > 0 && <b> {data.totals.waiting} waiting now.</b>}</p>
      )}

      {/* Red flags */}
      <div className="space-y-2">
        <h3 className="font-black text-[#1A2B48] flex items-center gap-2"><AlertTriangle size={18} className="text-rose-600" />Needs checking ({open.length})</h3>
        {data && open.length === 0 && <div className="p-3 bg-emerald-50 text-emerald-800 text-sm">Nothing to check for these dates. Every {data.modes.join(' / ')} payment matches Paytm.</div>}
        {open.map(renderFlag)}
        {done.length > 0 && (
          <>
            <button onClick={() => setShowChecked(!showChecked)} className="text-sm font-bold text-slate-600 flex items-center gap-1">{showChecked ? <ChevronDown size={16} /> : <ChevronRight size={16} />}Already checked ({done.length})</button>
            {showChecked && done.map(renderFlag)}
          </>
        )}
      </div>

      {/* Day by day */}
      {data?.daily?.length > 0 && (
        <div className="bg-white border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="text-left p-2">Day</th><th className="text-right p-2">CRM</th><th className="text-right p-2">Paytm</th><th className="text-right p-2">Difference</th></tr></thead>
            <tbody>
              {data.daily.map(d => (
                <tr key={d.day} className="border-t border-slate-100">
                  <td className="p-2">{dayLabel(d.day)}</td>
                  <td className="p-2 text-right">{rs(d.crm)}</td>
                  <td className="p-2 text-right">{rs(d.paytm)}{d.refunds > 0 && <span className="block text-xs text-rose-600">−{rs(d.refunds)} refund</span>}</td>
                  <td className={`p-2 text-right font-bold ${Math.abs(d.diff) < 1 ? 'text-emerald-700' : 'text-rose-700'}`}>{d.diff > 0 ? '+' : ''}{rs(d.diff)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Every Paytm payment */}
      {data && (
        <div>
          <button onClick={() => setShowAll(!showAll)} className="text-sm font-bold text-slate-600 flex items-center gap-1">{showAll ? <ChevronDown size={16} /> : <ChevronRight size={16} />}All Paytm payments ({data.paytm.length})</button>
          {showAll && (
            <div className="bg-white border border-slate-200 overflow-x-auto mt-2">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="text-left p-2">Time</th><th className="text-right p-2">Amount</th><th className="text-left p-2">Paytm</th><th className="text-left p-2">Matched to</th><th className="p-2"></th></tr></thead>
                <tbody>
                  {data.paytm.map(p => (
                    <tr key={p.txnId} className="border-t border-slate-100 align-top">
                      <td className="p-2 whitespace-nowrap">{when(p.paidAt)}</td>
                      <td className="p-2 text-right font-bold">{p.kind !== 'Payment' ? <span className="text-rose-600">−{rs(p.amount)}</span> : rs(p.amount)}</td>
                      <td className="p-2 text-xs text-slate-600">{p.payMode} · {p.txnId}{p.payerVpa ? ` · ${p.payerVpa}` : ''}{p.payerName ? ` · ${p.payerName}` : ''}</td>
                      <td className="p-2 text-xs">
                        {p.kind !== 'Payment' ? <span className="text-rose-600">{p.kind}</span>
                          : p.match ? <><span className="font-bold">{p.match.guest || p.match.kind}</span>{p.match.bookingRef ? ` #${p.match.bookingRef}` : ''} · {rs(p.match.amount)} {p.match.mode} by {p.match.staff || 'staff'}<span className="block text-slate-500">{p.match.how}</span>{p.hint && <span className="block text-amber-700">{p.hint}</span>}</>
                          : p.differs ? <span className="text-rose-600 font-bold">Amount differs: {rs(p.differs.amount)} recorded{p.differs.guest ? ` for ${p.differs.guest}` : ''}</span>
                          : <span className="text-rose-600 font-bold">Not found in CRM</span>}
                      </td>
                      <td className="p-2">{p.manual && <button disabled={busy === p.txnId} onClick={() => link(p.txnId, '')} className="text-xs text-slate-500 flex items-center gap-1" title="Remove the link"><Unlink size={14} />Unlink</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PaytmCrossCheck;
