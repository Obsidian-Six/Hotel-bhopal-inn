import React from 'react';
import { Link } from 'react-router-dom';
import { DEMO_LOGINS } from '@/lib/demo';

const Card = ({ title, who, login, to, points }) => (
  <div className="bg-white rounded-xl shadow-lg p-6 flex flex-col">
    <p className="text-[11px] font-black uppercase tracking-widest text-amber-600">{who}</p>
    <h2 className="text-2xl font-black text-[#1A2B48] mt-1">{title}</h2>
    <ul className="mt-4 space-y-1.5 text-sm text-slate-600 flex-1">{points.map(p => <li key={p}>— {p}</li>)}</ul>
    <div className="mt-5 bg-slate-50 border rounded-lg p-3 text-sm">
      <div>Email: <b className="select-all">{login.email}</b></div>
      <div>Password: <b className="select-all">{login.password}</b></div>
    </div>
    <Link to={to} className="mt-4 bg-[#1A2B48] text-white text-center py-3 rounded-lg font-black uppercase text-sm">Log in</Link>
  </div>
);

const DemoStart = () => (
  <div className="min-h-screen bg-gradient-to-br from-[#1A2B48] to-[#2d4a7a] px-4 py-10">
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl sm:text-4xl font-black text-white">Hotel management software — live demo</h1>
      <p className="text-slate-200 mt-3 max-w-2xl">A sample hotel with 15 rooms, a month of bookings, money, stock, OTA booking emails and guest reviews. Click around freely: every change resets at 4 AM each night.</p>
      <div className="grid md:grid-cols-2 gap-6 mt-8">
        <Card who="Owner view" title="Super Admin" login={DEMO_LOGINS.owner} to="/super-admin-login"
          points={['Finance audit, cash handover, expenses', 'Front desk analytics and reports', 'Bad review alarms and OTA booking emails', 'Approve corrections (amendments)', 'Room types, rates and inventory calendar']} />
        <Card who="Reception view" title="Staff Admin" login={DEMO_LOGINS.staff} to="/admin-login"
          points={['Front desk: check-in, check-out, room move', 'Collect payment, food bill and KOT', 'Auto checkout and pending dues', 'Fix last 2 days of entries, logged', 'Stock and guest reviews']} />
      </div>
      <p className="text-slate-300 text-xs mt-8">All guests, phone numbers and amounts here are made up. Online payment, password change, email linking and photo uploads are switched off in the demo. <Link to="/rooms" className="underline">See the guest booking website</Link></p>
    </div>
  </div>
);

export default DemoStart;
