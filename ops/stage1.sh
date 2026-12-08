#!/bin/sh
# Stage 1: Room Availability screen. Build and test on an isolated staging copy.
# Live containers are NOT restarted by this script.
set -e
cd /var/www/hotel-bhopal-inn/Hotel-bhopal-inn
REPO=https://github.com/Obsidian-Six/Hotel-bhopal-inn.git
git fetch -q "$REPO" deploy/avail2-test
git show FETCH_HEAD:ops/stg-test5.js > /tmp/stg-test5.js
git show FETCH_HEAD:ops/stg-test6.js > /tmp/stg-test6.js
git show FETCH_HEAD:ops/stg-test7.js > /tmp/stg-test7.js
git show FETCH_HEAD:ops/stg-test8.js > /tmp/stg-test8.js
git show FETCH_HEAD:ops/stg-test9.js > /tmp/stg-test9.js
git show FETCH_HEAD:ops/stg-test10.js > /tmp/stg-test10.js
git fetch -q "$REPO" deploy/avail2
git -c user.name=Aadarsh -c user.email=digitalbyaadarsh@gmail.com cherry-pick FETCH_HEAD
for s in backend frontend; do docker tag $(docker inspect -f '{{.Image}}' hotel-bhopal-$s) hotel-bhopal-$s-rollback:pre-avail2; done
docker compose build backend frontend > /tmp/oi-build.log 2>&1 || { tail -20 /tmp/oi-build.log; exit 1; }
NEWIMG=$(docker compose config --images backend 2>/dev/null | head -1)
[ -z "$NEWIMG" ] && NEWIMG=hotel-bhopal-inn-backend
echo "built image: $NEWIMG"
docker rm -f hotel-stg-api hotel-stg-mongo >/dev/null 2>&1 || true
docker network create hotel-stg >/dev/null 2>&1 || true
docker run -d --name hotel-stg-mongo --network hotel-stg mongo:7 >/dev/null
sleep 6
docker run -d --name hotel-stg-api --network hotel-stg --env-file backend/.env \
  -e MONGO_URI=mongodb://hotel-stg-mongo:27017/stg -e JWT_SECRET=stg-only-secret-123456 -e AUTO_CHECKOUT=off -e MAIL_SYNC=off -e EMAIL_USER= -e EMAIL_PASS= "$NEWIMG" >/dev/null
sleep 8
docker cp /tmp/stg-test5.js hotel-stg-api:/app/stg-test5.js
docker cp /tmp/stg-test6.js hotel-stg-api:/app/stg-test6.js
docker cp /tmp/stg-test7.js hotel-stg-api:/app/stg-test7.js
docker cp /tmp/stg-test8.js hotel-stg-api:/app/stg-test8.js
docker cp /tmp/stg-test9.js hotel-stg-api:/app/stg-test9.js
docker cp /tmp/stg-test10.js hotel-stg-api:/app/stg-test10.js
docker exec hotel-stg-api node stg-test5.js | tail -3
docker exec hotel-stg-api node stg-test6.js | tail -1
docker exec hotel-stg-api node stg-test7.js | tail -1
docker exec hotel-stg-api node stg-test8.js | tail -1
docker exec hotel-stg-api node stg-test9.js | tail -1
docker exec hotel-stg-api node stg-test10.js
docker rm -f hotel-stg-api hotel-stg-mongo >/dev/null; docker network rm hotel-stg >/dev/null
echo STAGE1_DONE
