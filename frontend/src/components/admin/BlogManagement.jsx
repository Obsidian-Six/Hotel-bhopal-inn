import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Plus, Trash2, ExternalLink, Eye, Pencil, Upload, Loader2, Sparkles } from 'lucide-react';
import config from '../../config';
import { renderMarkdown } from '@/site/markdown';
import { mediaUrl } from '@/site/hotel';

const API = `${config.API_URL}/api/blog`;
const CATEGORIES = ['Stay in Bhopal', 'Bhopal guide', 'Celebrations', 'Food', 'Business travel'];
const CTAS = [['stay', 'Book a room'], ['celebration', 'Plan a celebration (events WhatsApp)'], ['corporate', 'Corporate stay']];
const EMPTY = { title: '', slug: '', category: 'Bhopal guide', keyword: '', cta: 'stay', metaTitle: '', metaDescription: '', excerpt: '', coverImage: '', coverAlt: '', body: '', tags: '', faqs: [] };

const Count = ({ value, max }) => {
  const n = String(value || '').length;
  return <span className={`text-[11px] ${n > max ? 'text-red-600 font-bold' : 'text-slate-400'}`}>{n}/{max}</span>;
};

const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}{hint}</span>
    <div className="mt-1">{children}</div>
  </label>
);

const input = 'w-full border border-slate-200 rounded-sm px-3 py-2 text-sm focus:outline-none focus:border-[#BFA37E]';

const BlogManagement = () => {
  const [posts, setPosts] = useState([]);
  const [form, setForm] = useState(null); // null = list view
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () => axios.get(`${API}/admin/list`).then((r) => setPosts(r.data)).catch(() => setMsg('Could not load articles'));
  useEffect(() => { load(); }, []);

  const edit = (p) => {
    setForm(p ? { ...EMPTY, ...p, tags: (p.tags || []).join(', '), faqs: p.faqs || [] } : { ...EMPTY });
    setPreview(false); setMsg('');
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (status) => {
    if (!form.title.trim()) { setMsg('Please add a title'); return; }
    setBusy(true); setMsg('');
    try {
      const body = { ...form, ...(status ? { status } : {}) };
      const r = form._id ? await axios.put(`${API}/${form._id}`, body) : await axios.post(API, body);
      setForm({ ...EMPTY, ...r.data, tags: (r.data.tags || []).join(', '), faqs: r.data.faqs || [] });
      setMsg(r.data.status === 'published' ? 'Published. It is live on the website now.' : 'Saved as draft.');
      load();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Could not save');
    } finally { setBusy(false); }
  };

  const remove = async (p) => {
    if (!window.confirm(`Delete "${p.title}"? This cannot be undone.`)) return;
    await axios.delete(`${API}/${p._id}`);
    if (form?._id === p._id) setForm(null);
    load();
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData(); fd.append('image', file);
    setBusy(true);
    try {
      const r = await axios.post(`${API}/admin/image`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setForm((f) => ({ ...f, coverImage: r.data.url }));
    } catch { setMsg('Photo upload failed'); } finally { setBusy(false); }
  };

  const html = useMemo(() => (preview && form ? renderMarkdown(form.body) : ''), [preview, form]);
  const drafts = posts.filter((p) => p.status === 'draft');

  if (!form) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-800">Blog</h2>
            <p className="text-sm text-slate-500">Articles on hotelbhopalinn.com/blog. Drafts are not visible to guests until you publish them.</p>
          </div>
          <button type="button" onClick={() => edit(null)} className="inline-flex items-center gap-2 bg-[#1B232B] text-white px-4 py-2 rounded-sm text-xs font-bold uppercase tracking-wider"><Plus size={14} /> New article</button>
        </div>
        {drafts.length > 0 && (
          <p className="bg-amber-50 border border-amber-200 text-amber-900 text-sm px-4 py-3 rounded-sm">
            {drafts.length} draft{drafts.length > 1 ? 's' : ''} waiting. Read, fix anything that is not right about the hotel, then press Publish.
          </p>
        )}
        <div className="bg-white border border-slate-200 divide-y divide-slate-100">
          {posts.length === 0 && <p className="p-6 text-sm text-slate-500">No articles yet.</p>}
          {posts.map((p) => (
            <div key={p._id} className="flex flex-wrap items-center gap-3 p-4">
              <span className={`text-[10px] font-bold uppercase px-2 py-1 rounded-sm ${p.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{p.status}</span>
              {p.source === 'auto' && <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-1 rounded-sm bg-violet-100 text-violet-800"><Sparkles size={11} /> assistant draft</span>}
              <div className="flex-1 min-w-[200px]">
                <p className="font-semibold text-slate-800">{p.title}</p>
                <p className="text-xs text-slate-500">{p.category}{p.keyword ? ` · for "${p.keyword}"` : ''} · updated {new Date(p.updatedAt).toLocaleDateString('en-IN')}</p>
              </div>
              {p.status === 'published' && <a href={`/blog/${p.slug}`} target="_blank" rel="noopener noreferrer" className="p-2 text-slate-500 hover:text-slate-900" aria-label="View on website"><ExternalLink size={16} /></a>}
              <button type="button" onClick={() => edit(p)} className="p-2 text-slate-500 hover:text-slate-900" aria-label="Edit"><Pencil size={16} /></button>
              <button type="button" onClick={() => remove(p)} className="p-2 text-red-500 hover:text-red-700" aria-label="Delete"><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setForm(null)} className="text-sm text-slate-500 hover:text-slate-900">← All articles</button>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setPreview((v) => !v)} className="inline-flex items-center gap-2 border border-slate-300 px-3 py-2 rounded-sm text-xs font-bold uppercase"><Eye size={14} /> {preview ? 'Edit' : 'Preview'}</button>
          <button type="button" disabled={busy} onClick={() => save(form.status === 'published' ? undefined : 'draft')} className="border border-slate-300 px-3 py-2 rounded-sm text-xs font-bold uppercase">{form.status === 'published' ? 'Save changes' : 'Save draft'}</button>
          {form.status === 'published'
            ? <button type="button" disabled={busy} onClick={() => save('draft')} className="border border-amber-400 text-amber-800 px-3 py-2 rounded-sm text-xs font-bold uppercase">Unpublish</button>
            : <button type="button" disabled={busy} onClick={() => save('published')} className="bg-emerald-700 text-white px-4 py-2 rounded-sm text-xs font-bold uppercase">Publish</button>}
        </div>
      </div>
      {msg && <p className="text-sm bg-slate-100 px-3 py-2 rounded-sm">{busy ? <Loader2 size={14} className="inline animate-spin" /> : null} {msg}</p>}

      {preview ? (
        <div className="bg-white border border-slate-200 p-8">
          <h1 className="text-3xl font-serif mb-6">{form.title}</h1>
          {form.coverImage && <img src={mediaUrl(form.coverImage)} alt={form.coverAlt} className="w-full rounded mb-6" />}
          <div className="prose-blog" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      ) : (
        <div className="bg-white border border-slate-200 p-6 space-y-5">
          <Field label="Title (the heading on the page)"><input className={input} value={form.title} onChange={set('title')} placeholder="Hotels near Rani Kamlapati Station: a guide for late-night arrivals" /></Field>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Topic"><select className={input} value={form.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Search phrase it targets"><input className={input} value={form.keyword} onChange={set('keyword')} placeholder="hotel near rani kamlapati station" /></Field>
            <Field label="Ends with"><select className={input} value={form.cta} onChange={set('cta')}>{CTAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          </div>
          <Field label="Google title" hint={<Count value={form.metaTitle} max={60} />}><input className={input} value={form.metaTitle} onChange={set('metaTitle')} placeholder="Leave empty to use the title" /></Field>
          <Field label="Google description" hint={<Count value={form.metaDescription} max={160} />}><textarea className={input} rows={2} value={form.metaDescription} onChange={set('metaDescription')} /></Field>
          <Field label="Short summary (shown on the blog list)"><textarea className={input} rows={2} value={form.excerpt} onChange={set('excerpt')} /></Field>
          <div className="grid sm:grid-cols-[1fr_auto] gap-4 items-end">
            <Field label="Cover photo"><input className={input} value={form.coverImage} onChange={set('coverImage')} placeholder="/uploads/… or upload →" /></Field>
            <label className="inline-flex items-center gap-2 border border-slate-300 px-3 py-2 rounded-sm text-xs font-bold uppercase cursor-pointer"><Upload size={14} /> Upload<input type="file" accept="image/*" className="hidden" onChange={upload} /></label>
          </div>
          <Field label="Describe the photo (for Google Images and blind readers)"><input className={input} value={form.coverAlt} onChange={set('coverAlt')} /></Field>
          <Field label="Article (Markdown: ## for headings, **bold**, - for lists, [text](/booking) for links)">
            <textarea className={`${input} font-mono`} rows={22} value={form.body} onChange={set('body')} />
          </Field>
          <Field label="Tags (comma separated)"><input className={input} value={form.tags} onChange={set('tags')} /></Field>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Questions and answers (optional)</p>
            {form.faqs.map((f, i) => (
              <div key={i} className="mt-2 grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                <input className={input} value={f.q} placeholder="Question" onChange={(e) => setForm((s) => ({ ...s, faqs: s.faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) }))} />
                <input className={input} value={f.a} placeholder="Answer" onChange={(e) => setForm((s) => ({ ...s, faqs: s.faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) }))} />
                <button type="button" onClick={() => setForm((s) => ({ ...s, faqs: s.faqs.filter((_, j) => j !== i) }))} className="p-2 text-red-500" aria-label="Remove question"><Trash2 size={14} /></button>
              </div>
            ))}
            <button type="button" onClick={() => setForm((s) => ({ ...s, faqs: [...s.faqs, { q: '', a: '' }] }))} className="mt-2 text-xs font-bold uppercase text-slate-600">+ Add question</button>
          </div>
          {form.status !== 'published' && (
            <Field label="Web address (optional, set automatically from the title)"><input className={input} value={form.slug} onChange={set('slug')} placeholder="hotel-near-rani-kamlapati-station" /></Field>
          )}
        </div>
      )}
    </div>
  );
};

export default BlogManagement;
