#!/usr/bin/env bash
cd /home/patson/patson-dev/kwame
pkill -f "next-server" >/dev/null 2>&1
pkill -f "next start" >/dev/null 2>&1
sleep 2
nohup npm run start > .opencode/server-p42c.log 2>&1 < /dev/null & disown
for i in $(seq 1 40); do
  c=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/login || true)
  [ "$c" = "200" ] && break
  sleep 1
done
echo "server=$c"
