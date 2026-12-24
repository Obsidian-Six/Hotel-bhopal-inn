import { useEffect, useState } from 'react';
import axios from 'axios';
import { Loader2 } from 'lucide-react';
import config from '../../config';

const SOURCE = {
  google: 'Google search', 'google-profile': 'Google Business Profile', bing: 'Bing', instagram: 'Instagram', facebook: 'Facebook',
  whatsapp: 'WhatsApp', youtube: 'YouTube', ai: 'ChatGPT and other AI', 'travel-site': 'Travel sites', direct: 'Typed the address or unknown', other: 'Other websites',
};
const pageName = (p) => (p === '/' ? 'Homepage' : p === 'other' ? 'Other pages' : p);
const niceDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const Tile = ({ label, value, hint }) => (
  <div className="bg-white border border-slate-200 rounded-sm p-4">
    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
    <p className="mt-1 text-2xl font-bold text-slate-900">{value.toLocaleString('en-IN')}</p>
    {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
  </div>
);

const List = ({ title, rows, name }) => {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="bg-white border border-slate-200 rounded-sm p-4">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      {rows.length === 0 && <p className="mt-3 text-sm text-slate-500">Nothing counted yet.</p>}
      <ul className="mt-3 space-y-2.5">
        {rows.map((r) => (
          <li key={r.key}>
            <div className="flex justify-between gap-3 text-sm text-slate-700">
              <span className="truncate" title={name(r.key)}>{name(r.key)}</span><span className="font-bold">{r.n}</span>
            </div>
            <div className="mt-1 h-1.5 bg-slate-100 rounded-full"><div className="h-full rounded-full bg-[#BFA37E]" style={{ width: `${(r.n / max) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
};

const SiteVisitors = () => {
  const [days, setDays] = useState(28);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    axios.get(`${config.API_URL}/api/stats/summary`, { params: { days } })
      .then((r) => { if (live) { setData(r.data); setErr(''); } })
      .catch(() => { if (live) setErr('Could not load the visitor numbers.'); });
    return () => { live = false; };
  }, [days]);

  if (err) return <p className="text-sm text-red-600">{err}</p>;
  if (!data) return <Loader2 className="animate-spin text-slate-400" />;
  const t = data.totals;
  const max = Math.max(1, ...data.daily.map((d) => d.visit));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Website Visitors</h2>
          <p className="text-sm text-slate-500">
            {data.since ? `Counting since ${niceDay(data.since)}. Staff logins and the in-room food menu are left out.` : 'Counting starts with the next visitor.'}
          </p>
        </div>
        <div className="flex gap-1" role="group" aria-label="Period">
          {[7, 28, 90].map((n) => (
            <button key={n} type="button" onClick={() => setDays(n)} aria-pressed={days === n}
              className={`px-3 py-2 text-xs font-bold rounded-sm ${days === n ? 'bg-[#1B232B] text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
              {n} days
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Tile label="Visits" value={t.visit} />
        <Tile label="Opened booking page" value={t.booking} />
        <Tile label="Started checkout" value={t.checkout} />
        <Tile label="Booked" value={t.booked} hint="Includes online payments not finished" />
        <Tile label="WhatsApp and calls" value={t.whatsapp + t.call} hint={`${t.whatsapp} WhatsApp, ${t.call} calls`} />
      </div>

      <section className="bg-white border border-slate-200 rounded-sm p-4">
        <h3 className="text-sm font-bold text-slate-900">Visits each day</h3>
        <div className="mt-4 flex items-end gap-0.5 h-32">
          {data.daily.map((d) => (
            <div key={d.day} className="flex-1 h-full flex items-end" title={`${niceDay(d.day)}: ${d.visit} visits, ${d.booking} booking page opens`}>
              <div className="w-full rounded-t-sm bg-[#BFA37E]" style={{ height: `${(d.visit / max) * 100}%`, minHeight: d.visit ? 3 : 0 }} />
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-slate-500">
          <span>{niceDay(data.daily[0].day)}</span><span>Busiest day: {Math.max(...data.daily.map((d) => d.visit))}</span><span>Today</span>
        </div>
      </section>

      <div className="grid lg:grid-cols-3 gap-3">
        <List title="Where visits come from" rows={data.sources} name={(k) => SOURCE[k] || k} />
        <List title="First page of the visit" rows={data.landings} name={pageName} />
        <List title="Most opened pages" rows={data.pages} name={pageName} />
      </div>
    </div>
  );
};

export default SiteVisitors;
