#!/bin/sh
# Update 4 - stage 1: apply code, keep rollback images, build, test on an isolated staging copy.
# Live containers are NOT restarted by this script.
set -e
cd /var/www/hotel-bhopal-inn/Hotel-bhopal-inn
REPO=https://github.com/Obsidian-Six/Hotel-bhopal-inn.git
git fetch -q "$REPO" deploy/mail-test
git show FETCH_HEAD:ops/stg-test5.js > /tmp/stg-test5.js
git fetch -q "$REPO" deploy/mail
git -c user.name=Aadarsh -c user.email=digitalbyaadarsh@gmail.com cherry-pick FETCH_HEAD
for s in backend frontend; do docker tag $(docker inspect -f '{{.Image}}' hotel-bhopal-$s) hotel-bhopal-$s-rollback:pre-mail; done
docker compose build backend frontend > /tmp/mail-build.log 2>&1 || { tail -20 /tmp/u4-build.log; exit 1; }
NEWIMG=$(docker compose config --images backend 2>/dev/null | head -1)
[ -z "$NEWIMG" ] && NEWIMG=hotel-bhopal-inn-backend
echo "built image: $NEWIMG"
docker rm -f hotel-stg-api hotel-stg-mongo >/dev/null 2>&1 || true
docker network create hotel-stg >/dev/null 2>&1 || true
docker run -d --name hotel-stg-mongo --network hotel-stg mongo:7 >/dev/null
sleep 6
docker run -d --name hotel-stg-api --network hotel-stg --env-file backend/.env \
  -e MONGO_URI=mongodb://hotel-stg-mongo:27017/stg -e JWT_SECRET=stg-only-secret-123456 -e AUTO_CHECKOUT=off -e MAIL_SYNC=off "$NEWIMG" >/dev/null
sleep 8
docker cp /tmp/stg-test5.js hotel-stg-api:/app/stg-test5.js
docker exec hotel-stg-api node stg-test5.js
echo "mail-link-noauth: $(docker exec hotel-stg-api node -e "fetch('http://localhost:8000/api/mail/link').then(r=>console.log(r.status))")"
docker rm -f hotel-stg-api hotel-stg-mongo >/dev/null; docker network rm hotel-stg >/dev/null
echo STAGE1_DONE
