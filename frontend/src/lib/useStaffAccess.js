import { useEffect, useState } from 'react';
import axios from 'axios';
import config from '../config';

const CLOSED = { active: false };

// Temporary access the owner has opened for staff: { active, fromDay, toDay, endsAt }.
// Checked again every minute, and switched off on the dot when the time is over.
export const useStaffAccess = (enabled = true) => {
  const [access, setAccess] = useState(CLOSED);
  useEffect(() => {
    if (!enabled) { setAccess(CLOSED); return undefined; }
    let live = true;
    const load = () => axios.get(`${config.API_URL}/api/staff-access`)
      .then(r => { if (live) setAccess(r.data?.active ? r.data : CLOSED); })
      .catch(() => { /* keep what we had; the server checks every change anyway */ });
    load();
    const t = setInterval(load, 60000);
    return () => { live = false; clearInterval(t); };
  }, [enabled]);
  useEffect(() => {
    if (!access.active) return undefined;
    const t = setTimeout(() => setAccess(CLOSED), Math.min(Math.max(0, new Date(access.endsAt) - Date.now()), 2147483647));
    return () => clearTimeout(t);
  }, [access]);
  return access;
};

export const dayText = ymd => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const timeText = d => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
export const inAccess = (access, day) => !!access?.active && day >= access.fromDay && day <= access.toDay;
