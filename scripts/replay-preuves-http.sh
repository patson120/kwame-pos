#!/usr/bin/env bash
#
# Rejeu **unitaire** des preuves HTTP du projet — recette `P6.1`.
#
# ## Protocole
#
# Pour **chaque** preuve, dans l'ordre :
#
# 1. arrêt du serveur de production (`next start`) ;
# 2. réinitialisation de la base (`prisma migrate reset --force --skip-seed`)
#    puis réamorçage (`prisma db seed`) ;
# 3. **redémarrage** du serveur de production (le build n'est pas reconstruit :
#    le script suppose `npm run build` déjà passé) ;
# 4. exécution de la preuve, seule, avec sa variable d'environnement ;
# 5. `npm run db:verify` **après** la preuve (l'état de la base doit rester
#    conforme au CDC §14).
#
# Le résultat de chaque preuve est affiché sur une ligne :
#
# ```text
# ### <VAR> -> Tests  <n> passed (<n>) | Contrôles réussis : 137
# ```
#
# ## Usage
#
# ```bash
# scripts/replay-preuves-http.sh              # les 36 preuves
# scripts/replay-preuves-http.sh P35_HTTP_PROOF src/lib/__tests__/p35-http-proof.test.ts
# ```
#
# La preuve complémentaire de recette (`tests/p61-recette-http.test.ts`)
# s'exécute avec le **config** `tests/vitest.config.ts` : le script le passe
# automatiquement.

set -u

cd "$(dirname "$0")/.."

PROOF_DIR="src/lib/__tests__"
LOG_DIR=".opencode"

mkdir -p "$LOG_DIR"

# Les 21 preuves du brief, puis les 14 supplémentaires, puis la preuve
# complémentaire de recette.
PROOFS=(
  "P33_HTTP_PROOF|$PROOF_DIR/p33-http-proof.test.ts"
  "P34_HTTP_PROOF|$PROOF_DIR/p34-http-proof.test.ts"
  "P34B_HTTP_PROOF|$PROOF_DIR/p34b-http-proof.test.ts"
  "P35_HTTP_PROOF|$PROOF_DIR/p35-http-proof.test.ts"
  "P36_HTTP_PROOF|$PROOF_DIR/p36-http-proof.test.ts"
  "P37_HTTP_PROOF|$PROOF_DIR/p37-http-proof.test.ts"
  "P38A_HTTP_PROOF|$PROOF_DIR/p38a-http-proof.test.ts"
  "P38B_HTTP_PROOF|$PROOF_DIR/p38b-http-proof.test.ts"
  "P38C_HTTP_PROOF|$PROOF_DIR/p38c-http-proof.test.ts"
  "P38C_PACK_SALE_PROOF|$PROOF_DIR/p38c-pack-sale-proof.test.ts"
  "P53_HTTP_PROOF|$PROOF_DIR/p53-http-proof.test.ts"
  "P41_HTTP_PROOF|$PROOF_DIR/p41-http-proof.test.ts"
  "P41BIS_HTTP_PROOF|$PROOF_DIR/p41bis-http-proof.test.ts"
  "P42A_HTTP_PROOF|$PROOF_DIR/p42a-http-proof.test.ts"
  "P42B_HTTP_PROOF|$PROOF_DIR/p42b-http-proof.test.ts"
  "P42C_HTTP_PROOF|$PROOF_DIR/p42c-http-proof.test.ts"
  "P43_HTTP_PROOF|$PROOF_DIR/p43-http-proof.test.ts"
  "P43BIS_HTTP_PROOF|$PROOF_DIR/p43bis-http-proof.test.ts"
  "P44_HTTP_PROOF|$PROOF_DIR/p44-http-proof.test.ts"
  "P51_HTTP_PROOF|$PROOF_DIR/p51-http-proof.test.ts"
  "P52_HTTP_PROOF|$PROOF_DIR/p52-http-proof.test.ts"
  "P21_HTTP_PROOF|$PROOF_DIR/product-http-proof.test.ts"
  "P22_HTTP_PROOF|$PROOF_DIR/pack-http-proof.test.ts"
  "P22_SCENARIO_PROOF|$PROOF_DIR/pack-scenario-proof.test.ts"
  "P23_HTTP_PROOF|$PROOF_DIR/batch-http-proof.test.ts"
  "P23_SCENARIO_PROOF|$PROOF_DIR/batch-scenario-proof.test.ts"
  "P23_SCENARIO_PROOF|$PROOF_DIR/pack-reconciliation-proof.test.ts"
  "P24_HTTP_PROOF|$PROOF_DIR/p24-http-proof.test.ts"
  "P24_SCENARIO_PROOF|$PROOF_DIR/p24-scenario-proof.test.ts"
  "P25_SUPPLIER_DEBT_PROOF|$PROOF_DIR/p25-supplier-debt-proof.test.ts"
  "P31_HTTP_PROOF|$PROOF_DIR/pos-http-proof.test.ts"
  "P31_PERF_PROOF|$PROOF_DIR/pos-performance.test.ts"
  "P32_HTTP_PROOF|$PROOF_DIR/p32-http-proof.test.ts"
  "P35_SCENARIO_PROOF|$PROOF_DIR/p35-scenario-proof.test.ts"
  "P38C_TIMING_PROOF|$PROOF_DIR/p38c-sale-timing.test.ts"
)

# La preuve complémentaire de recette : config dédié.
RECETTE_PROOF="P61_RECETTE_HTTP|tests/p61-recette-http.test.ts|tests/vitest.config.ts"

# Rejoue une preuve, dans un état de base neuf.
#
# @param $1 Variable d'environnement de la preuve.
# @param $2 Fichier de preuve.
# @param $3 Config vitest (facultatif).
run_proof() {
  local var="$1"
  local file="$2"
  local config="${3:-}"
  local log="$LOG_DIR/proof-$(echo "$var" | tr 'A-Z' 'a-z').log"

  pkill -f "next-server" >/dev/null 2>&1
  pkill -f "next start" >/dev/null 2>&1
  sleep 2

  npx prisma migrate reset --force --skip-seed >/dev/null 2>&1
  npx prisma db seed > "$LOG_DIR/seed.log" 2>&1 || echo "  !! SEED FAILED $var"

  nohup npm run start > "$LOG_DIR/server.log" 2>&1 < /dev/null & disown

  local code=""
  for _ in $(seq 1 40); do
    code=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/login || true)
    [ "$code" = "200" ] && break
    sleep 1
  done

  if [ -n "$config" ]; then
    env "$var=1" npx vitest run --config "$config" "$file" > "$log" 2>&1
  else
    env "$var=1" npx vitest run "$file" > "$log" 2>&1
  fi

  local out
  out=$(grep -E "Tests +[0-9]+ (passed|failed)" "$log" | tail -1)
  local verify
  verify=$(npm run db:verify 2>&1 | grep -E "Contrôles réussis" | tail -1)

  echo "### $var -> ${out:-AUCUN RESULTAT} | $verify"
}

# Rejeu ciblé si des arguments sont fournis, sinon rejeu complet.
if [ "$#" -ge 2 ]; then
  run_proof "$1" "$2" "${3:-}"
  exit 0
fi

for entry in "${PROOFS[@]}"; do
  run_proof "${entry%%|*}" "${entry##*|}"
done

IFS='|' read -r rvar rfile rconfig <<< "$RECETTE_PROOF"
run_proof "$rvar" "$rfile" "$rconfig"

echo "=== REJEU COMPLET : 36 preuves ==="
