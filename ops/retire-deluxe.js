// One-time: retire the unused "Deluxe Room" type. Its bookings and OTA room-name links move to
// "Double Deluxe Room"; the type is hidden (isActive=false), not deleted, so it can be restored.
// Run inside the backend container: node retire-deluxe.js        (shows what it would do)
//                                   node retire-deluxe.js --apply (does it)
const mongoose = require('mongoose');
const Room = require('./models/Room');
const RoomUnit = require('./models/RoomUnit');
const Booking = require('./models/Booking');
const DailyInventory = require('./models/DailyInventory');
const MailLink = require('./models/MailLink');
const apply = process.argv.includes('--apply');
(async () => {
    await mongoose.connect(process.env.MONGO_URI);
    const old = await Room.findOne({ title: 'Deluxe Room' });
    const target = await Room.findOne({ title: 'Double Deluxe Room' });
    if (!old || !target) { console.log('Types not found', !!old, !!target); process.exit(1); }
    const units = await RoomUnit.countDocuments({ category: old._id });
    const bookings = await Booking.countDocuments({ roomCategory: old._id });
    const open = await Booking.countDocuments({ roomCategory: old._id, status: { $in: ['Pending', 'Confirmed', 'Checked-In'] } });
    const inv = await DailyInventory.countDocuments({ roomCategory: old._id });
    const links = await MailLink.find({ 'roomMap.category': old._id });
    console.log(`Deluxe Room ${old._id}: room numbers ${units}, bookings ${bookings} (open ${open}), inventory days ${inv}, OTA name links ${links.length}`);
    if (units > 0) { console.log('STOP: room numbers are still under Deluxe Room. Move them first.'); process.exit(1); }
    if (!apply) { console.log('Dry run only. Add --apply to make the change.'); process.exit(0); }
    const b = await Booking.updateMany({ roomCategory: old._id }, { $set: { roomCategory: target._id } });
    const d = await DailyInventory.deleteMany({ roomCategory: old._id });
    for (const l of links) { l.roomMap.forEach(m => { if (String(m.category) === String(old._id)) m.category = target._id; }); await l.save(); }
    old.isActive = false; await old.save();
    console.log(`DONE: ${b.modifiedCount} bookings moved to Double Deluxe Room, ${d.deletedCount} inventory days removed, ${links.length} links updated, Deluxe Room hidden.`);
    process.exit(0);
})().catch(e => { console.log('ERROR', e.message); process.exit(1); });
