#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PG_ROOT="$ROOT/.pg"
PG_DATA="$ROOT/.pgdata"
PG_PORT="${PG_PORT:-5432}"
PG_USER="${PG_USER:-kwame}"
PG_DB="${PG_DB:-kwame}"
PG_LOG="$PG_DATA/server.log"

export PGDATA="$PG_DATA"
export PATH="$PG_ROOT/bin:$PATH"

case "${1:-}" in
  init)
    if [ -d "$PG_DATA" ]; then
      echo "Data directory déjà présente : $PG_DATA"
    else
      mkdir -p "$PG_DATA"
      chmod 700 "$PG_DATA"
      PWFILE="$(mktemp)"
      chmod 600 "$PWFILE"
      printf '%s' "$PG_PASSWORD" > "$PWFILE"
      "$PG_ROOT/bin/initdb" \
        -D "$PG_DATA" \
        -U "$PG_USER" \
        --pwfile="$PWFILE" \
        --auth=scram-sha-256 \
        --encoding=UTF8 \
        --locale=C.utf8 > "$PG_ROOT/initdb.log"
      rm -f "$PWFILE"
      echo "Cluster initialisé dans $PG_DATA (PostgreSQL $(postgres --version | awk '{print $3}'))"
    fi
    ;;
  start)
    if [ ! -d "$PG_DATA" ]; then
      echo "Cluster absent. Lancez : scripts/db.sh init" >&2
      exit 1
    fi
    if "$PG_ROOT/bin/pg_ctl" -D "$PG_DATA" status > /dev/null 2>&1; then
      echo "PostgreSQL déjà démarré (port $PG_PORT)."
    else
      "$PG_ROOT/bin/pg_ctl" -D "$PG_DATA" \
        -o "-p $PG_PORT -h 127.0.0.1 -k $PG_DATA" \
        -l "$PG_LOG" \
        -w start
      echo "PostgreSQL démarré sur 127.0.0.1:$PG_PORT"
    fi
    ;;
  stop)
    "$PG_ROOT/bin/pg_ctl" -D "$PG_DATA" -m fast -w stop
    echo "PostgreSQL arrêté."
    ;;
  status)
    if "$PG_ROOT/bin/pg_ctl" -D "$PG_DATA" status; then
      echo "PostgreSQL est actif sur 127.0.0.1:$PG_PORT (base $PG_DB, user $PG_USER)."
    else
      echo "PostgreSQL est arrêté."
      exit 1
    fi
    ;;
  reset)
    "$PG_ROOT/bin/pg_ctl" -D "$PG_DATA" -m immediate -w stop || true
    rm -rf "$PG_DATA"
    echo "Cluster supprimé. Relancez : scripts/db.sh init && scripts/db.sh start"
    ;;
  *)
    echo "Usage: scripts/db.sh {init|start|stop|status|reset}"
    echo "  init    crée le cluster PostgreSQL local (.pgdata)"
    echo "  start   démarre PostgreSQL sur 127.0.0.1:$PG_PORT"
    echo "  stop    arrête PostgreSQL"
    echo "  status  affiche l'état du serveur"
    echo "  reset   supprime le cluster (données comprises)"
    exit 1
    ;;
esac
