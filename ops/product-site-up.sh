#!/bin/sh
# Puts the Obsidian Six product website on https://hotels.obsidiansix.com in its own folder and container.
# Does not touch the hotel website, the demo or Traefik's own settings.
# Files come from the Netlify copy of the same site and are checked before anything starts.
# Undo: docker compose -p obsidiansix-hotels down, then remove the folder.
set -eu
SRC=https://obsidiansix-hotels.netlify.app
HOST=hotels.obsidiansix.com
DIR=/var/www/obsidiansix-hotels
PAGE_SUM=7ece728b2fb32ec9f45c3cc61eb67ee74493adc0cff96069716cba4e6c275360
FILES_SUM=1fa198802cdc50ea8731a766802e206315152ff6d2365abb016f5d098a01aee0
IMAGES="corridor.webp desk.webp finance.webp food.webp frontdesk.webp green.webp grey.webp icon.png king.webp lamp.webp lobby.webp logo-white.webp night.webp paytm.webp poster.jpg reception.webp reviews.webp rooms.webp share.jpg upcoming.webp wood.webp"

[ ! -e "$DIR" ] || { echo "STOP: $DIR already exists"; exit 1; }
[ -z "$(docker ps -aq -f name='^obsidiansix-hotels$')" ] || { echo "STOP: container obsidiansix-hotels already exists"; exit 1; }
docker network inspect web-proxy >/dev/null
IDS=$(docker ps -q)
if docker inspect $IDS | grep -q "$HOST"; then echo "STOP: $HOST is already used by a container"; exit 1; fi
docker inspect $IDS | grep -q 'certresolver": "myresolver"' || { echo "STOP: certresolver myresolver is not in use here"; exit 1; }

mkdir -p "$DIR/site/img"
cd "$DIR/site"
curl -fsS -o walkthrough.mp4 "$SRC/walkthrough.mp4"
for f in $IMAGES; do curl -fsS -o "img/$f" "$SRC/img/$f"; done
# Netlify adds a comment and its badge to the page; take both out and use this address in the share preview
curl -fsS "$SRC/" | perl -0pe 's/<!-- This site is hosted on Netlify\..*?-->\n?//s; s/<script async src="\/\.netlify\/scripts\/hud[^>]*><\/script>\n?//; s#https://obsidiansix-hotels\.netlify\.app/#https://hotels.obsidiansix.com/#g' > index.html
[ "$(sha256sum < index.html | cut -d' ' -f1)" = "$PAGE_SUM" ] || { echo "STOP: page does not match"; exit 1; }
[ "$(LC_ALL=C; export LC_ALL; sha256sum walkthrough.mp4 img/* | sha256sum | cut -d' ' -f1)" = "$FILES_SUM" ] || { echo "STOP: files do not match"; exit 1; }
chmod -R a+rX "$DIR/site"

cat > "$DIR/docker-compose.yml" <<EOF
services:
  web:
    image: nginx:alpine
    container_name: obsidiansix-hotels
    volumes:
      - ./site:/usr/share/nginx/html:ro
    networks: [web-proxy]
    labels:
      - "traefik.enable=true"
      - "traefik.docker.network=web-proxy"
      - "traefik.http.routers.obsidiansix-hotels.rule=Host(\`$HOST\`)"
      - "traefik.http.routers.obsidiansix-hotels.entrypoints=websecure"
      - "traefik.http.routers.obsidiansix-hotels.tls.certresolver=myresolver"
      - "traefik.http.services.obsidiansix-hotels.loadbalancer.server.port=80"
    restart: always
networks:
  web-proxy:
    external: true
EOF
cd "$DIR"
docker compose -p obsidiansix-hotels up -d
for i in $(seq 1 24); do curl -fsS -o /dev/null "https://$HOST/" 2>/dev/null && break; sleep 5; done
for u in "https://$HOST/" "http://$HOST/" https://hotelbhopalinn.com/ https://obsidiansix.com/ https://hoteldemo.46.28.44.192.sslip.io/; do
  echo "$u $(curl -s -o /dev/null -m 20 -w '%{http_code} %{redirect_url}' "$u" || true)"
done
echo SITE_DONE
