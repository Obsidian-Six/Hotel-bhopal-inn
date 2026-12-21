// Website booking engine: live availability and prices, worked out from the CRM itself.
//
// Rooms free on a night = rooms of that type
//   − bookings already on that night (website, walk-in, phone and every OTA booking in the CRM:
//     Pending, Confirmed or Checked-In; cancelled / no-show / checked-out ones free the room)
//   − rooms blocked or closed in the Inventory Calendar
//   − rooms under repair (today only, like the Room Availability screen).
// If one type is overbooked it uses up rooms of the others, so no type can show more free
// rooms than the hotel has free overall.

const Room = require('../models/Room');
const RoomUnit = require('../models/RoomUnit');
const Booking = require('../models/Booking');
const DailyInventory = require('../models/DailyInventory');
const { applySmartPrices, getSettings, mrpFor } = require('./smartPricing');

// Meal plans: extra per room per night on top of the room rate.
// Offer (Dec 2026): breakfast is free on every booking made on our own website. Room only is not sold
// on the website while the offer runs, so every website booking is saved as CP and the kitchen counts it.
// Switch the offer off with DIRECT_FREE_BREAKFAST=off in .env.
const FREE_BREAKFAST = String(process.env.DIRECT_FREE_BREAKFAST || '').toLowerCase() !== 'off';
const PLANS = FREE_BREAKFAST ? {
    CP: { label: 'Room + free breakfast', short: 'Free breakfast', perNight: 0 },
    MAP: { label: 'Free breakfast + dinner', short: 'Breakfast & dinner', perNight: 400 },
} : {
    EP: { label: 'Room only', short: 'Room only', perNight: 0 },
    CP: { label: 'Room with breakfast', short: 'Breakfast included', perNight: 400 },
    MAP: { label: 'Breakfast + dinner', short: 'Breakfast & dinner', perNight: 800 },
};
const DEFAULT_PLAN = Object.keys(PLANS)[0];
// Extra adult (3rd adult in the room) per night, by plan. Child 5-11 per night. Under 5 free.
// With the offer the extra adult's breakfast is free too, so each plan is ₹400 less.
const EXTRA_ADULT = FREE_BREAKFAST ? { CP: 400, MAP: 600 } : { EP: 400, CP: 800, MAP: 1000 };
const CHILD_RATE = 300;
const BASE_ADULTS = 2;
const MAX_ADULTS = 3;
const MAX_CHILDREN = 2;
const MAX_NIGHTS = 30;
const MAX_DAYS_AHEAD = 365;

const ACTIVE = ['Pending', 'Confirmed', 'Checked-In'];
// "Pay at hotel" is offered only while a room type is less than this % booked on every night
// of the stay. Busier dates are prepaid online only. Change with PAY_AT_HOTEL_MAX_OCCUPANCY in .env.
const PAY_AT_HOTEL_MAX_OCCUPANCY = Math.min(100, Math.max(0, Number(process.env.PAY_AT_HOTEL_MAX_OCCUPANCY) || 50));
const DAY = 86400000;

const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(`${s}T00:00:00Z`));
const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const utcYmd = d => new Date(d).toISOString().slice(0, 10);
// Booking dates are saved in different ways (website: UTC midnight, OTA import: noon India time,
// front desk: the real time). The India-time calendar day is right for all of them.
const istYmd = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const nightsBetween = (checkIn, checkOut) => {
    const out = [];
    for (let d = checkIn; d < checkOut && out.length <= MAX_NIGHTS + 1; d = addDays(d, 1)) out.push(d);
    return out;
};

function checkStay(checkIn, checkOut) {
    if (!isYmd(checkIn) || !isYmd(checkOut)) return 'Please choose check-in and check-out dates.';
    const today = todayIST();
    if (checkIn < today) return 'Check-in date is in the past.';
    if (checkOut <= checkIn) return 'Check-out must be after check-in.';
    if (checkIn > addDays(today, MAX_DAYS_AHEAD)) return 'Bookings open up to one year ahead.';
    if (nightsBetween(checkIn, checkOut).length > MAX_NIGHTS) return `For stays longer than ${MAX_NIGHTS} nights please call or WhatsApp us.`;
    return null;
}

// Free rooms per type per night for the given nights (YYYY-MM-DD, India time).
async function loadInventory(nights, { roomIds } = {}) {
    const first = nights[0];
    const afterLast = addDays(nights[nights.length - 1], 1);
    const allRooms = await Room.find({ isActive: true }).lean();
    const rooms = roomIds ? allRooms.filter(r => roomIds.map(String).includes(String(r._id))) : allRooms;
    const units = await RoomUnit.find({ roomNumber: { $not: /^test/i } }).select('category status').lean();
    // A little wider than the range, so stays saved in India time are not missed; filtered per night below.
    const bookings = await Booking.find({
        status: { $in: ACTIVE },
        checkInDate: { $lt: new Date(Date.parse(`${afterLast}T00:00:00Z`) + DAY) },
        checkOutDate: { $gt: new Date(Date.parse(`${first}T00:00:00Z`) - DAY) },
    }).select('roomCategory checkInDate checkOutDate').lean();
    const overrides = await DailyInventory.find({
        date: { $gte: new Date(`${first}T00:00:00.000Z`), $lt: new Date(`${afterLast}T00:00:00.000Z`) },
    }).lean();

    const today = todayIST();
    const stays = bookings.map(b => ({ cat: String(b.roomCategory), from: istYmd(b.checkInDate), to: istYmd(b.checkOutDate) }));

    // grid[night][roomId] = { price, priceSource, free, closed, booked, blocked, rooms }
    const grid = {};
    const hotel = {};
    for (const night of nights) {
        const row = {};
        let hotelRooms = 0, hotelUsed = 0;
        for (const room of allRooms) {
            const id = String(room._id);
            const myUnits = units.filter(u => String(u.category) === id);
            const physical = myUnits.length || Number(room.details?.noOfRooms) || 0;
            const o = overrides.find(x => String(x.roomCategory) === id && utcYmd(x.date) === night);
            let sellable = physical;
            if (o && o.roomsToSell !== null && o.roomsToSell !== undefined) sellable = Math.min(physical, Math.max(0, Number(o.roomsToSell) || 0));
            const closed = !!(o && o.status === 'Closed');
            const blocked = Number(o?.blockedCount) || 0;
            const repair = night === today ? myUnits.filter(u => u.status === 'Maintenance').length : 0;
            const booked = stays.filter(s => s.cat === id && s.from <= night && s.to > night).length;
            const free = closed ? 0 : Math.max(0, sellable - booked - blocked - repair);
            const manual = !!(o && o.price !== null && o.price !== undefined);
            const price = manual ? Number(o.price) : Number(room.details?.startingPrice) || 0;
            row[id] = { price, priceSource: manual ? 'manual' : 'standard', free, closed, booked, blocked, rooms: physical };
            hotelRooms += physical;
            hotelUsed += booked + blocked + repair;
        }
        const hotelFree = Math.max(0, hotelRooms - hotelUsed);
        for (const id of Object.keys(row)) row[id].free = Math.min(row[id].free, hotelFree);
        grid[night] = row;
        hotel[night] = { used: hotelUsed, rooms: hotelRooms };
    }
    // Smart pricing: follow the lowest platform price on quiet nights (prices typed by hand win).
    await applySmartPrices({ nights, rooms: allRooms, grid, hotel });
    return { rooms, grid };
}

// Pay at hotel only when the room type is under the occupancy limit on every night of the stay.
const payAtHotelAllowed = (cells) => cells.every(c => c.rooms > 0 && (c.booked / c.rooms) * 100 < PAY_AT_HOTEL_MAX_OCCUPANCY);

function priceStay({ nightly, plan, adults, children }) {
    const n = nightly.length;
    const roomRate = nightly.reduce((a, x) => a + x.price, 0);
    const mealPlan = (PLANS[plan]?.perNight || 0) * n;
    const extraAdults = Math.max(0, adults - BASE_ADULTS);
    const extraAdult = extraAdults * (EXTRA_ADULT[plan] || 0) * n;
    const child = children * CHILD_RATE * n;
    const roomTotal = roomRate + mealPlan;
    return {
        roomRate, mealPlan, roomTotal,
        extraAdults, extraAdult, child,
        extraPersons: extraAdult + child,
        total: roomTotal + extraAdult + child,
        perNight: Math.round((roomTotal + extraAdult + child) / n),
    };
}

// "MRP": the crossed-out price shown above the real one. Only the room rate is marked up; meals and extra
// guests are added at their normal price, so the saving shown is the room discount only.
function withMrp(priced, nightly, settings) {
    const mrpRoom = nightly.reduce((a, x) => a + mrpFor(x.price, settings), 0);
    const mrp = mrpRoom > priced.roomRate ? priced.total + (mrpRoom - priced.roomRate) : 0;
    return { ...priced, mrp, saving: mrp ? mrp - priced.total : 0 };
}

// Tonight's website price (smart pricing and hand-set prices included) and its crossed-out MRP, per room type.
async function tonightPrices() {
    const today = todayIST();
    const { grid } = await loadInventory([today]);
    const settings = await getSettings();
    const out = {};
    for (const [id, c] of Object.entries(grid[today])) out[id] = { price: c.price, mrp: mrpFor(c.price, settings) };
    return out;
}

const cleanGuests = (adults, children, infants) => ({
    adults: Math.min(MAX_ADULTS, Math.max(1, parseInt(adults, 10) || 2)),
    children: Math.min(MAX_CHILDREN, Math.max(0, parseInt(children, 10) || 0)),
    infants: Math.min(3, Math.max(0, parseInt(infants, 10) || 0)),
});

// Every room type for a stay: photos, details, free rooms, and the price of each meal plan.
async function searchStay({ checkIn, checkOut, adults, children }) {
    const err = checkStay(checkIn, checkOut);
    if (err) return { error: err };
    const g = cleanGuests(adults, children);
    const nights = nightsBetween(checkIn, checkOut);
    const { rooms, grid } = await loadInventory(nights);
    const settings = await getSettings();

    const list = rooms.map(room => {
        const id = String(room._id);
        const nightly = nights.map(d => ({ date: d, price: grid[d][id].price, free: grid[d][id].free }));
        const roomsLeft = Math.min(...nightly.map(x => x.free));
        const payAtHotel = roomsLeft > 0 && payAtHotelAllowed(nights.map(d => grid[d][id]));
        const soldOutNights = nightly.filter(x => x.free <= 0).map(x => x.date);
        const plans = Object.keys(PLANS).map(code => withMrp({ code, label: PLANS[code].label, short: PLANS[code].short, ...priceStay({ nightly, plan: code, ...g }) }, nightly, settings));
        const cut = Number(room.details?.cutPrice) || 0;
        return {
            _id: id,
            category: room.category,
            title: room.title,
            description: room.description,
            images: room.images || [],
            amenities: room.amenities || [],
            tags: room.tags || [],
            details: {
                bedType: room.details?.bedType || '',
                view: room.details?.view || '',
                maxOccupancy: room.details?.maxOccupancy || '',
            },
            available: roomsLeft > 0,
            roomsLeft: Math.max(0, roomsLeft),
            payAtHotel,
            soldOutNights,
            nightly: nightly.map(({ date, price }) => ({ date, price })),
            fromPrice: Math.min(...nightly.map(x => x.price)),
            cutPrice: cut > Math.max(...nightly.map(x => x.price)) ? cut : 0,
            plans,
        };
    }).sort((a, b) => (b.available - a.available) || (a.fromPrice - b.fromPrice));

    return { checkIn, checkOut, nights: nights.length, guests: g, rooms: list, today: todayIST() };
}

// One room type + plan for a stay, for the booking itself. Same numbers the guest was shown.
async function quoteStay({ roomCategory, checkIn, checkOut, plan, adults, children }) {
    const err = checkStay(checkIn, checkOut);
    if (err) return { error: err };
    if (!PLANS[plan]) plan = DEFAULT_PLAN;
    const g = cleanGuests(adults, children);
    const nights = nightsBetween(checkIn, checkOut);
    const { rooms, grid } = await loadInventory(nights, { roomIds: [roomCategory] });
    const room = rooms[0];
    if (!room) return { error: 'This room type is not available for booking.' };
    const settings = await getSettings();
    const id = String(room._id);
    const nightly = nights.map(d => ({ date: d, price: grid[d][id].price, free: grid[d][id].free }));
    const roomsLeft = Math.max(0, Math.min(...nightly.map(x => x.free)));
    return {
        room, plan, planLabel: PLANS[plan].label, ...g,
        nights: nights.length, nightly,
        available: roomsLeft > 0, roomsLeft,
        payAtHotel: roomsLeft > 0 && payAtHotelAllowed(nights.map(d => grid[d][id])),
        ...withMrp(priceStay({ nightly, plan, ...g }), nightly, settings),
    };
}

// Lowest price and free rooms per night, for the date strip / homepage availability.
async function calendar(from, days) {
    const today = todayIST();
    if (!isYmd(from) || from < today) from = today;
    days = Math.min(60, Math.max(1, parseInt(days, 10) || 14));
    const nights = Array.from({ length: days }, (_, i) => addDays(from, i));
    const { rooms, grid } = await loadInventory(nights);
    return {
        from, today,
        days: nights.map(d => {
            const types = rooms.map(r => ({ id: String(r._id), title: r.title, price: grid[d][String(r._id)].price, free: grid[d][String(r._id)].free }));
            const open = types.filter(t => t.free > 0);
            return {
                date: d,
                free: open.reduce((a, t) => a + t.free, 0),
                fromPrice: open.length ? Math.min(...open.map(t => t.price)) : null,
                types,
            };
        }),
    };
}

module.exports = {
    PLANS, EXTRA_ADULT, PAY_AT_HOTEL_MAX_OCCUPANCY, CHILD_RATE, MAX_ADULTS, MAX_CHILDREN, MAX_NIGHTS,
    checkStay, searchStay, quoteStay, calendar, loadInventory, tonightPrices, nightsBetween, todayIST, addDays,
};
