import React, { useEffect } from 'react';
import TeamMount from '@/team/TeamMount';

// /team — the one shared link for all staff (no PIN). Staff write their name, pick their section and send updates.
export default function TeamStaff() {
  useEffect(() => {
    document.title = 'Staff updates · Hotel Bhopal Inn';
    let m = document.querySelector('meta[name="robots"]');
    if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.appendChild(m); }
    const before = m.content; m.content = 'noindex, nofollow';
    return () => { m.content = before; };
  }, []);
  return <div className="min-h-screen bg-[#f4f3ef]"><TeamMount mode="staff" /></div>;
}
