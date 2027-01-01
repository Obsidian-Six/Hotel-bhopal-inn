// Temporary access for the staff admin login: for a limited time they may correct bookings,
// payments and income/expense entries of a fixed range of days. Everything they do is logged.
const StaffAccess = require('../models/StaffAccess');
const StaffEdit = require('../models/StaffEdit');
const { encrypt } = require('./crypto');

const STAFF_BACK_DAYS = 2; // staff can always work on the last 2 days
const istYmd = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const staffEarliestDay = () => istYmd(Date.now() - STAFF_BACK_DAYS * 86400000);

const activeGrant = () => {
    const now = new Date();
    return StaffAccess.findOne({ stoppedAt: null, startsAt: { $lte: now }, endsAt: { $gt: now } }).sort({ endsAt: -1 }).lean();
};

const inGrant = (grant, day) => !!grant && day >= grant.fromDay && day <= grant.toDay;
// Days staff may work on: the last 2 days as always, plus the granted range while it is open
const staffDayOk = (grant, day) => day >= staffEarliestDay() || inGrant(grant, day);

const isStaff = user => !!user && user.role === 'admin';
const userName = user => `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || 'Staff';

const logStaffEdit = async (user, entry) => {
    try {
        await StaffEdit.create({ ...entry, by: userName(user), email: user?.email || '', details: encrypt(entry.details || '') });
    } catch (e) {
        console.error('[staff-access] could not log a change:', e.message);
    }
};

// 'total: 1200 → 1500, status: Confirmed → Checked-Out' for the fields that differ
const describeChange = (before, after) => Object.keys(after)
    .filter(k => String(before[k] ?? '') !== String(after[k] ?? ''))
    .map(k => `${k}: ${before[k] === '' || before[k] == null ? '(empty)' : before[k]} → ${after[k] === '' || after[k] == null ? '(empty)' : after[k]}`)
    .join(', ');

// Asked for by the owner on 1 Jan 2027: 48 hours from the moment this version first starts,
// for 8 Nov to 31 Dec 2026. The key makes it happen only once, so a restart never renews it.
const openRequestedAccess = async () => {
    const key = 'owner-2027-01-01';
    const now = new Date();
    try {
        const r = await StaffAccess.updateOne({ key }, { $setOnInsert: {
            key, fromDay: '2026-11-08', toDay: '2026-12-31',
            startsAt: now, endsAt: new Date(now.getTime() + 48 * 3600000), grantedBy: 'Owner'
        } }, { upsert: true });
        if (r.upsertedCount) console.log('[staff-access] opened for 48 hours: 2026-11-08 to 2026-12-31');
    } catch (e) {
        if (e.code !== 11000) console.error('[staff-access] could not open access:', e.message);
    }
};

module.exports = { STAFF_BACK_DAYS, istYmd, staffEarliestDay, activeGrant, inGrant, staffDayOk, isStaff, userName, logStaffEdit, describeChange, openRequestedAccess };
