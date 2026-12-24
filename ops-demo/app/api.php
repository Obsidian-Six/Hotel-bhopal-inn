<?php
// Daily Ops — JSON API. Needs PHP 7.4+ with pdo_sqlite (and curl for AI reading).
declare(strict_types=1);

$cfg = require __DIR__ . '/config.php';
date_default_timezone_set($cfg['timezone'] ?? 'Asia/Kolkata');

$https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
ini_set('session.gc_maxlifetime', (string)(60 * 60 * 24 * 30));
session_name('dailyops');
session_set_cookie_params([
    'lifetime' => 60 * 60 * 24 * 30, 'path' => '/', 'httponly' => true,
    'samesite' => 'Lax', 'secure' => $https,
]);
session_start();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$DATA = rtrim($cfg['data_dir'] ?? (__DIR__ . '/data'), '/');
$UP = $DATA . '/uploads';
if (!is_dir($UP) && !@mkdir($UP, 0775, true)) fail('Cannot create data folder. Check folder permissions.', 500);
if (!file_exists($DATA . '/.htaccess')) @file_put_contents($DATA . '/.htaccess', "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n");

const TEAM_CATS = ['fd_am', 'fd_pm', 'supervisor', 'housekeeping', 'kitchen'];
const TEAM_KINDS = ['rooms', 'round', 'desk', 'sheet', 'food_bill', 'food_close'];
const ISSUE_TYPES = ['Maintenance', 'Water', 'Hot water', 'Electricity', 'AC / TV', 'Room cleaning', 'Washroom', 'Guest complaint', 'Other'];
const ROLES = ['admin', 'manager', 'supervisor', 'receptionist', 'housekeeping', 'kitchen'];

// ---------------- helpers ----------------
function out($x, int $code = 200): void { http_response_code($code); echo json_encode($x, JSON_UNESCAPED_UNICODE); exit; }
function fail(string $msg, int $code = 400): void { out(['error' => $msg], $code); }

function db(): PDO {
    static $pdo = null;
    global $DATA;
    if ($pdo) return $pdo;
    $pdo = new PDO('sqlite:' . $DATA . '/dailyops.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA journal_mode=WAL');
    $pdo->exec('CREATE TABLE IF NOT EXISTS submissions(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id TEXT UNIQUE, staff_id TEXT NOT NULL, role TEXT NOT NULL, date TEXT NOT NULL,
        data TEXT NOT NULL, photos TEXT NOT NULL, created_at TEXT NOT NULL, received_at TEXT NOT NULL,
        verified INTEGER NOT NULL DEFAULT 0, verified_at TEXT, ai TEXT)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS ix_sub_date ON submissions(date)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS attendance(date TEXT, staff_id TEXT, status TEXT, PRIMARY KEY(date, staff_id))');
    $pdo->exec('CREATE TABLE IF NOT EXISTS login_fail(ip TEXT, at INTEGER)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS complaints(
        id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, room TEXT NOT NULL, type TEXT NOT NULL,
        details TEXT, source TEXT, reported_by TEXT, hk_staff TEXT, hk_names TEXT, sup_staff TEXT,
        status TEXT NOT NULL DEFAULT \'open\', created_at TEXT NOT NULL)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS ix_comp_date ON complaints(date)');
    // Team updates: the shared staff link. Filled by category (front desk, supervisor, housekeeping, kitchen), not by login.
    $pdo->exec('CREATE TABLE IF NOT EXISTS team_updates(
        id INTEGER PRIMARY KEY AUTOINCREMENT, client_id TEXT UNIQUE, category TEXT NOT NULL, kind TEXT NOT NULL,
        date TEXT NOT NULL, by_name TEXT NOT NULL, data TEXT NOT NULL, photos TEXT NOT NULL,
        created_at TEXT NOT NULL, received_at TEXT NOT NULL)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS ix_tu_date ON team_updates(date)');
    $pdo->exec('CREATE TABLE IF NOT EXISTS team_issues(
        id INTEGER PRIMARY KEY AUTOINCREMENT, client_id TEXT UNIQUE, category TEXT NOT NULL, date TEXT NOT NULL,
        by_name TEXT NOT NULL, type TEXT NOT NULL, room TEXT, place TEXT, details TEXT, urgent INTEGER NOT NULL DEFAULT 0,
        photos TEXT NOT NULL, created_at TEXT NOT NULL, received_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT \'open\', fixed_at TEXT, fixed_by TEXT, fix_note TEXT, fix_photos TEXT)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS ix_ti_status ON team_issues(status)');
    return $pdo;
}

function staff_by_id(?string $id): ?array {
    global $cfg;
    foreach ($cfg['staff'] as $s) if ($s['id'] === $id) return $s;
    return null;
}
// ---- shared team link: one secret link for all staff, kept in the data folder so the owner can change it ----
function team_key(): string {
    global $DATA;
    $f = $DATA . '/team_key.txt';
    $k = is_file($f) ? trim((string)file_get_contents($f)) : '';
    if (!preg_match('/^[a-f0-9]{24,64}$/', $k)) { $k = bin2hex(random_bytes(12)); file_put_contents($f, $k); }
    return $k;
}
const TEAM_ME = ['id' => 'team', 'name' => 'Hotel team', 'role' => 'team'];
function me(): ?array {
    if (!empty($_SESSION['team'])) return hash_equals(hash('sha256', team_key()), (string)$_SESSION['team']) ? TEAM_ME : null;
    return staff_by_id($_SESSION['staff_id'] ?? null);
}
function need_login(): array { $m = me(); if (!$m) fail('Please log in again', 401); return $m; }
function need_admin(): array { $m = need_login(); if ($m['role'] !== 'admin') fail('Only the owner can do this', 403); return $m; }
function need_post(): void { if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Use POST', 405); }
function body(): array { $j = json_decode(file_get_contents('php://input') ?: 'null', true); return is_array($j) ? $j : []; }
function pub_staff(array $s): array { return ['id' => $s['id'], 'name' => $s['name'], 'role' => $s['role'], 'shift' => (string)($s['shift'] ?? '')]; }
function valid_date($d): string {
    if (!is_string($d) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) || !strtotime($d)) fail('Bad date');
    return $d;
}
function row_out(array $r): array {
    $r['id'] = (int)$r['id'];
    $r['verified'] = (int)$r['verified'];
    $r['data'] = json_decode($r['data'], true) ?: new stdClass();
    $r['photos'] = json_decode($r['photos'], true) ?: [];
    $r['ai'] = $r['ai'] ? json_decode($r['ai'], true) : null;
    return $r;
}
function team_schedule(): array {
    global $cfg;
    $def = ['fd_am' => ['10:00', '13:00'], 'fd_pm' => ['15:00', '19:00'], 'supervisor' => ['11:00', '16:00', '20:00'],
            'housekeeping' => ['10:00', '13:00', '17:00'], 'kitchen' => ['22:30']];
    $c = is_array($cfg['team_schedule'] ?? null) ? $cfg['team_schedule'] : [];
    $out = [];
    foreach (TEAM_CATS as $k) {
        $list = array_values(array_filter((array)($c[$k] ?? $def[$k]), fn($t) => is_string($t) && preg_match('/^\d{2}:\d{2}$/', $t)));
        sort($list); $out[$k] = $list;
    }
    return $out;
}
function need_team(): array {
    $m = need_login();
    if ($m['role'] === 'admin') fail('Open the staff link to send updates', 403);
    return $m;
}
// Calls the hotel CMS write API (/api/ops/...) with the Daily Ops key. Returns [http code, decoded JSON or null].
function cms_call(string $method, string $path, ?array $body = null, string $by = ''): array {
    global $cfg;
    $key = (string)($cfg['cms_key'] ?? '');
    $base = rtrim((string)($cfg['cms_api_url'] ?? ''), '/');
    if ($key === '' || $base === '' || !function_exists('curl_init')) return [0, null];
    if ($body !== null) $body['by'] = $by;
    $url = $base . $path . ($body === null && $by !== '' ? (strpos($path, '?') === false ? '?' : '&') . 'by=' . rawurlencode($by) : '');
    $ch = curl_init($url);
    $h = ['X-Integration-Key: ' . $key, 'Accept: application/json'];
    $o = [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_CUSTOMREQUEST => $method];
    if ($body !== null) { $h[] = 'Content-Type: application/json'; $o[CURLOPT_POSTFIELDS] = json_encode($body, JSON_UNESCAPED_UNICODE); }
    $o[CURLOPT_HTTPHEADER] = $h;
    curl_setopt_array($ch, $o);
    $res = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    $j = $res === false ? null : json_decode((string)$res, true);
    return [$res === false ? 0 : $code, is_array($j) ? $j : null];
}
function clean_name($v): string {
    $n = trim(preg_replace('/\s+/', ' ', (string)$v));
    return mb_substr($n, 0, 40);
}
function save_photos(array $list, string $date, string $tag, int $max): array {
    global $UP;
    $photos = [];
    foreach (array_slice($list, 0, $max) as $p) {
        if (!is_string($p) || !preg_match('#^data:image/(jpeg|png|webp);base64,(.+)$#s', $p, $mm)) continue;
        $bin = base64_decode($mm[2], true);
        if ($bin === false || strlen($bin) > 8 * 1024 * 1024 || !@getimagesizefromstring($bin)) continue;
        $ext = $mm[1] === 'jpeg' ? 'jpg' : $mm[1];
        $name = $date . '_' . $tag . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
        file_put_contents($UP . '/' . $name, $bin);
        $photos[] = $name;
    }
    return $photos;
}
function client_time($v): string {
    $ts = strtotime((string)$v);
    return ($ts && $ts <= time() + 300 && $ts >= time() - 8 * 86400) ? date('c', $ts) : date('c');
}
function tu_out(array $r): array {
    $r['id'] = (int)$r['id'];
    $r['data'] = json_decode($r['data'], true) ?: new stdClass();
    $r['photos'] = json_decode($r['photos'], true) ?: [];
    return $r;
}
function ti_out(array $r): array {
    $r['id'] = (int)$r['id'];
    $r['urgent'] = (int)$r['urgent'];
    $r['photos'] = json_decode($r['photos'], true) ?: [];
    $r['fix_photos'] = $r['fix_photos'] ? (json_decode($r['fix_photos'], true) ?: []) : [];
    return $r;
}
function client_ip(): string { return $_SERVER['REMOTE_ADDR'] ?? '0'; }

// ---------------- routes ----------------
$a = $_GET['a'] ?? '';
try {
switch ($a) {

case 'config':
    out(['config' => [
        'hotel_name' => $cfg['hotel_name'],
        'eod_cutoff' => $cfg['eod_cutoff'] ?? '22:30',
        'money_tolerance' => (float)($cfg['money_tolerance'] ?? 100),
        'rooms' => array_values(array_map('strval', $cfg['rooms'])),
        'stock_items' => $cfg['stock_items'],
        'staff' => array_map('pub_staff', $cfg['staff']),
        'ai_enabled' => !empty($cfg['anthropic_api_key']),
        'cms_enabled' => !empty($cfg['cms_key']),
        'penalty_amount' => (int)($cfg['penalty_amount'] ?? 500),
        'warning_window_days' => (int)($cfg['warning_window_days'] ?? 30),
        'demo' => !empty($cfg['demo']),
        // Times each team category must send its main update (owner sees missed ones). Change in config.php: 'team_schedule'.
        'team_schedule' => team_schedule(),
        'team_grace_min' => (int)($cfg['team_grace_min'] ?? 45),
        'issue_types' => ISSUE_TYPES,
        // When each person's daily paper (photo + numbers) is due. Change in config.php: 'team_sheet_due'.
        'team_sheet_due' => array_merge(['fd_am' => '17:30', 'fd_pm' => '22:00', 'supervisor' => '20:30', 'housekeeping' => '18:00'],
            is_array($cfg['team_sheet_due'] ?? null) ? $cfg['team_sheet_due'] : []),
        // Names shown as quick picks on the staff link (staff can still type any name). Change in config.php: 'team_people'.
        'team_people' => is_array($cfg['team_people'] ?? null) ? $cfg['team_people']
            : ['fd_am' => [], 'fd_pm' => [], 'supervisor' => [], 'housekeeping' => [], 'kitchen' => []],
    ]]);

case 'manifest':
    // App icon details for phones on the staff link. The icon opens with the key, so staff are not asked for a PIN.
    $k = preg_replace('/[^a-zA-Z0-9]/', '', (string)($_GET['k'] ?? ''));
    $mf = json_decode((string)file_get_contents(__DIR__ . '/manifest.webmanifest'), true);
    if (!is_array($mf)) fail('App details not found', 500);
    $mf['id'] = '/';
    if ($k !== '') $mf['start_url'] = './?k=' . $k;
    out($mf);

case 'me':
    $m = me();
    out(['me' => $m ? pub_staff($m) : null]);

case 'login':
    need_post();
    $b = body();
    $ip = client_ip();
    $since = time() - 15 * 60;
    db()->prepare('DELETE FROM login_fail WHERE at < ?')->execute([$since]);
    $st = db()->prepare('SELECT COUNT(*) FROM login_fail WHERE ip = ?');
    $st->execute([$ip]);
    if ((int)$st->fetchColumn() >= 10) fail('Too many wrong PINs. Try again in 15 minutes.', 429);
    $s = staff_by_id((string)($b['staff_id'] ?? ''));
    if (!$s || !hash_equals((string)$s['pin'], (string)($b['pin'] ?? ''))) {
        db()->prepare('INSERT INTO login_fail(ip, at) VALUES(?, ?)')->execute([$ip, time()]);
        usleep(600000);
        fail('Wrong PIN', 401);
    }
    session_regenerate_id(true);
    unset($_SESSION['team']);
    $_SESSION['staff_id'] = $s['id'];
    out(['me' => pub_staff($s)]);

case 'logout':
    need_post();
    $_SESSION = [];
    session_destroy();
    out(['ok' => true]);

case 'submit':
    need_post();
    $m = need_login();
    if ($m['role'] === 'admin') fail('The owner account does not submit EODs');
    if ($m['role'] === 'team') fail('Use the team update forms');
    $b = body();
    $cid = preg_replace('/[^a-zA-Z0-9-]/', '', (string)($b['client_id'] ?? ''));
    if ($cid === '') fail('Missing form id');
    $st = db()->prepare('SELECT id FROM submissions WHERE client_id = ?');
    $st->execute([$cid]);
    if ($dup = $st->fetchColumn()) out(['ok' => true, 'id' => (int)$dup, 'duplicate' => true]);

    $date = valid_date($b['date'] ?? '');
    $today = date('Y-m-d');
    if ($date > $today || $date < date('Y-m-d', strtotime('-7 days'))) fail('EOD date must be within the last 7 days');
    if (!is_array($b['data'] ?? null)) fail('Form is empty');
    if (!empty($m['shift'])) $b['data']['shift'] = $m['shift']; // Day login files day reports, Night Desk files night reports
    if (($b['data']['shift'] ?? '') === 'Night' && trim((string)($b['data']['duty_name'] ?? '')) === '') fail('Write the name of the person on night duty');
    $data = json_encode($b['data'], JSON_UNESCAPED_UNICODE);
    if (strlen($data) > 200000) fail('Form is too large');

    global $UP;
    $photos = [];
    foreach (array_slice((array)($b['photos'] ?? []), 0, 4) as $p) {
        if (!is_string($p) || !preg_match('#^data:image/(jpeg|png|webp);base64,(.+)$#s', $p, $mm)) continue;
        $bin = base64_decode($mm[2], true);
        if ($bin === false || strlen($bin) > 8 * 1024 * 1024 || !@getimagesizefromstring($bin)) continue;
        $ext = $mm[1] === 'jpeg' ? 'jpg' : $mm[1];
        $name = $date . '_' . preg_replace('/[^a-z0-9]/', '', $m['id']) . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
        file_put_contents($UP . '/' . $name, $bin);
        $photos[] = $name;
    }
    if (!$photos) fail('Please attach the photo of the paper sheet');

    $created = (string)($b['created_at'] ?? '');
    $ts = strtotime($created);
    $created = ($ts && $ts <= time() + 300) ? date('c', $ts) : date('c');

    db()->prepare('INSERT INTO submissions(client_id, staff_id, role, date, data, photos, created_at, received_at)
                   VALUES(?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$cid, $m['id'], $m['role'], $date, $data, json_encode($photos), $created, date('c')]);
    out(['ok' => true, 'id' => (int)db()->lastInsertId()]);

case 'mine':
    $m = need_login();
    $st = db()->prepare('SELECT * FROM submissions WHERE staff_id = ? ORDER BY created_at DESC LIMIT 10');
    $st->execute([$m['id']]);
    out(['subs' => array_map('row_out', $st->fetchAll())]);

case 'day':
    $m = need_admin();
    $date = valid_date($_GET['date'] ?? '');
    $prev = date('Y-m-d', strtotime($date . ' -1 day'));
    $st = db()->prepare('SELECT * FROM submissions WHERE date IN (?, ?) ORDER BY created_at');
    $st->execute([$date, $prev]);
    $subs = []; $prevSubs = [];
    foreach ($st->fetchAll() as $r) { $r = row_out($r); if ($r['date'] === $date) $subs[] = $r; else $prevSubs[] = $r; }
    $st = db()->prepare('SELECT staff_id, status FROM attendance WHERE date = ?');
    $st->execute([$date]);
    $att = new stdClass();
    foreach ($st->fetchAll() as $r) $att->{$r['staff_id']} = $r['status'];
    out(['date' => $date, 'subs' => $subs, 'prev' => $prevSubs, 'attendance' => $att]);

case 'month':
    need_admin();
    $mo = (string)($_GET['m'] ?? '');
    if (!preg_match('/^\d{4}-\d{2}$/', $mo)) fail('Bad month');
    $st = db()->prepare('SELECT staff_id, date, created_at FROM submissions WHERE date LIKE ?');
    $st->execute([$mo . '-%']);
    $subs = $st->fetchAll();
    $st = db()->prepare('SELECT date, staff_id, status FROM attendance WHERE date LIKE ?');
    $st->execute([$mo . '-%']);
    out(['subs' => $subs, 'attendance' => $st->fetchAll()]);

case 'verify':
    need_post(); need_admin();
    $b = body();
    $v = !empty($b['verified']) ? 1 : 0;
    db()->prepare('UPDATE submissions SET verified = ?, verified_at = ? WHERE id = ?')
        ->execute([$v, $v ? date('c') : null, (int)($b['id'] ?? 0)]);
    out(['ok' => true]);

case 'attendance':
    need_post(); need_admin();
    $b = body();
    $date = valid_date($b['date'] ?? '');
    $sid = (string)($b['staff_id'] ?? '');
    if (!staff_by_id($sid)) fail('Unknown staff');
    $status = (string)($b['status'] ?? '');
    if ($status === '') {
        db()->prepare('DELETE FROM attendance WHERE date = ? AND staff_id = ?')->execute([$date, $sid]);
    } elseif (in_array($status, ['P', 'A', 'H', 'L'], true)) {
        db()->prepare('INSERT OR REPLACE INTO attendance(date, staff_id, status) VALUES(?, ?, ?)')->execute([$date, $sid, $status]);
    } else fail('Bad status');
    out(['ok' => true]);

case 'cms':
    need_admin();
    $key = (string)($cfg['cms_key'] ?? '');
    if ($key === '') out(['cms' => null]);
    if (!function_exists('curl_init')) fail('PHP curl is not available on this hosting.');
    $date = valid_date($_GET['date'] ?? '');
    $base = rtrim((string)($cfg['cms_api_url'] ?? ''), '/');
    $get = function (string $path) use ($base, $key) {
        $ch = curl_init($base . $path);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25,
            CURLOPT_HTTPHEADER => ['X-Integration-Key: ' . $key, 'Accept: application/json']]);
        $body = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
        if ($body === false || $code !== 200) return null;
        $j = json_decode((string)$body, true);
        return is_array($j) ? $j : null;
    };
    $a = $get('/api/finance/analytics-date?date=' . $date);
    if (!$a) fail('Could not read the hotel CMS right now.', 502);
    $food = $get('/api/finance/food-orders?date=' . $date);
    // Same day totals as the CMS Finance Audit screen (income, expenses, cash in hand)
    $fin = $get('/api/finance/ops-summary?date=' . $date);
    $isToday = $date === date('Y-m-d');
    $units = $isToday ? $get('/api/inventory/units') : null;
    $fd = $isToday ? $get('/api/bookings/front-desk/stats') : null;
    $stockItems = $isToday ? $get('/api/stock') : null;
    $revSum = $isToday ? $get('/api/guest-reviews/summary') : null;
    $inv = $isToday ? $get('/api/bookings/front-desk/ops-inventory?days=7') : null;
    $lowStock = null;
    if (is_array($stockItems)) {
        $lowStock = [];
        foreach ($stockItems as $it) {
            $q = (float)($it['quantity'] ?? 0); $mn = (float)($it['minQuantity'] ?? 0);
            if ($q <= $mn) $lowStock[] = ['name' => (string)($it['name'] ?? ''), 'category' => (string)($it['category'] ?? ''), 'unit' => (string)($it['unit'] ?? ''), 'quantity' => $q, 'min' => $mn];
        }
    }
    $rd = $a['readingDifference'] ?? [];
    $finance = null;
    if (is_array($fin)) {
        $bm = $fin['incomeByMode'] ?? [];
        $online = (float)($bm['Online'] ?? 0) + (float)($bm['UPI'] ?? 0) + (float)($bm['Card'] ?? 0) + (float)($bm['Bank Transfer'] ?? 0);
        $finance = [
            'totalIncome' => (float)($fin['totalIncome'] ?? 0), 'totalExpense' => (float)($fin['totalExpense'] ?? 0),
            'cash' => (float)($bm['Cash'] ?? 0), 'online' => $online, 'upi' => (float)($bm['UPI'] ?? 0) + (float)($bm['Online'] ?? 0),
            'card' => (float)($bm['Card'] ?? 0), 'bank' => (float)($bm['Bank Transfer'] ?? 0), 'ota' => (float)($bm['OTA'] ?? 0),
            'otaPending' => (float)($fin['otaPending'] ?? 0),
            'openingCash' => (float)($fin['openingBalance'] ?? 0), 'closingCash' => (float)($fin['closingBalance'] ?? 0),
            'cashExpense' => (float)($fin['todayCashExpense'] ?? 0),
            'byCategory' => $fin['incomeByCategory'] ?? new stdClass(),
            'expenses' => array_slice(array_values(array_map(fn($e) => [
                'category' => (string)($e['category'] ?? ''), 'description' => (string)($e['description'] ?? ''),
                'amount' => (float)($e['amount'] ?? 0), 'mode' => (string)($e['mode'] ?? ''), 'approved' => !empty($e['approved']),
                'by' => (string)($e['by'] ?? ''), 'time' => (string)($e['time'] ?? '')], (array)($fin['expenses'] ?? []))), 0, 60),
            'pendingExpenseCount' => (int)($fin['pendingExpenseCount'] ?? 0), 'pendingExpenseAmount' => (float)($fin['pendingExpenseAmount'] ?? 0),
            'handover' => is_array($fin['handover'] ?? null) ? [
                'counted' => (float)($fin['handover']['countedCash'] ?? 0), 'given' => (float)($fin['handover']['handedOver'] ?? 0),
                'system' => isset($fin['handover']['systemBalance']) ? (float)$fin['handover']['systemBalance'] : null,
                'at' => (string)($fin['handover']['at'] ?? ''), 'to' => (string)($fin['handover']['to'] ?? '')] : null,
        ];
    }
    $m = $a['meterAnalytics'] ?? [];
    // Only totals and room statuses leave this server: no guest names or phone numbers.
    $roomStatus = null;
    if (is_array($units)) {
        $roomStatus = [];
        foreach ($units as $u) if (!empty($u['roomNumber'])) $roomStatus[(string)$u['roomNumber']] = (string)($u['status'] ?? '');
    }
    out(['cms' => [
        'date' => $date,
        'checkIns' => $a['checkIns'] ?? null,
        'occupiedRooms' => $a['occupiedRooms'] ?? null,
        'totalRooms' => $a['totalRooms'] ?? null,
        'vacantRooms' => $a['vacantRooms'] ?? null,
        'cashSale' => $finance ? $finance['cash'] : ($rd['cashSale'] ?? null),
        'onlineSale' => $finance ? $finance['online'] : ($rd['onlineSale'] ?? null),
        'otaApproved' => $rd['otaApproved'] ?? null,
        'otaPending' => $rd['otaPending'] ?? null,
        'otaPendingCount' => $rd['otaPendingCount'] ?? null,
        'totalSale' => $finance ? $finance['totalIncome'] : ($rd['totalSale'] ?? null),
        'cashExpenses' => $finance ? $finance['totalExpense'] : ($rd['cashExpenses'] ?? null),
        'counterBalance' => $finance ? $finance['closingCash'] : ($rd['cashBalanceCounter'] ?? null),
        'finance' => $finance,
        'inventory' => is_array($inv) ? $inv : null,
        'foodRevenue' => is_array($food) ? ($food['totalAmount'] ?? null) : null,
        'foodOrders' => is_array($food) ? ($food['totalOrders'] ?? null) : null,
        'meterRecorded' => !empty($m['today']['recorded']),
        'meterMissedDays' => is_array($m['missedDates'] ?? null) ? count($m['missedDates']) : 0,
        'meterLastDate' => $m['yesterday']['dateStr'] ?? null,
        'roomStatus' => $roomStatus,
        'live' => is_array($fd) ? ['checkIns' => $fd['checkIns'] ?? null, 'checkOuts' => $fd['checkOuts'] ?? null,
            'inHouse' => $fd['inHouse'] ?? null, 'available' => $fd['available'] ?? null] : null,
        'lowStock' => $lowStock,
        // Open negative guest reviews (no guest phone numbers): platform, score, room, what went wrong, who is responsible
        'reviews' => is_array($revSum) ? array_map(fn($r) => ['platform' => (string)($r['platform'] ?? ''), 'rating' => $r['rating'] ?? null, 'outOf' => $r['outOf'] ?? null,
            'room' => (string)($r['room'] ?? ''), 'categories' => array_values((array)($r['categories'] ?? [])),
            'staff' => array_values(array_map(fn($x) => (string)($x['name'] ?? '') . ' (' . (string)($x['roleLabel'] ?? '') . ')', (array)($r['responsible'] ?? []))),
            'overdue' => !empty($r['dueAt']) && strtotime((string)$r['dueAt']) < time()], (array)($revSum['items'] ?? [])) : null,
        'readAt' => date('c'),
    ]]);

case 'complaint_add':
    need_post();
    $m = need_login();
    if (!in_array($m['role'], ['admin', 'manager', 'supervisor', 'receptionist'], true)) fail('Only reception, supervisor, manager or owner can log complaints', 403);
    $b = body();
    $date = valid_date($b['date'] ?? '');
    if ($date > date('Y-m-d') || $date < date('Y-m-d', strtotime('-7 days'))) fail('Date must be within the last 7 days');
    $room = (string)($b['room'] ?? '');
    if (!in_array($room, array_map('strval', $cfg['rooms']), true)) fail('Pick a room');
    $type = (string)($b['type'] ?? '');
    if (!in_array($type, ['cleaning', 'washroom', 'other'], true)) fail('Pick the complaint type');
    $details = mb_substr(trim((string)($b['details'] ?? '')), 0, 1000);
    $source = mb_substr((string)($b['source'] ?? ''), 0, 40);
    // Who cleaned it: the housekeeping EOD (that day or the day before) that marked this room clean.
    $prev = date('Y-m-d', strtotime($date . ' -1 day'));
    $st = db()->prepare("SELECT staff_id, data FROM submissions WHERE role = 'housekeeping' AND date IN (?, ?) ORDER BY date DESC, created_at DESC");
    $st->execute([$date, $prev]);
    $hk = null; $hkNames = ''; $fallback = null;
    foreach ($st->fetchAll() as $r) {
        $d = json_decode($r['data'], true) ?: [];
        if (!$fallback) $fallback = [$r['staff_id'], (string)($d['staff_names'] ?? '')];
        if (($d['rooms'][$room] ?? '') === 'clean') { $hk = $r['staff_id']; $hkNames = (string)($d['staff_names'] ?? ''); break; }
    }
    if (!$hk && $fallback) { [$hk, $hkNames] = $fallback; }
    if (!$hk) { foreach ($cfg['staff'] as $x) if ($x['role'] === 'housekeeping') { $hk = $x['id']; break; } }
    // Who inspected it: the supervisor on duty that day (or the day before).
    $st = db()->prepare("SELECT staff_id FROM submissions WHERE role = 'supervisor' AND date IN (?, ?) ORDER BY date DESC, created_at DESC LIMIT 1");
    $st->execute([$date, $prev]);
    $sup = $st->fetchColumn() ?: null;
    if (!$sup) { foreach ($cfg['staff'] as $x) if ($x['role'] === 'supervisor') { $sup = $x['id']; break; } }
    db()->prepare('INSERT INTO complaints(date, room, type, details, source, reported_by, hk_staff, hk_names, sup_staff, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
        ->execute([$date, $room, $type, $details, $source, $m['id'], $hk, mb_substr($hkNames, 0, 200), $sup, date('c')]);
    out(['ok' => true, 'id' => (int)db()->lastInsertId()]);

case 'complaints':
    $m = need_login();
    if ($m['role'] === 'admin') {
        $from = valid_date($_GET['from'] ?? date('Y-m-d', strtotime('-40 days')));
        $to = valid_date($_GET['to'] ?? date('Y-m-d'));
        $st = db()->prepare('SELECT * FROM complaints WHERE date BETWEEN ? AND ? ORDER BY date, id');
        $st->execute([$from, $to]);
    } else {
        $st = db()->prepare('SELECT * FROM complaints WHERE date >= ? AND (hk_staff = ? OR sup_staff = ? OR reported_by = ?) ORDER BY date, id');
        $st->execute([date('Y-m-d', strtotime('-70 days')), $m['id'], $m['id'], $m['id']]);
    }
    $rows = $st->fetchAll();
    foreach ($rows as &$r) $r['id'] = (int)$r['id'];
    out(['complaints' => $rows]);

case 'complaint_status':
    need_post(); need_admin();
    $b = body();
    $status = (string)($b['status'] ?? '');
    if (!in_array($status, ['open', 'waived'], true)) fail('Bad status');
    db()->prepare('UPDATE complaints SET status = ? WHERE id = ?')->execute([$status, (int)($b['id'] ?? 0)]);
    out(['ok' => true]);

case 'stock_history':
    need_admin();
    $date = valid_date($_GET['date'] ?? '');
    $st = db()->prepare("SELECT date, created_at, data FROM submissions WHERE role = 'kitchen' AND date BETWEEN ? AND ? ORDER BY date, created_at");
    $st->execute([date('Y-m-d', strtotime($date . ' -14 days')), $date]);
    $byDate = [];
    foreach ($st->fetchAll() as $r) { $d = json_decode($r['data'], true) ?: []; $byDate[$r['date']] = $d['stock'] ?? []; }
    out(['history' => $byDate]);

case 'photo':
    $m = need_login();
    $f = basename((string)($_GET['f'] ?? ''));
    if (!preg_match('/^[\w.-]+\.(jpg|png|webp)$/', $f)) fail('Bad file', 404);
    if ($m['role'] !== 'admin' && strpos($f, '_' . $m['id'] . '_') === false) fail('Not allowed', 403);
    // Team photos (shared link) are named *_team_*; only the team session and the owner can open them
    global $UP;
    $path = $UP . '/' . $f;
    if (!is_file($path)) fail('Not found', 404);
    $types = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
    header('Content-Type: ' . $types[pathinfo($f, PATHINFO_EXTENSION)]);
    header('Cache-Control: private, max-age=2592000');
    header('Content-Length: ' . filesize($path));
    readfile($path);
    exit;

case 'ai_read':
    need_post(); need_admin();
    $key = (string)($cfg['anthropic_api_key'] ?? '');
    if ($key === '') fail('AI reading is off. Add an API key in config.php.');
    if (!function_exists('curl_init')) fail('PHP curl is not available on this hosting.');
    $b = body();
    $st = db()->prepare('SELECT * FROM submissions WHERE id = ?');
    $st->execute([(int)($b['id'] ?? 0)]);
    $row = $st->fetch();
    if (!$row) fail('Not found', 404);
    $sub = row_out($row);

    $lines = [];
    foreach ((array)($b['fields'] ?? []) as $f) {
        $k = preg_replace('/[^a-z0-9_]/', '', (string)($f['k'] ?? ''));
        $t = (string)($f['t'] ?? '');
        if ($k === '' || !in_array($t, ['num', 'money', 'yesno', 'select', 'stock'], true)) continue;
        $l = mb_substr(strip_tags((string)($f['l'] ?? $k)), 0, 80);
        if ($t === 'stock') {
            $items = [];
            foreach ($cfg['stock_items'] as $it) $items[] = $it['k'] . ' = ' . $it['l'];
            $lines[] = "- stock: object keyed by item, each {\"opening\":n,\"received\":n,\"used\":n,\"closing\":n}. Items: " . implode('; ', $items);
        } else {
            $hint = ['num' => 'number', 'money' => 'rupee amount as a number', 'yesno' => '"yes" or "no"', 'select' => 'text exactly as written'][$t];
            $lines[] = "- $k: $l ($hint)";
        }
    }
    if (!$lines) fail('Nothing to read for this role');

    $content = [];
    foreach ($sub['photos'] as $p) {
        $path = $UP . '/' . basename($p);
        if (!is_file($path)) continue;
        $ext = pathinfo($p, PATHINFO_EXTENSION);
        $content[] = ['type' => 'image', 'source' => [
            'type' => 'base64',
            'media_type' => ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'][$ext] ?? 'image/jpeg',
            'data' => base64_encode((string)file_get_contents($path)),
        ]];
    }
    if (!$content) fail('Photo file is missing');
    $content[] = ['type' => 'text', 'text' =>
        "These photos show a handwritten end-of-day tracker from a hotel (" . $sub['role'] . ", date " . $sub['date'] . ").\n" .
        "Read the sheet and return ONLY a JSON object with these keys:\n" . implode("\n", $lines) . "\n" .
        "Use null for anything that is not on the sheet or that you cannot read with confidence. Do not guess. No text outside the JSON."];

    $ch = curl_init('https://api.anthropic.com/v1/messages');
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 90,
        CURLOPT_HTTPHEADER => ['content-type: application/json', 'x-api-key: ' . $key, 'anthropic-version: 2023-06-01'],
        CURLOPT_POSTFIELDS => json_encode([
            'model' => $cfg['ai_model'] ?? 'claude-haiku-5-5',
            'max_tokens' => 2000,
            'messages' => [['role' => 'user', 'content' => $content]],
        ]),
    ]);
    $resp = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $cerr = curl_error($ch);
    curl_close($ch);
    if ($resp === false) fail('Could not reach AI service: ' . $cerr, 502);
    $j = json_decode((string)$resp, true);
    if ($code !== 200) fail('AI service error: ' . ($j['error']['message'] ?? ('HTTP ' . $code)), 502);
    $text = '';
    foreach (($j['content'] ?? []) as $c) if (($c['type'] ?? '') === 'text') $text .= $c['text'];
    $s = strpos($text, '{'); $e = strrpos($text, '}');
    $vals = ($s !== false && $e !== false) ? json_decode(substr($text, $s, $e - $s + 1), true) : null;
    if (!is_array($vals)) fail('AI could not read this photo clearly. Try a sharper photo.', 422);
    $ai = ['values' => $vals, 'at' => date('c'), 'model' => $cfg['ai_model'] ?? ''];
    db()->prepare('UPDATE submissions SET ai = ? WHERE id = ?')->execute([json_encode($ai, JSON_UNESCAPED_UNICODE), $sub['id']]);
    out(['ai' => $ai]);

// ---------------- team (shared staff link) ----------------
case 'team_join':
    need_post();
    $b = body();
    $ip = client_ip();
    db()->prepare('DELETE FROM login_fail WHERE at < ?')->execute([time() - 15 * 60]);
    $st = db()->prepare('SELECT COUNT(*) FROM login_fail WHERE ip = ?');
    $st->execute([$ip]);
    if ((int)$st->fetchColumn() >= 10) fail('Too many tries. Try again in 15 minutes.', 429);
    if (!hash_equals(team_key(), (string)($b['key'] ?? ''))) {
        db()->prepare('INSERT INTO login_fail(ip, at) VALUES(?, ?)')->execute([$ip, time()]);
        usleep(600000);
        fail('This staff link is old or wrong. Ask the owner for the new link.', 401);
    }
    session_regenerate_id(true);
    unset($_SESSION['staff_id']);
    $_SESSION['team'] = hash('sha256', team_key());
    out(['me' => pub_staff(TEAM_ME)]);

case 'team_link':
    need_admin();
    out(['key' => team_key()]);

case 'team_link_new':
    need_post(); need_admin();
    file_put_contents($DATA . '/team_key.txt', bin2hex(random_bytes(12)));
    out(['key' => team_key()]);

case 'team_add':
    need_post();
    $m = need_team();
    $b = body();
    $cid = preg_replace('/[^a-zA-Z0-9-]/', '', (string)($b['client_id'] ?? ''));
    if ($cid === '') fail('Missing form id');
    $kind = (string)($b['kind'] ?? '');
    $tbl = $kind === 'issue' ? 'team_issues' : 'team_updates';
    $st = db()->prepare("SELECT id FROM $tbl WHERE client_id = ?");
    $st->execute([$cid]);
    if ($dup = $st->fetchColumn()) out(['ok' => true, 'id' => (int)$dup, 'duplicate' => true]);
    $cat = (string)($b['category'] ?? '');
    if (!in_array($cat, TEAM_CATS, true)) fail('Pick a category');
    $date = valid_date($b['date'] ?? '');
    if ($date > date('Y-m-d', strtotime('+1 day')) || $date < date('Y-m-d', strtotime('-3 days'))) fail('Date must be within the last 3 days');
    $by = clean_name($b['by_name'] ?? '');
    if ($m['role'] !== 'team' && mb_strlen($by) < 2) $by = $m['name']; // PIN login: staff choose their own name on the phone
    if (mb_strlen($by) < 2) fail('Write your name');
    $d = is_array($b['data'] ?? null) ? $b['data'] : [];
    $created = client_time($b['created_at'] ?? '');
    $rooms = array_map('strval', $cfg['rooms']);

    if ($kind === 'issue') {
        $type = (string)($d['type'] ?? '');
        if (!in_array($type, ISSUE_TYPES, true)) fail('Pick the kind of problem');
        $room = (string)($d['room'] ?? '');
        if ($room !== '' && !in_array($room, $rooms, true)) $room = '';
        $details = mb_substr(trim((string)($d['details'] ?? '')), 0, 1000);
        if ($details === '') fail('Write what the problem is');
        $photos = save_photos((array)($b['photos'] ?? []), $date, 'team', 4);
        db()->prepare('INSERT INTO team_issues(client_id, category, date, by_name, type, room, place, details, urgent, photos, created_at, received_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
            ->execute([$cid, $cat, $date, $by, $type, $room, mb_substr(trim((string)($d['place'] ?? '')), 0, 80), $details,
                       ($d['urgent'] ?? '') === 'yes' ? 1 : 0, json_encode($photos), $created, date('c')]);
        out(['ok' => true, 'id' => (int)db()->lastInsertId()]);
    }

    if (!in_array($kind, TEAM_KINDS, true)) fail('Unknown update type');
    if ($kind === 'food_bill') {
        $items = [];
        $total = 0.0;
        foreach (array_slice((array)($d['items'] ?? []), 0, 40) as $it) {
            $n = mb_substr(trim((string)($it['n'] ?? '')), 0, 60);
            $q = (float)($it['q'] ?? 0); $r = (float)($it['r'] ?? 0);
            if ($n === '' || $q <= 0 || $q > 999 || $r < 0 || $r > 100000) continue;
            $items[] = ['n' => $n, 'q' => $q, 'r' => $r];
            $total += $q * $r;
        }
        if (!$items) fail('Add at least one item with quantity');
        $d['items'] = $items;
        $d['total'] = round($total, 2);
        if (($d['room'] ?? '') !== '' && !in_array((string)$d['room'], $rooms, true)) fail('Pick a room');
    }
    if ($kind === 'rooms' && is_array($d['rooms'] ?? null)) {
        $d['rooms'] = array_filter($d['rooms'], fn($v, $k) => in_array((string)$k, $rooms, true) && in_array($v, ['clean', 'occupied', 'dirty', 'blocked'], true), ARRAY_FILTER_USE_BOTH);
    }
    $data = json_encode($d, JSON_UNESCAPED_UNICODE);
    if (strlen($data) > 100000) fail('Form is too large');
    $photos = save_photos((array)($b['photos'] ?? []), $date, 'team', 6);
    if (in_array($kind, ['rooms', 'round'], true) && !$photos) fail('Please add at least one photo');
    if (in_array($kind, ['sheet', 'food_close'], true) && !$photos) fail('Please add the photo of your filled paper');
    // Room guest food bill: put it straight on the guest's room bill in the hotel CMS (KOT number comes back)
    $cmsRes = null;
    if ($kind === 'food_bill' && ($d['for'] ?? '') === 'Room guest' && !empty($cfg['cms_key'])
        && in_array($d['payment'] ?? '', ['Added to room bill', 'Not paid yet', 'Cash', 'UPI', 'Card'], true)) {
        [$code, $j] = cms_call('POST', '/api/ops/food-bill', ['room' => (string)$d['room'],
            'items' => array_map(fn($i) => ['name' => $i['n'], 'qty' => $i['q'], 'rate' => $i['r']], $d['items']),
            'notes' => ($d['bill_no'] ?? '') !== '' ? 'Paper bill ' . $d['bill_no'] : '',
            'paidNow' => in_array($d['payment'], ['Cash', 'UPI', 'Card'], true) ? $d['payment'] : ''], $by);
        if ($code === 200 && $j && !empty($j['kotNo'])) { $d['in_cms'] = 'yes'; $d['kot_no'] = (string)$j['kotNo']; if (empty($d['guest']) && !empty($j['guest'])) $d['guest'] = mb_substr((string)$j['guest'], 0, 60); }
        elseif ($code === 200 && $j && !empty($j['noBooking'])) { $d['in_cms'] = 'no'; $d['no_booking'] = true; }
        else $d['in_cms'] = 'no';
        $cmsRes = ['kot_no' => $d['kot_no'] ?? '', 'no_booking' => !empty($d['no_booking']), 'cms_failed' => ($d['in_cms'] === 'no' && empty($d['no_booking']))];
        $data = json_encode($d, JSON_UNESCAPED_UNICODE);
    }
    db()->prepare('INSERT INTO team_updates(client_id, category, kind, date, by_name, data, photos, created_at, received_at) VALUES(?,?,?,?,?,?,?,?,?)')
        ->execute([$cid, $cat, $kind, $date, $by, $data, json_encode($photos), $created, date('c')]);
    out(['ok' => true, 'id' => (int)db()->lastInsertId()] + ($cmsRes ?? []));

case 'review_trace':
    // For the hotel CMS (Super Admin → reviews): who cleaned, inspected and was on duty for one room
    // over a guest's stay. Only with the shared Daily Ops key (cms_key), read-only.
    $key = (string)($cfg['cms_key'] ?? '');
    $sent = (string)($_SERVER['HTTP_X_INTEGRATION_KEY'] ?? '');
    if (strlen($key) < 24 || !hash_equals($key, $sent)) fail('Not allowed', 403);
    $room = (string)($_GET['room'] ?? '');
    $from = valid_date($_GET['from'] ?? '');
    $to = valid_date($_GET['to'] ?? $from);
    if ($to < $from) $to = $from;
    if ((strtotime($to) - strtotime($from)) > 31 * 86400) $to = date('Y-m-d', strtotime($from . ' +31 days'));
    $start = date('Y-m-d', strtotime($from . ' -1 day'));   // the room is usually cleaned the day before check-in
    $hasRoom = function ($list) use ($room): bool {
        if ($room === '') return false;
        if (is_array($list)) return in_array($room, array_map('strval', $list), true);
        return in_array($room, preg_split('/[^0-9A-Za-z]+/', (string)$list) ?: [], true);
    };
    $ev = [];
    $st = db()->prepare("SELECT * FROM team_updates WHERE date BETWEEN ? AND ? ORDER BY created_at");
    $st->execute([$start, $to]);
    foreach ($st->fetchAll() as $r) {
        $d = json_decode($r['data'], true) ?: [];
        $base = ['date' => $r['date'], 'at' => $r['created_at'], 'by' => $r['by_name'], 'photos' => count(json_decode($r['photos'], true) ?: [])];
        if ($r['kind'] === 'rooms') {
            $cleaned = $hasRoom($d['cleaned'] ?? '');
            $status = (string)(($d['rooms'] ?? [])[$room] ?? '');
            if ($cleaned || $status === 'clean') $ev[] = $base + ['role' => 'housekeeping', 'what' => $cleaned ? "Cleaned room $room" : "Marked room $room clean", 'room' => true];
        } elseif ($r['kind'] === 'round') {
            if ($hasRoom($d['checked'] ?? '')) $ev[] = $base + ['role' => 'supervisor', 'what' => $hasRoom($d['failed'] ?? '') ? "Inspected room $room: NOT OK" : "Inspected room $room: OK", 'room' => true];
            else $ev[] = $base + ['role' => 'supervisor', 'what' => 'Supervisor round', 'room' => false];
        } elseif ($r['kind'] === 'sheet') {
            if ($r['category'] === 'housekeeping') {
                $ev[] = $base + ['role' => 'housekeeping', 'what' => 'Housekeeping daily paper' . ($hasRoom($d['rooms_cleaned'] ?? '') ? ", cleaned room $room" : '') . (!empty($d['staff_names']) ? ' · staff: ' . mb_substr((string)$d['staff_names'], 0, 80) : ''), 'room' => $hasRoom($d['rooms_cleaned'] ?? '')];
            } elseif ($r['category'] === 'supervisor') {
                $rc = (string)(($d['roomcheck'] ?? [])[$room] ?? '');
                $ev[] = $base + ['role' => 'supervisor', 'what' => 'Supervisor daily paper' . ($rc ? ", room $room: " . ($rc === 'ok' ? 'OK' : 'Issue') : ''), 'room' => $rc !== ''];
            } else {
                $ev[] = $base + ['role' => 'front_desk', 'what' => ($r['category'] === 'fd_am' ? 'Morning' : '12–10 PM') . ' front desk daily paper', 'room' => false];
            }
        } elseif ($r['kind'] === 'desk') {
            $ev[] = $base + ['role' => 'front_desk', 'what' => 'Front desk update', 'room' => false];
        }
    }
    // Older end-of-day reports filled from the role logins
    $st = db()->prepare("SELECT * FROM submissions WHERE date BETWEEN ? AND ? ORDER BY created_at");
    $st->execute([$start, $to]);
    $names = []; foreach ($cfg['staff'] as $x) $names[$x['id']] = $x['name'];
    foreach ($st->fetchAll() as $r) {
        $d = json_decode($r['data'], true) ?: [];
        $who = trim((string)($d['staff_names'] ?? $d['duty_name'] ?? '')) ?: ($names[$r['staff_id']] ?? $r['staff_id']);
        $base = ['date' => $r['date'], 'at' => $r['created_at'], 'by' => mb_substr($who, 0, 80), 'photos' => count(json_decode($r['photos'], true) ?: [])];
        if ($r['role'] === 'housekeeping') $ev[] = $base + ['role' => 'housekeeping', 'what' => 'Housekeeping end-of-day report' . ((($d['rooms'] ?? [])[$room] ?? '') === 'clean' ? ", room $room clean" : ''), 'room' => (($d['rooms'] ?? [])[$room] ?? '') === 'clean'];
        elseif ($r['role'] === 'supervisor') $ev[] = $base + ['role' => 'supervisor', 'what' => 'Supervisor end-of-day report' . ($hasRoom($d['failed'] ?? '') ? ", room $room failed inspection" : ''), 'room' => $hasRoom($d['failed'] ?? '')];
        elseif ($r['role'] === 'receptionist') $ev[] = $base + ['role' => 'front_desk', 'what' => 'Reception ' . strtolower((string)($d['shift'] ?? '')) . ' shift report', 'room' => false];
    }
    // Problems reported for that room during the stay
    $st = db()->prepare("SELECT * FROM team_issues WHERE room = ? AND date BETWEEN ? AND ? ORDER BY created_at");
    $st->execute([$room, $start, $to]);
    foreach ($st->fetchAll() as $r) $ev[] = ['date' => $r['date'], 'at' => $r['created_at'], 'by' => $r['by_name'], 'photos' => count(json_decode($r['photos'], true) ?: []),
        'role' => 'problem', 'what' => $r['type'] . ': ' . mb_substr((string)$r['details'], 0, 120) . ($r['status'] === 'fixed' ? ' (fixed by ' . $r['fixed_by'] . ')' : ' (still open)'), 'room' => true];
    usort($ev, fn($a, $b) => strcmp($a['at'], $b['at']));
    out(['room' => $room, 'from' => $start, 'to' => $to, 'events' => $ev]);

case 'book_types':
    need_admin();
    if (empty($cfg['cms_key'])) fail('The hotel CMS is not linked');
    [$code, $j] = cms_call('GET', '/api/ops/room-types');
    if ($code !== 200 || !$j) fail('Could not read room types from the hotel CMS right now.', 502);
    out(['types' => $j['types'] ?? []]);

case 'book_new':
    need_post();
    $m = need_admin();
    if (empty($cfg['cms_key'])) fail('The hotel CMS is not linked');
    $b = body();
    $rooms = [];
    foreach (array_slice((array)($b['rooms'] ?? []), 0, 10) as $r) {
        $c = (int)($r['count'] ?? 0); $t = preg_replace('/[^a-f0-9]/', '', (string)($r['type'] ?? ''));
        if ($c > 0 && $t !== '') $rooms[] = ['type' => $t, 'count' => min(30, $c), 'rate' => max(0, (float)($r['rate'] ?? 0))];
    }
    if (!$rooms) fail('Add at least one room');
    $req = ['name' => mb_substr(trim((string)($b['name'] ?? '')), 0, 80), 'phone' => (string)($b['phone'] ?? ''),
        'adults' => (int)($b['adults'] ?? 2), 'checkIn' => valid_date($b['checkIn'] ?? ''), 'checkOut' => valid_date($b['checkOut'] ?? ''),
        'rooms' => $rooms, 'source' => (string)($b['source'] ?? 'Direct'), 'plan' => (string)($b['plan'] ?? 'EP'),
        'paid' => max(0, (float)($b['paid'] ?? 0)), 'mode' => (string)($b['mode'] ?? 'Cash'),
        'note' => mb_substr(trim((string)($b['note'] ?? '')), 0, 500), 'force' => !empty($b['force'])];
    if (mb_strlen($req['name']) < 2) fail('Write the guest name');
    if ($req['checkOut'] <= $req['checkIn']) fail('Check-out must be after check-in');
    if ($req['checkIn'] < date('Y-m-d')) fail('Check-in can not be in the past');
    [$code, $j] = cms_call('POST', '/api/ops/advance-booking', $req, $m['name']);
    if ($code === 409 && $j) out(['ok' => false, 'shortages' => $j['shortages'] ?? [], 'message' => $j['message'] ?? 'Not enough free rooms']);
    if ($code !== 201 || !$j) fail(($j['message'] ?? '') ?: 'Could not save the booking in the hotel CMS right now.', $code >= 400 && $code < 500 ? 400 : 502);
    $lead = null;
    foreach (($j['bookings'] ?? []) as $bk) if (!empty($bk['groupLeader'])) $lead = $bk;
    if (!$lead) $lead = ($j['bookings'] ?? [null])[0];
    out(['ok' => true, 'rooms' => (int)($j['rooms'] ?? 0), 'total' => (float)($j['total'] ?? 0), 'ref' => $lead ? substr((string)$lead['_id'], -8) : '']);

case 'team_day':
    need_login();
    $date = valid_date($_GET['date'] ?? date('Y-m-d'));
    $st = db()->prepare('SELECT * FROM team_updates WHERE date = ? ORDER BY created_at');
    $st->execute([$date]);
    $ups = array_map('tu_out', $st->fetchAll());
    $st = db()->prepare("SELECT * FROM team_issues WHERE status = 'open' OR date = ? OR substr(fixed_at, 1, 10) = ? ORDER BY created_at DESC LIMIT 200");
    $st->execute([$date, $date]);
    out(['date' => $date, 'updates' => $ups, 'issues' => array_map('ti_out', $st->fetchAll())]);

case 'team_range':
    need_admin();
    $from = valid_date($_GET['from'] ?? ''); $to = valid_date($_GET['to'] ?? '');
    if ($from > $to || strtotime($to) - strtotime($from) > 62 * 86400) fail('Bad range');
    $st = db()->prepare('SELECT id, category, kind, date, by_name, data, photos, created_at, received_at FROM team_updates WHERE date BETWEEN ? AND ? ORDER BY created_at');
    $st->execute([$from, $to]);
    $ups = array_map('tu_out', $st->fetchAll());
    $st = db()->prepare('SELECT * FROM team_issues WHERE date BETWEEN ? AND ? OR substr(fixed_at, 1, 10) BETWEEN ? AND ? ORDER BY created_at');
    $st->execute([$from, $to, $from, $to]);
    out(['updates' => $ups, 'issues' => array_map('ti_out', $st->fetchAll())]);

case 'team_issue_fix':
    need_post();
    $m = need_login();
    $b = body();
    $by = $m['role'] === 'team' ? clean_name($b['by_name'] ?? '') : $m['name'];
    if (mb_strlen($by) < 2) fail('Write your name');
    $st = db()->prepare('SELECT * FROM team_issues WHERE id = ?');
    $st->execute([(int)($b['id'] ?? 0)]);
    $row = $st->fetch();
    if (!$row) fail('Not found', 404);
    $reopen = !empty($b['reopen']);
    if ($reopen) {
        if ($m['role'] !== 'admin') fail('Only the owner can reopen', 403);
        db()->prepare("UPDATE team_issues SET status = 'open', fixed_at = NULL, fixed_by = NULL, fix_note = NULL, fix_photos = NULL WHERE id = ?")->execute([$row['id']]);
        out(['ok' => true]);
    }
    if ($row['status'] !== 'open') out(['ok' => true]);
    $photos = save_photos((array)($b['photos'] ?? []), date('Y-m-d'), 'team', 3);
    db()->prepare("UPDATE team_issues SET status = 'fixed', fixed_at = ?, fixed_by = ?, fix_note = ?, fix_photos = ? WHERE id = ?")
        ->execute([date('c'), $by, mb_substr(trim((string)($b['note'] ?? '')), 0, 500), json_encode($photos), $row['id']]);
    out(['ok' => true]);

case 'team_menu':
    need_login();
    // Food menu names and prices from the hotel CMS (public menu), kept for 6 hours. Empty if the CMS is not linked.
    $f = $DATA . '/menu_cache.json';
    if (is_file($f) && filemtime($f) > time() - 6 * 3600) { $j = json_decode((string)file_get_contents($f), true); if (is_array($j)) out(['items' => $j]); }
    $base = rtrim((string)($cfg['cms_api_url'] ?? ''), '/');
    $items = [];
    if ($base !== '' && function_exists('curl_init')) {
        $ch = curl_init($base . '/api/menu/items');
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_HTTPHEADER => ['Accept: application/json']]);
        $body = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
        $j = ($body !== false && $code === 200) ? json_decode((string)$body, true) : null;
        if (is_array($j)) foreach ($j as $it) {
            $n = trim((string)($it['name'] ?? '')); $c = (float)($it['cost'] ?? 0);
            if ($n !== '' && $c > 0) $items[] = ['n' => mb_substr($n, 0, 60), 'r' => $c];
        }
        if ($items) { usort($items, fn($a, $b) => strcasecmp($a['n'], $b['n'])); @file_put_contents($f, json_encode($items, JSON_UNESCAPED_UNICODE)); }
    }
    if (!$items && is_file($f)) { $j = json_decode((string)file_get_contents($f), true); if (is_array($j)) $items = $j; }
    out(['items' => $items]);

default:
    fail('Unknown action', 404);
}
} catch (Throwable $e) {
    error_log('[daily-ops] ' . $e->getMessage());
    fail('Server error. Please try again.', 500);
}
