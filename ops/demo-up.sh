#!/bin/sh
# Builds and starts the DEMO copy in its own folder (/var/www/hotel-demo). Does not touch the live hotel folder or containers.
set -e
DIR=/var/www/hotel-demo
REPO=https://github.com/Obsidian-Six/Hotel-bhopal-inn.git
BRANCH=${1:-deploy/demo}
if [ ! -d "$DIR/.git" ]; then git clone -q --depth 1 -b "$BRANCH" "$REPO" "$DIR"; else cd "$DIR" && git fetch -q --depth 1 origin "$BRANCH" && git reset -q --hard FETCH_HEAD; fi
cd "$DIR"
if [ ! -f demo.env ]; then
  cat > demo.env <<EOF
PORT=8000
MONGO_URI=mongodb://hotel-demo-mongo:27017/hoteldemo
JWT_SECRET=$(openssl rand -hex 32)
ENCRYPTION_KEY=$(openssl rand -hex 16)
DEMO_MODE=on
MAIL_SYNC=off
PHONEPE_ENV=SANDBOX
FRONTEND_URL=https://demo.hotelbhopalinn.com
BACKEND_URL=https://demo.hotelbhopalinn.com
EOF
fi
# Fresh sample data on every run (demo database only); KEEP_DATA=1 skips
[ -n "$KEEP_DATA" ] || docker exec hotel-demo-mongo mongosh --quiet hoteldemo --eval 'db.dropDatabase()' >/dev/null 2>&1 || true
# Key the demo Daily Ops app uses to read the demo CMS
grep -q '^DAILY_OPS_KEY=' demo.env || echo "DAILY_OPS_KEY=$(openssl rand -hex 24)" >> demo.env
docker compose -p hotel-demo -f docker-compose.demo.yml up -d --build > /tmp/demo-build.log 2>&1 || { tail -25 /tmp/demo-build.log; exit 1; }
echo "containers up; waiting for sample data..."
OUT=""
for i in $(seq 1 40); do
  sleep 6
  OUT=$(docker logs --since 10m hotel-demo-api 2>&1 | grep -E "\[demo\] (data ready|seed failed)" | tail -1)
  [ -n "$OUT" ] && break
done
echo "$OUT"
docker logs --since 10m hotel-demo-api 2>&1 | grep "\[demo\]" | grep -v "data ready" | sort | uniq -c | head -15
echo "web:$(docker exec hotel-demo-web wget -qO- http://127.0.0.1/ | head -c 60 | tr -d '\n')"
echo "api-login:$(docker exec hotel-demo-web wget -qO- --header 'Content-Type: application/json' --post-data '{"email":"frontdesk@demo.hotel","password":"Demo@2026"}' http://127.0.0.1/api/auth/login | head -c 40)"
echo "public:$(curl -s -o /dev/null -w '%{http_code}' https://hoteldemo.46.28.44.192.sslip.io/)"
sleep 20
echo "ops:$(curl -s -o /dev/null -w '%{http_code}' https://opsdemo.46.28.44.192.sslip.io/)"
docker logs hotel-demo-ops 2>&1 | grep ops-demo | tail -1
echo "live-hotel:$(curl -s -o /dev/null -w '%{http_code}' https://hotelbhopalinn.com)"
echo DEMO_DONE
