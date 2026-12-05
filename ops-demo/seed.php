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
@chown($DATA . '/dailyops.sqlite', 'www-data'); @chown($UP, 'www-data'); @chown($DATA, 'www-data');
foreach (glob($UP . '/*') ?: [] as $f) @chown($f, 'www-data');
echo "[ops-demo] sample data ready: $n reports\n";
