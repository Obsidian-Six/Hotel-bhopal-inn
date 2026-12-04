// Demo copy (built with VITE_DEMO=on): sample data, shared logins, resets nightly
export const IS_DEMO = import.meta.env.VITE_DEMO === 'on';
export const DEMO_LOGINS = {
  owner: { email: 'owner@demo.hotel', password: 'Demo@2026' },
  staff: { email: 'frontdesk@demo.hotel', password: 'Demo@2026' }
};
