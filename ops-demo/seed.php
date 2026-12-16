<?php
// DEMO only: wipes the Daily Ops demo database and fills 14 days of sample shift reports.
// Run: php /seed.php   (the container runs it on start and every night at 4 AM)
declare(strict_types=1);
$cfg = require '/var/www/html/config.php';
if (empty($cfg['demo'])) { fwrite(STDERR, "refused: not a demo config\n"); exit(1); }
date_default_timezone_set('Asia/Kolkata');
$DATA = $cfg['data_dir'];
$UP = $DATA . '/uploads';
@mkdir($UP, 0775, true);
@unlink($DATA . '/dailyops.sqlite');
foreach (glob($UP . '/*') ?: [] as $f) @unlink($f);

// Let the app create its tables exactly as it does in real use
$_SERVER['REQUEST_METHOD'] = 'GET';
$pdo = new PDO('sqlite:' . $DATA . '/dailyops.sqlite');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('CREATE TABLE IF NOT EXISTS submissions(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id TEXT UNIQUE, staff_id TEXT NOT NULL, role TEXT NOT NULL, date TEXT NOT NULL,
    data TEXT NOT NULL, photos TEXT NOT NULL, created_at TEXT NOT NULL, received_at TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0, verified_at TEXT, ai TEXT)');
$pdo->exec('CREATE TABLE IF NOT EXISTS attendance(date TEXT, staff_id TEXT, status TEXT, PRIMARY KEY(date, staff_id))');
$pdo->exec('CREATE TABLE IF NOT EXISTS complaints(
    id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, room TEXT NOT NULL, type TEXT NOT NULL,
    details TEXT, source TEXT, reported_by TEXT, hk_staff TEXT, hk_names TEXT, sup_staff TEXT,
    status TEXT NOT NULL DEFAULT \'open\', created_at TEXT NOT NULL)');

mt_srand(7);
$photoSrc = '/var/www/html/icon-512.png';
$n = 0;
$add = function (string $staff, string $role, string $date, array $data, string $time, int $verified = 0) use ($pdo, $UP, $photoSrc, &$n) {
    $n++;
    $photo = "{$date}_{$staff}_demo{$n}.png";
    copy($photoSrc, "$UP/$photo");
    $at = date('c', strtotime("$date $time"));
    $pdo->prepare('INSERT INTO submissions(client_id, staff_id, role, date, data, photos, created_at, received_at, verified) VALUES(?,?,?,?,?,?,?,?,?)')
        ->execute(["demo-$n", $staff, $role, $date, json_encode($data, JSON_UNESCAPED_UNICODE), json_encode([$photo]), $at, $at, $verified]);
};
$rooms = $cfg['rooms'];
$drawer = 1200;
for ($i = 13; $i >= 0; $i--) {
    $d = date('Y-m-d', strtotime("-$i days"));
    $today = $i === 0;
    $ver = $i >= 3 ? 1 : 0;
    // Reception day shift
    $cash = mt_rand(18, 55) * 100; $exp = mt_rand(2, 9) * 100; $hand = $i % 2 ? 0 : 3000;
    $close = $drawer + $cash - $exp - $hand;
    $add('day', 'receptionist', $d, ['shift' => 'Day', 'cash_opening' => $drawer, 'cash' => $cash, 'expenses' => $exp, 'cash_handover' => $hand, 'cash_closing' => $close,
        'upi' => mt_rand(20, 70) * 100, 'card' => mt_rand(0, 2) * 1500, 'ota' => mt_rand(2, 6) * 1300, 'checkins' => mt_rand(3, 8), 'checkouts' => mt_rand(3, 8),
        'occupied' => mt_rand(8, 13), 'water_calls' => $i === 2 ? 2 : 0, 'complaints' => $i === 1 ? 'Room 203 guest said bathroom not clean' : '',
        'neg_review' => $i === 1 ? 'yes' : 'no', 'neg_review_details' => $i === 1 ? 'Booking.com, Nikhil Arora: dirty bathroom, cold breakfast' : '',
        'neg_review_action' => $i === 1 ? 'Replied to it' : '', 'review_asks' => mt_rand(2, 6), 'pos_reviews' => mt_rand(0, 2)], '20:05', $ver);
    $drawer = $close;
    if ($today) break;
    // Night desk (one night missing, one night ₹300 short)
    if ($i !== 4) {
        $ncash = mt_rand(5, 20) * 100; $short = $i === 1 ? 300 : 0;
        $nclose = $drawer + $ncash - 0 - 0 - $short;
        $add('night', 'receptionist', $d, ['shift' => 'Night', 'duty_name' => $i % 3 ? 'Ramesh' : 'Sunil', 'cash_opening' => $drawer, 'cash' => $ncash, 'expenses' => 0,
            'cash_handover' => 0, 'cash_closing' => $nclose, 'upi' => mt_rand(5, 25) * 100, 'card' => 0, 'ota' => mt_rand(0, 3) * 1300, 'checkins' => mt_rand(1, 4),
            'checkouts' => 0, 'occupied' => mt_rand(9, 14), 'water_calls' => 0, 'complaints' => '', 'neg_review' => 'no', 'review_asks' => mt_rand(0, 2), 'pos_reviews' => 0], '23:50', $ver);
        $drawer = $nclose + $short; // owner counted correct cash next morning
    }
    // Housekeeping
    $rs = [];
    foreach ($rooms as $k => $r) $rs[$r] = ['clean', 'occupied', 'occupied', 'dirty', 'clean'][($k + $i) % 5];
    if ($i === 3) $rs['204'] = 'blocked';
    $add('hk', 'housekeeping', $d, ['staff_names' => 'Sita, Mohan', 'rooms' => $rs, 'pump1_start' => '06:10', 'pump1_min' => 60,
        'pump2_start' => $i === 2 ? '' : '17:30', 'pump2_min' => $i === 2 ? '' : ($i === 5 ? 35 : 60), 'geyser_on' => $i === 6 ? '08:40' : '05:45',
        'tank_level' => $i === 2 ? 'Low' : 'Full', 'hotwater' => $i === 6 ? 'no' : 'yes', 'linen' => mt_rand(6, 12), 'issues' => $i === 3 ? 'Room 204 AC leaking water' : ''], '18:30', $ver);
    // Supervisor
    $add('sup', 'supervisor', $d, ['inspected' => mt_rand(6, 10), 'failed' => $i === 1 ? '203' : '', 'tank_level' => $i === 2 ? 'Low' : 'Full', 'hotwater' => $i === 6 ? 'no' : 'yes',
        'staff_present' => mt_rand(6, 8), 'issues' => $i === 6 ? 'Geyser switched on late, guests complained' : ''], '19:15', $ver);
    // Kitchen
    $st = [];
    foreach ($cfg['stock_items'] as $it) {
        $open = $it['min'] * 3; $recv = $i % 3 === 0 ? $it['min'] * 2 : 0; $used = (int)ceil($it['min'] * (1 + ($i % 2)));
        if ($i === 1 && $it['k'] === 'milk') $used = $open + $recv - 2; // milk running low
        $st[$it['k']] = ['opening' => $open, 'received' => $recv, 'used' => $used, 'closing' => $open + $recv - $used];
    }
    $add('kitchen', 'kitchen', $d, ['orders' => mt_rand(12, 30), 'kitchen_sales' => mt_rand(18, 45) * 100, 'stock' => $st, 'wastage' => $i === 4 ? '2 L milk spoiled' : ''], '21:40', $ver);
    foreach (['sup', 'day', 'night', 'hk', 'kitchen'] as $s) {
        $pdo->prepare('INSERT OR REPLACE INTO attendance(date, staff_id, status) VALUES(?,?,?)')->execute([$d, $s, ($i === 4 && $s === 'night') ? 'A' : (($i === 9 && $s === 'hk') ? 'L' : 'P')]);
    }
}
// Guest complaints (cleaning → warning first, then fine)
$c = $pdo->prepare('INSERT INTO complaints(date, room, type, details, source, reported_by, hk_staff, hk_names, sup_staff, status, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
$c->execute([date('Y-m-d', strtotime('-9 days')), '104', 'washroom', 'Hair in washbasin, no soap', 'Guest at desk', 'day', 'hk', 'Sita, Mohan', 'sup', 'open', date('c', strtotime('-9 days'))]);
$c->execute([date('Y-m-d', strtotime('-1 days')), '203', 'cleaning', 'Bathroom not clean at check-in', 'Booking.com review', 'day', 'hk', 'Sita, Mohan', 'sup', 'open', date('c', strtotime('-1 days'))]);
$c->execute([date('Y-m-d', strtotime('-6 days')), '302', 'other', 'TV remote missing', 'Guest call', 'night', 'hk', 'Sita, Mohan', 'sup', 'waived', date('c', strtotime('-6 days'))]);
// Team updates from the shared staff link (by category, names typed by staff)
$pdo->exec('CREATE TABLE IF NOT EXISTS team_updates(
    id INTEGER PRIMARY KEY AUTOINCREMENT, client_id TEXT UNIQUE, category TEXT NOT NULL, kind TEXT NOT NULL,
    date TEXT NOT NULL, by_name TEXT NOT NULL, data TEXT NOT NULL, photos TEXT NOT NULL,
    created_at TEXT NOT NULL, received_at TEXT NOT NULL)');
$pdo->exec('CREATE TABLE IF NOT EXISTS team_issues(
    id INTEGER PRIMARY KEY AUTOINCREMENT, client_id TEXT UNIQUE, category TEXT NOT NULL, date TEXT NOT NULL,
    by_name TEXT NOT NULL, type TEXT NOT NULL, room TEXT, place TEXT, details TEXT, urgent INTEGER NOT NULL DEFAULT 0,
    photos TEXT NOT NULL, created_at TEXT NOT NULL, received_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT \'open\', fixed_at TEXT, fixed_by TEXT, fix_note TEXT, fix_photos TEXT)');
$tu = $pdo->prepare('INSERT INTO team_updates(client_id, category, kind, date, by_name, data, photos, created_at, received_at) VALUES(?,?,?,?,?,?,?,?,?)');
$tn = 0;
$team = function (string $cat, string $kind, string $date, string $time, string $by, array $data, int $photos = 1) use ($tu, $UP, $photoSrc, &$tn) {
    $at = strtotime("$date $time");
    if ($at > time()) return; // nothing from the future
    $tn++;
    $ph = [];
    for ($k = 0; $k < $photos; $k++) { $f = "{$date}_team_demo{$tn}_{$k}.png"; copy($photoSrc, "$UP/$f"); $ph[] = $f; }
    $tu->execute(["team-$tn", $cat, $kind, $date, $by, json_encode($data, JSON_UNESCAPED_UNICODE), json_encode($ph), date('c', $at), date('c', $at)]);
};
$menu = [['Masala tea', 20], ['Coffee', 40], ['Veg sandwich', 90], ['Paneer butter masala', 260], ['Dal tadka', 180], ['Jeera rice', 140], ['Butter roti', 25], ['Veg thali', 220], ['Aloo paratha', 80]];
for ($i = 6; $i >= 0; $i--) {
    $d = date('Y-m-d', strtotime("-$i days"));
    $hkBy = $i % 2 ? 'Sita' : 'Mohan';
    foreach ([['09:40', 0], ['12:50', 1], ['16:55', 2]] as [$t, $k]) {
        if (($i === 2 && $k === 1) || ($i === 4 && $k === 2)) continue; // two missed housekeeping updates
        $rs = [];
        foreach ($rooms as $q => $r) $rs[$r] = ['clean', 'occupied', 'occupied', 'dirty', 'clean'][($q + $i + $k) % 5];
        $team('housekeeping', 'rooms', $d, $i === 5 && $k === 0 ? '10:35' : $t, $k === 2 && $i % 3 === 0 ? 'Alfiya (front desk)' : $hkBy,
            ['rooms' => $rs, 'cleaned' => implode(', ', array_slice($rooms, $k * 3, 3)), 'tank_level' => $i === 1 && $k === 2 ? 'Low' : 'Full', 'hotwater' => 'yes', 'linen' => mt_rand(2, 5)], 2);
    }
    foreach (['10:50', '15:45', '19:50'] as $k => $t) {
        if ($i === 3 && $k === 2) continue;
        $team('supervisor', 'round', $d, $t, 'Sanjit', ['checked' => implode(', ', array_slice($rooms, $k * 4, 4)), 'failed' => $i === 1 && $k === 1 ? '203' : '',
            'common_clean' => $i === 5 && $k === 0 ? 'no' : 'yes', 'tank_level' => 'Full', 'hotwater' => 'yes', 'staff_present' => mt_rand(5, 7), 'notes' => '']);
    }
    foreach ([['fd_am', '09:50', 'Alfiya'], ['fd_am', '12:55', 'Alfiya'], ['fd_pm', '14:50', 'Vishal'], ['fd_pm', '18:55', 'Vishal']] as $k => [$fc, $t, $fb]) {
        if ($i === 2 && $k === 3) continue;
        $team($fc, 'desk', $d, $t, $fb, ['occupied' => mt_rand(8, 13), 'checkins' => mt_rand(0, 4), 'checkouts' => mt_rand(0, 4),
            'cash_drawer' => mt_rand(8, 30) * 100, 'dues' => $k === 1 && $i === 2 ? '205' : '', 'guest_issues' => $i === 1 && $k === 1 ? 'Room 203 asked for extra towels' : '', 'notes' => ''], $k === 1 ? 1 : 0);
    }
    $rc = []; foreach ($rooms as $q => $r) $rc[$r] = ($i === 1 && $r === '203') ? 'issue' : 'ok';
    $rcPart = $rc; if ($i === 2) { unset($rcPart['301'], $rcPart['302']); }
    $ota = ['ota_checked' => $i === 4 ? 'no' : 'yes', 'ota_mmt' => 2499, 'ota_bcom' => $i === 1 ? 2999 : 2499, 'ota_agoda' => 2599, 'ota_compare' => 2300, 'ota_action' => $i === 1 ? 'Booking.com price higher, told owner' : ''];
    $team('fd_am', 'sheet', $d, '17:25', 'Alfiya', ['handover_by' => $i % 2 ? 'Ramesh' : 'Sunil', 'night_checkins' => mt_rand(0, 3), 'night_cash' => mt_rand(0, 15) * 100, 'night_notes' => '',
        'breakfast_guests' => mt_rand(8, 20), 'breakfast_ok' => $i === 3 ? 'no' : 'yes', 'pending_collected' => mt_rand(10, 60) * 100, 'pending_left' => $i === 2 ? '205 ₹1,500' : '',
        'roomcheck' => $rc, 'roomcheck_issue' => $i === 1 ? '203 bathroom smell' : '', 'clean_ok' => 'yes', 'enquiries' => mt_rand(5, 14), 'b2b' => mt_rand(0, 3), 'b2b_notes' => 'Called 2 travel agents, 1 company stay for Jan',
        'bookings_today' => mt_rand(1, 6), 'guests_talked' => mt_rand(4, 12), 'reviews_received' => mt_rand(0, 3), 'reviews_upgraded' => mt_rand(0, 2), 'neg_review' => $i === 1 ? 'yes' : 'no',
        'neg_review_action' => $i === 1 ? 'Nikhil Arora, Booking.com. Called him, gave 10% off next stay' : '', 'review_work' => 'Asked check-out guests for Google review', 'improvement' => 'Fixed loose curtain in lobby'] + $ota, 1);
    if ($i !== 3) $team('fd_pm', 'sheet', $d, '21:50', 'Vishal', ['finance_updated' => $i === 2 ? 'no' : 'yes', 'cash_in_drawer' => mt_rand(10, 30) * 100, 'pending_collected' => mt_rand(0, 30) * 100,
        'food_bills' => mt_rand(3, 6), 'food_all_entered' => 'yes', 'kitchen_clean' => 'yes', 'roomcheck' => $rcPart, 'hygiene_ok' => 'yes', 'maint_done' => 'Changed bulb 2nd floor',
        'maint_pending' => $i === 1 ? 'Room 106 tap' : '', 'enquiries' => mt_rand(2, 8), 'bookings_today' => mt_rand(0, 4)] + $ota, 1);
    $team('supervisor', 'sheet', $d, '20:20', 'Sanjit', ['roomcheck' => $rc, 'lobby_ok' => 'Good', 'stairs_ok' => $i === 5 ? 'Poor' : 'Good', 'washroom_ok' => 'OK', 'terrace_ok' => 'Good', 'kitchen_ok' => 'OK',
        'maint_done' => 'AC 204 checked', 'pump_runs' => 2, 'hotwater' => 'yes', 'staff_present' => mt_rand(5, 7)], 1);
    $team('housekeeping', 'sheet', $d, '17:55', $hkBy, ['staff_names' => 'Sita, Mohan', 'rooms_cleaned' => '103, 104, 105, 201, 202', 'washrooms' => 'yes', 'linen' => mt_rand(4, 9),
        'dust_rooms' => 'yes', 'dust_fans' => $i === 2 ? 'no' : 'yes', 'dust_windows' => 'yes', 'dust_common' => 'yes', 'garbage' => 'yes', 'issues' => '', 'supplies_low' => $i === 0 ? 'Shampoo' : ''], 1);
    $count = mt_rand(3, 6); $sum = 0;
    for ($b = 0; $b < $count; $b++) {
        $items = [];
        foreach (array_rand($menu, 2) as $mi) { $items[] = ['n' => $menu[$mi][0], 'q' => mt_rand(1, 3), 'r' => $menu[$mi][1]]; }
        $tot = array_sum(array_map(fn($x) => $x['q'] * $x['r'], $items)); $sum += $tot;
        $isRoom = $b % 3 !== 2;
        $team('kitchen', 'food_bill', $d, sprintf('%02d:%02d', 9 + $b * 2, 10 + $b * 7), $b % 2 ? 'Vishal' : 'Alfiya', ['bill_no' => (string)(100 + $i * 10 + $b), 'for' => $isRoom ? 'Room guest' : 'Walk-in / restaurant',
            'room' => $isRoom ? $rooms[($b * 5 + $i) % count($rooms)] : null, 'guest' => '', 'items' => $items, 'total' => $tot,
            'payment' => $isRoom ? 'Added to room bill' : ($b % 2 ? 'UPI' : 'Cash'), 'in_cms' => $isRoom ? ($i === 1 && $b === 0 ? 'no' : 'yes') : null], 0);
    }
    if ($i !== 3) $team('kitchen', 'food_close', $d, '22:20', 'Ramesh', ['paper_count' => $i === 1 ? $count + 1 : $count, 'paper_total' => $i === 1 ? $sum + 180 : $sum, 'cash' => 400, 'upi' => 300]);
}
$ti = $pdo->prepare('INSERT INTO team_issues(client_id, category, date, by_name, type, room, place, details, urgent, photos, created_at, received_at, status, fixed_at, fixed_by, fix_note, fix_photos) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
$iss = [
    [5, '11:10', 'housekeeping', 'Sita', 'Water', '', 'Water tank', 'Tank overflow pipe leaking', 0, ['fixed', 5, '16:30', 'Vishal', 'Plumber changed the pipe']],
    [3, '09:30', 'fd_am', 'Alfiya', 'AC / TV', '204', '', 'AC dripping water on the bed', 1, ['fixed', 2, '12:00', 'Vishal', 'AC mechanic cleaned drain']],
    [1, '18:20', 'housekeeping', 'Mohan', 'Maintenance', '106', '', 'Bathroom tap loose, water keeps running', 0, null],
    [0, '08:15', 'fd_am', 'Alfiya', 'Hot water', '203', '', 'Guest says no hot water in shower', 1, null],
];
foreach ($iss as $k => [$ago, $t, $cat, $by, $type, $room, $place, $det, $urg, $fix]) {
    $d = date('Y-m-d', strtotime("-$ago days")); $at = date('c', strtotime("$d $t"));
    if (strtotime("$d $t") > time()) { $d = date('Y-m-d'); $at = date('c', time() - 3600); }
    $f = "{$d}_team_issue{$k}.png"; copy($photoSrc, "$UP/$f");
    $fx = $fix ? date('c', strtotime(date('Y-m-d', strtotime("-{$fix[1]} days")) . ' ' . $fix[2])) : null;
    $ti->execute(["team-issue-$k", $cat, $d, $by, $type, $room, $place, $det, $urg, json_encode([$f]), $at, $at, $fix ? 'fixed' : 'open', $fx, $fix ? $fix[3] : null, $fix ? $fix[4] : null, $fix ? '[]' : null]);
}
file_put_contents($DATA . '/team_key.txt', 'de1110de1110de1110de1110');
@chown($DATA . '/team_key.txt', 'www-data');
@chown($DATA . '/dailyops.sqlite', 'www-data'); @chown($UP, 'www-data'); @chown($DATA, 'www-data');
foreach (glob($UP . '/*') ?: [] as $f) @chown($f, 'www-data');
echo "[ops-demo] sample data ready: $n reports, $tn team updates\n";
