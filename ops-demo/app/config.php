<?php
// DEMO copy of Daily Ops: sample hotel, PIN 1234 for everyone, talks only to the demo CMS.
return [
    'hotel_name' => 'Demo Hotel',
    'timezone'   => 'Asia/Kolkata',
    'demo'       => true,
    'eod_cutoff' => '22:30',
    'penalty_amount' => 500,
    'warning_window_days' => 30,
    'money_tolerance' => 100,
    'anthropic_api_key' => '',
    'ai_model' => 'claude-haiku-5-5',
    // Demo CMS inside the server's private demo network; key comes from demo.env (DAILY_OPS_KEY)
    'cms_api_url' => getenv('CMS_URL') ?: 'http://hotel-demo-api:8000',
    'cms_key' => getenv('DAILY_OPS_KEY') ?: '',
    'data_dir' => '/var/dailyops-data',
    'rooms' => ['101', '102', '103', '104', '105', '106', '201', '202', '203', '204', '205', '301', '302', '303', '304'],
    'stock_items' => [
        ['k' => 'milk',  'l' => 'Milk',                    'unit' => 'L',       'min' => 5],
        ['k' => 'eggs',  'l' => 'Eggs',                    'unit' => 'pcs',     'min' => 30],
        ['k' => 'bread', 'l' => 'Bread',                   'unit' => 'packets', 'min' => 4],
        ['k' => 'tea',   'l' => 'Tea leaves',              'unit' => 'kg',      'min' => 1],
        ['k' => 'sugar', 'l' => 'Sugar',                   'unit' => 'kg',      'min' => 2],
        ['k' => 'rice',  'l' => 'Rice',                    'unit' => 'kg',      'min' => 10],
        ['k' => 'gas',   'l' => 'Gas cylinders (full)',    'unit' => 'pcs',     'min' => 1],
        ['k' => 'water', 'l' => 'Drinking water bottles',  'unit' => 'pcs',     'min' => 24],
    ],
    'staff' => [
        ['id' => 'owner',   'name' => 'Owner',         'role' => 'admin',        'pin' => '1234'],
        ['id' => 'sup',     'name' => 'Supervisor',    'role' => 'supervisor',   'pin' => '1234'],
        ['id' => 'day',     'name' => 'Reception Day', 'role' => 'receptionist', 'pin' => '1234', 'shift' => 'Day'],
        ['id' => 'night',   'name' => 'Night Desk',    'role' => 'receptionist', 'pin' => '1234', 'shift' => 'Night'],
        ['id' => 'hk',      'name' => 'Housekeeping',  'role' => 'housekeeping', 'pin' => '1234'],
        ['id' => 'kitchen', 'name' => 'Kitchen',       'role' => 'kitchen',      'pin' => '1234'],
    ],
];
