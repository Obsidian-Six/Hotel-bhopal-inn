import React, { useState } from 'react';
import {
  X, Phone, CalendarDays, BedDouble, AlertTriangle, CheckCircle2, Printer, CalendarPlus, Utensils,
  LogOut, FileEdit, ArrowRightLeft, ClipboardCheck, Wallet, Edit3, CreditCard, Trash2, ShieldCheck,
  ChevronDown, ChevronUp, Plus, History
} from 'lucide-react';

// Guest Journey: one clear screen per booking. Mobile = full screen with a sticky header and big buttons.
const inr = n => '₹' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN');
const fmtD = d => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const fmtDT = d => d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : '';
const dayKey = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const nightsOf = b => {
  if (!b.checkInDate || !b.checkOutDate) return 0;
  return Math.max(0, Math.round((new Date(dayKey(b.checkOutDate) + 'T00:00:00Z') - new Date(dayKey(b.checkInDate) + 'T00:00:00Z')) / 86400000));
};
// Checkout time rule (same as the server): 10 AM on checkout day; 9 PM if check-in and checkout are the same day
export const checkoutDueAt = b => {
  if (!b?.checkInDate || !b?.checkOutDate) return null;
  const cin = dayKey(b.checkInDate), cout = dayKey(b.checkOutDate);
  return new Date(`${cout}T${cin === cout ? '21' : '10'}:00:00+05:30`);
};

const STATUS = {
  'Checked-In': ['In-house', 'bg-emerald-600 text-white'],
  'Confirmed': ['Arriving', 'bg-sky-600 text-white'],
  'Pending': ['Pending', 'bg-amber-500 text-slate-900'],
  'Checked-Out': ['Checked out', 'bg-slate-500 text-white'],
  'Cancelled': ['Cancelled', 'bg-rose-700 text-white']
};

const Btn = ({ icon, label, onClick, tone = 'slate', disabled, big }) => {
  const tones = {
    navy: 'bg-[#1A2B48] text-white hover:bg-[#253d66]',
    green: 'bg-emerald-600 text-white hover:bg-emerald-700',
    red: 'bg-rose-600 text-white hover:bg-rose-700',
    amber: 'bg-amber-500 text-slate-900 hover:bg-amber-600',
    indigo: 'bg-indigo-600 text-white hover:bg-indigo-700',
    cyan: 'bg-cyan-700 text-white hover:bg-cyan-800',
    slate: 'bg-white text-slate-800 border-2 border-slate-200 hover:border-slate-400'
  };
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`${tones[tone]} ${big ? 'py-4 text-sm' : 'py-3 text-xs'} px-3 rounded-lg font-black uppercase tracking-wide flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all disabled:opacity-30 disabled:cursor-not-allowed min-h-[48px]`}>
      {icon}<span className="leading-tight text-left">{label}</span>
    </button>
  );
};

const Section = ({ title, icon, right, children, defaultOpen = true }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
      <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200">
        <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-slate-600">
          {icon}{title}{open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        {right}
      </div>
      {open && <div>{children}</div>}
    </div>
  );
};

const GuestJourney = ({
  booking: b, bookings = [], isSuperAdmin, canEdit, canManagePayments = isSuperAdmin, tempAccess = false, onClose, onSelect,
  onCollect, onCheckIn, onPrint, onExtend, onFood, onCheckout, onOverride, onMoveRoom, onFillInspection,
  onAmend, onEdit, onManagePayments, onDelete, onAddCharge, onEditPayment, onDeletePayment
}) => {
  const f = b.financials || {};
  const extras = f.extraCharges || [];
  const extrasTotal = extras.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const nights = nightsOf(b);
  const roomCharge = (Number(f.totalAmount) || 0) - extrasTotal;
  const balance = Number(f.balance) || 0;
  const [stLabel, stCls] = STATUS[b.status] || [b.status, 'bg-slate-500 text-white'];
  const inHouse = b.status === 'Checked-In';
  const upcoming = b.status === 'Confirmed' || b.status === 'Pending';
  const out = b.status === 'Checked-Out';
  const due = checkoutDueAt(b);
  const overdue = inHouse && due && new Date() >= due;
  const inspectionPending = out && b.roomInspection?.pending;
  const name = `${b.guestDetails?.firstName || ''} ${b.guestDetails?.lastName || ''}`.replace(/\s+/g, ' ').trim() || 'Guest';
  const room = b.roomUnit?.roomNumber;
  const members = b.groupId ? bookings.filter(x => x.groupId === b.groupId) : [];
  const leader = members.find(x => x.groupLeader);

  return (
    <div className="fixed inset-0 bg-[#1A2B48]/90 z-[100] flex items-stretch sm:items-center justify-center sm:p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-slate-100 w-full sm:max-w-5xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col h-full sm:h-auto sm:max-h-[94vh]" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="bg-[#1A2B48] text-white px-4 sm:px-6 py-4 flex items-start gap-3 shrink-0">
          <div className="bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-center min-w-[64px]">
            <div className="text-[9px] font-bold uppercase opacity-70">Room</div>
            <div className="text-xl font-black leading-none mt-0.5">{room || '—'}</div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg sm:text-xl font-black truncate max-w-full">{name}</h3>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${stCls}`}>{stLabel}</span>
              {b.autoCheckedOut && <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-white/15">Auto checkout</span>}
            </div>
            <div className="text-xs text-white/80 mt-1 flex flex-wrap gap-x-3 gap-y-1">
              <span className="flex items-center gap-1"><CalendarDays size={12} />{fmtD(b.checkInDate)} → {fmtD(b.checkOutDate)} · {nights || 'same-day'}{nights ? ` night${nights > 1 ? 's' : ''}` : ''}</span>
              <span className="flex items-center gap-1"><BedDouble size={12} />{b.roomCategory?.title || 'Room'}</span>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="bg-white/10 hover:bg-white/20 p-2 rounded-full shrink-0"><X size={22} /></button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6 space-y-4">
          {/* Alerts */}
          {b.checkoutError && (
            <div className="bg-rose-600 text-white p-4 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3"><AlertTriangle size={26} className="shrink-0" />
                <div><p className="font-black">{b.checkoutError}</p><p className="text-xs opacity-90">Collect the balance before checkout{isSuperAdmin ? ' or use Manager Override' : ''}.</p></div>
              </div>
              <div className="flex gap-2">
                <button onClick={onCollect} className="bg-white text-rose-700 px-4 py-2.5 rounded font-black text-xs uppercase">Collect balance</button>
                {isSuperAdmin && <button onClick={onOverride} className="bg-rose-950 text-white px-4 py-2.5 rounded font-black text-xs uppercase">Manager override</button>}
              </div>
            </div>
          )}
          {overdue && (
            <div className="bg-amber-100 border-2 border-amber-400 text-amber-900 p-3 rounded-lg text-sm font-semibold flex gap-2 items-start">
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <span>Checkout time has passed ({fmtDT(due)}). {balance > 0 ? <>Not checked out automatically because <b>{inr(balance)}</b> is still due — collect it and check out, or extend the stay.</> : 'The software will check this guest out automatically within a few minutes.'}</span>
            </div>
          )}
          {inspectionPending && (
            <div className="bg-amber-100 border-2 border-amber-400 text-amber-900 p-3 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-sm font-semibold flex gap-2"><ClipboardCheck size={18} className="shrink-0" />Checked out automatically — the room inspection is still to be filled.</span>
              <button onClick={onFillInspection} className="bg-amber-500 hover:bg-amber-600 text-slate-900 px-4 py-2.5 rounded font-black text-xs uppercase">Fill inspection</button>
            </div>
          )}

          {/* From the OTA email */}
          {b.otaImport?.importedAt && (
            <div className={`border-2 p-3 rounded-lg text-sm ${b.otaImport.prepaid ? 'bg-emerald-50 border-emerald-400 text-emerald-900' : 'bg-sky-50 border-sky-300 text-sky-900'}`}>
              <div className="flex flex-wrap items-center gap-2 font-black">
                <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-[#1A2B48] text-white">{b.otaPlatform || b.source}</span>
                <span>Booking ID {b.otaReferenceId}</span>
                {b.otaImport.prepaid
                  ? <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-emerald-600 text-white">Prepaid online · don't charge the guest for the room</span>
                  : b.otaImport.paymentNote && <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-amber-500 text-slate-900">{b.otaImport.paymentNote}</span>}
              </div>
              <div className="mt-1 text-xs flex flex-wrap gap-x-4 gap-y-1">
                {b.otaImport.roomTypeText && <span>OTA room: <b>{b.otaImport.roomTypeText}</b></span>}
                {b.otaImport.guestPaid > 0 && <span>Guest paid OTA: <b>{inr(b.otaImport.guestPaid)}</b></span>}
                {b.otaImport.hotelGets > 0 && <span>Hotel gets: <b>{inr(b.otaImport.hotelGets)}</b></span>}
                {b.otaImport.hourly && <span className="font-black">Hourly booking</span>}
              </div>
              {b.otaImport.prepaid && upcoming && <p className="mt-1 text-xs">At check-in the software records the OTA payment by itself.</p>}
              {b.otaImport.needsDetails && <p className="mt-1 text-xs font-black text-amber-800">⚠ {b.otaImport.note || 'Check the extranet for full details.'}</p>}
              {b.otaImport.cancelRequested && <p className="mt-1 text-xs font-black text-rose-700">⚠ Guest asked to cancel for free: reply in the Booking.com extranet within 12 hours.</p>}
              {b.otaImport.lastMessage && <p className="mt-1 text-xs">Guest message: "{b.otaImport.lastMessage}"</p>}
              {b.guestDetails?.phone === 'Not given' && <p className="mt-1 text-xs font-black">Mobile number not shared by the OTA: ask the guest at check-in.</p>}
            </div>
          )}

          {/* Money + guest */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="bg-white rounded-lg border border-slate-200 p-3 text-center"><div className="text-[10px] font-bold uppercase text-slate-400">Total bill</div><div className="text-base sm:text-2xl font-black text-[#1A2B48]">{inr(f.totalAmount)}</div></div>
            <div className="bg-white rounded-lg border border-slate-200 p-3 text-center"><div className="text-[10px] font-bold uppercase text-slate-400">Paid</div><div className="text-base sm:text-2xl font-black text-emerald-600">{inr(f.amountPaid)}</div></div>
            <div className={`rounded-lg border p-3 text-center ${balance > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}><div className={`text-[10px] font-bold uppercase ${balance > 0 ? 'text-rose-400' : 'text-emerald-600'}`}>{balance > 0 ? 'Balance due' : 'Settled'}</div><div className={`text-base sm:text-2xl font-black ${balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{inr(balance)}</div></div>
          </div>

          <div className="bg-white rounded-lg border border-slate-200 p-3 flex flex-wrap items-center gap-2 text-sm">
            {b.guestDetails?.phone && b.guestDetails.phone !== 'Not given' && <a href={`tel:${b.guestDetails.phone}`} className="flex items-center gap-1.5 font-bold text-[#1A2B48] bg-slate-100 px-3 py-1.5 rounded-full"><Phone size={14} />{b.guestDetails.phone}</a>}
            {b.guestDetails?.email && <span className="text-slate-600 text-xs">{b.guestDetails.email}</span>}
            <span className="text-[10px] font-black uppercase bg-amber-100 text-amber-900 px-2 py-1 rounded">Meal: {b.roomPlan || 'EP'}</span>
            <span className="text-[10px] font-black uppercase bg-blue-100 text-blue-900 px-2 py-1 rounded">{b.source || 'Walk-in'}{b.otaReferenceId ? ` #${b.otaReferenceId}` : ''}</span>
            <span className="text-[10px] font-bold text-slate-400 ml-auto">Ref #{b._id.slice(-8).toUpperCase()}</span>
          </div>

          {/* Actions — the next step comes first */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {upcoming && <div className="col-span-2 sm:col-span-3"><Btn big tone="green" icon={<CheckCircle2 size={20} />} label={room ? `Check in to room ${room}` : 'Check in (assign room)'} onClick={onCheckIn} /></div>}
            {balance > 0 && <Btn tone="navy" icon={<Wallet size={18} />} label={`Collect ${inr(balance)}`} onClick={onCollect} />}
            {inHouse && <Btn tone="red" icon={<LogOut size={18} />} label="Check out" onClick={onCheckout} />}
            {inspectionPending && <Btn tone="amber" icon={<ClipboardCheck size={18} />} label="Fill inspection" onClick={onFillInspection} />}
            {(inHouse || upcoming) && <Btn tone="amber" icon={<Utensils size={18} />} label="Food bill · KOT" onClick={onFood} />}
            {(inHouse || upcoming) && <Btn tone="slate" icon={<ArrowRightLeft size={18} />} label="Move room" onClick={onMoveRoom} />}
            {(inHouse || upcoming) && <Btn tone="cyan" icon={<CalendarPlus size={18} />} label="Extend stay" onClick={onExtend} />}
            <Btn tone="indigo" icon={<Printer size={18} />} label="Print bill" onClick={onPrint} />
            {out && <Btn tone="amber" icon={<Utensils size={18} />} label="Food bill" onClick={onFood} />}
          </div>

          {/* Group */}
          {b.groupId && b.groupSize > 1 && (
            <div className="p-3 bg-violet-50 border border-violet-200 rounded-lg">
              <p className="text-[10px] font-black text-violet-700 uppercase mb-2">Group · {b.groupName} · {b.groupSize} rooms</p>
              {leader && <p className="text-sm font-bold text-slate-800 mb-2">Group bill {inr(leader.financials?.totalAmount)} · paid {inr(leader.financials?.amountPaid)} · balance {inr(leader.financials?.balance)}{!b.groupLeader && <span className="block text-xs font-semibold text-violet-700">Collect payments on the group-bill room.</span>}</p>}
              <div className="flex flex-wrap gap-2">
                {members.map(m => (
                  <button key={m._id} type="button" onClick={() => onSelect(m)} className={`text-xs font-bold px-2.5 py-1.5 border rounded ${m._id === b._id ? 'bg-violet-700 text-white border-violet-700' : 'bg-white text-slate-700 border-violet-200'}`}>
                    {m.roomUnit?.roomNumber || m.roomCategory?.title || 'Room'} · {m.status}{m.groupLeader ? ' · bill' : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid lg:grid-cols-2 gap-4">
            {/* Bill */}
            <Section title="Bill" icon={<CreditCard size={14} />} right={<button onClick={onAddCharge} className="text-[11px] font-black uppercase text-indigo-600 flex items-center gap-1"><Plus size={13} />Other charge</button>}>
              <div className="divide-y divide-slate-100 text-sm">
                <div className="flex justify-between gap-3 px-4 py-3">
                  <div><div className="font-semibold text-slate-800">Room charges</div><div className="text-xs text-slate-500">{nights ? `${nights} night${nights > 1 ? 's' : ''}` : 'Same-day stay'}{f.roomTariff ? ` · rate ${inr(f.roomTariff)}/night` : ''}</div></div>
                  <div className="font-bold whitespace-nowrap">{inr(roomCharge)}</div>
                </div>
                {extras.map((c, i) => (
                  <div key={c._id || i} className="flex justify-between gap-3 px-4 py-3">
                    <div className="min-w-0"><div className="text-slate-800 break-words">{c.description}</div><div className="text-[10px] font-black uppercase text-indigo-600 mt-0.5">{c.source}{c.date ? <span className="text-slate-400 font-semibold normal-case"> · {fmtDT(c.date)}</span> : null}</div></div>
                    <div className="font-bold whitespace-nowrap">{inr(c.amount)}</div>
                  </div>
                ))}
                <div className="flex justify-between px-4 py-3 bg-[#1A2B48] text-white font-black"><span>Total</span><span>{inr(f.totalAmount)}</span></div>
              </div>
            </Section>

            {/* Payments */}
            <Section title={`Payments (${(f.paymentHistory || []).length})`} icon={<History size={14} />}>
              {(f.paymentHistory || []).length === 0 ? <p className="text-sm text-slate-400 px-4 py-4">No payments yet.</p> : (
                <div className="divide-y divide-slate-100">
                  {f.paymentHistory.map((p, i) => (
                    <div key={p._id || i} className="flex justify-between items-center gap-2 px-4 py-3">
                      <div className="min-w-0">
                        <div className="text-sm font-black text-emerald-800">{inr(p.amount)} <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded ml-1">{p.mode}</span></div>
                        <div className="text-[11px] text-slate-500">{fmtDT(p.timestamp)}{p.staff ? ` · ${p.staff}` : ''}{p.note ? ` · ${p.note}` : ''}</div>
                      </div>
                      {canManagePayments && (
                        <div className="flex gap-1 shrink-0">
                          <button onClick={() => onEditPayment(i, p)} className="px-2 py-1 text-[10px] font-bold bg-amber-100 text-amber-800 rounded border border-amber-300 uppercase">Edit</button>
                          <button onClick={() => onDeletePayment(i, p)} className="px-2 py-1 text-[10px] font-bold bg-rose-100 text-rose-800 rounded border border-rose-300 uppercase">Delete</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </div>

          {/* Room moves */}
          {(b.roomMoves || []).length > 0 && (
            <Section title={`Room changes (${b.roomMoves.length})`} icon={<ArrowRightLeft size={14} />}>
              <div className="divide-y divide-slate-100">
                {b.roomMoves.map((m, i) => (
                  <div key={m._id || i} className="px-4 py-3 text-sm">
                    <div className="font-black text-[#1A2B48]">{m.fromRoom || '—'} → {m.toRoom} <span className="text-xs font-semibold text-slate-500">· {fmtDT(m.at)}{m.by ? ` · ${m.by}` : ''}</span></div>
                    <div className="text-slate-700"><b>{m.reason}:</b> {m.details}</div>
                    <div className="text-xs text-slate-500">{m.oldRoomStatus ? `Room ${m.fromRoom} set to ${m.oldRoomStatus}. ` : ''}{m.rateMode === 'new' ? `Rate ${inr(m.oldRate)} → ${inr(m.newRate)}/night (${m.rateDiff >= 0 ? '+' : ''}${inr(m.rateDiff)}).` : 'Same rate kept.'}</div>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Checkout & inspection */}
          {(out || b.roomInspection?.inspected) && (
            <Section title="Checkout & room inspection" icon={<ClipboardCheck size={14} />}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 text-xs">
                <div><div className="text-[10px] font-bold uppercase text-slate-400">Checked out</div><div className="font-bold text-slate-800">{b.actualCheckOutTime ? fmtDT(b.actualCheckOutTime) : '—'}{b.autoCheckedOut ? ' (auto)' : ''}</div></div>
                <div><div className="text-[10px] font-bold uppercase text-slate-400">Inspection</div><div className={`font-bold ${b.roomInspection?.inspected ? 'text-emerald-700' : 'text-amber-600'}`}>{b.roomInspection?.inspected ? 'Done' : 'Pending'}</div></div>
                <div><div className="text-[10px] font-bold uppercase text-slate-400">Inspected by</div><div className="font-bold text-slate-800">{b.roomInspection?.inspectedBy || '—'}</div></div>
                <div><div className="text-[10px] font-bold uppercase text-slate-400">Issue found</div><div className={`font-bold ${b.roomInspection?.issueFound ? 'text-rose-600' : 'text-emerald-700'}`}>{b.roomInspection?.inspected ? (b.roomInspection?.issueFound ? 'Yes' : 'No') : '—'}</div></div>
              </div>
              {b.roomInspection?.issueDescription && <p className="mx-4 mb-3 bg-rose-50 border border-rose-200 p-3 rounded text-sm"><b>Damage / missing:</b> {b.roomInspection.issueDescription}{b.roomInspection.damageCharge > 0 ? ` · charge ${inr(b.roomInspection.damageCharge)}` : ''}</p>}
              {b.roomInspection?.remarks && <p className="mx-4 mb-3 text-sm text-slate-600 italic">“{b.roomInspection.remarks}”</p>}
            </Section>
          )}

          {/* More */}
          <Section title="More options" icon={<FileEdit size={14} />} defaultOpen={false}>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Btn tone="slate" icon={<FileEdit size={16} />} label="Amend / request Super Admin" onClick={onAmend} />
              {(isSuperAdmin || canEdit) && <Btn tone="slate" icon={<Edit3 size={16} />} label={isSuperAdmin || tempAccess ? 'Edit booking details' : 'Edit booking (last 2 days)'} onClick={onEdit} />}
              {canManagePayments && <Btn tone="slate" icon={<CreditCard size={16} />} label="Manage payments & modes" onClick={onManagePayments} />}
              {isSuperAdmin && <Btn tone="red" icon={<Trash2 size={16} />} label="Delete booking" onClick={onDelete} />}
            </div>
            {isSuperAdmin && <p className="px-4 pb-3 text-[10px] font-bold uppercase text-amber-700 flex items-center gap-1"><ShieldCheck size={12} />Super Admin controls</p>}
          </Section>
        </div>
      </div>
    </div>
  );
};

export default GuestJourney;
