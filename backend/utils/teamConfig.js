// Staff team updates: sections, update times and the people shown as quick names.
// Times are India time. The owner can ask for changes; they live here so app and papers stay the same.
module.exports = {
    CATS: ['fd_am', 'fd_pm', 'supervisor', 'housekeeping', 'kitchen'],
    KINDS: ['rooms', 'round', 'desk', 'sheet', 'food_bill', 'food_close'],
    PHOTO_REQUIRED: { rooms: 'Please add at least one photo', round: 'Please add at least one photo', sheet: 'Please add the photo of your filled paper', food_close: 'Please add the photo of your filled paper' },
    ISSUE_TYPES: ['Maintenance', 'Water', 'Hot water', 'Electricity', 'AC / TV', 'Room cleaning', 'Washroom', 'Guest complaint', 'Other'],
    SCHEDULE: { fd_am: ['10:00', '13:00'], fd_pm: ['15:00', '19:00'], supervisor: ['11:00', '16:00', '20:00'], housekeeping: ['10:00', '13:00', '17:00'], kitchen: ['22:30'] },
    SHEET_DUE: { fd_am: '17:30', fd_pm: '22:00', supervisor: '20:30', housekeeping: '18:00' },
    GRACE_MIN: 45,
    PEOPLE: { fd_am: ['Alfiya'], fd_pm: ['Vishal'], supervisor: ['Sanjit'], housekeeping: [], kitchen: [] },
    MONEY_TOLERANCE: 100,
};
