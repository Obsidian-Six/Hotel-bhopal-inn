#!/bin/sh
# Fresh sample data on start, then again every night at 4 AM (India time)
php /seed.php
(
  last=""
  while true; do
    sleep 600
    d=$(TZ=Asia/Kolkata date +%F); h=$(TZ=Asia/Kolkata date +%H)
    if [ "$h" = "04" ] && [ "$d" != "$last" ]; then last="$d"; php /seed.php; fi
  done
) &
exec apache2-foreground
