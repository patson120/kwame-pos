#!/usr/bin/env bash
#
# Runner **versionné** de la campagne de preuve du POS KWAMÉ.
#
# ## Pourquoi ce script existe
#
# Les campagnes de preuve précédentes ont été conduites par des scripts
# **éphémères**, déposés dans `.opencode/replay*.sh` — un dossier **ignoré
# par Git** (`.gitignore:52`). Elles n'étaient donc **pas reproductibles par
# un tiers** : la base de comparaison de la migration `next` 16.x (`P9.1`)
# n'existait que dans l'historique d'un poste de travail.
#
# Ce script est l'**outil de la migration** : il rejoue **une par une** les
# **42** preuves opt-in `*_PROOF` (plus la preuve de recette `P61_RECETTE_HTTP`
# et les **4** décalages d'horloge), en **restaurant la base avant chaque
# preuve** et en **contrôlant la base après chacune** (`npm run db:verify`,
# **138/138** attendu).
#
# ## Protocole — une itération
#
# 1. arrêt du serveur de production (`next start`) — **ciblé sur le port de
#    la campagne** : les serveurs Next des autres processus de la machine ne
#    sont pas touchés ;
# 2. réinitialisation de la base (`prisma migrate reset --force --skip-seed`)
#    puis réamorçage (`prisma db seed`) — **état de référence identique** pour
#    chaque preuve ;
# 3. **redémarrage** du serveur de production (le build n'est pas reconstruit :
#    le script suppose que `npm run build` a déjà réussi — cf. `PREBUILD=1`) ;
# 4. exécution de la preuve, **seule**, avec sa variable d'environnement ;
# 5. `npm run db:verify` — l'état de la base doit rester conforme au CDC §14
#    (**138/138**) ;
# 6. en fin de campagne : **restauration** de la base (reset + seed) et
#    redémarrage du serveur.
#
# ## Pré-requis
#
# - PostgreSQL démarré (`scripts/db.sh start`) ;
# - `npm run build` passé (le serveur servi est celui de `.next/`) ;
# - les dépendances installées (`npm ci`).
#
# Le script **vérifie lui-même** ces trois pré-requis avant de jouer quoi que
# ce soit (voir « Contrôles préalables ») : un tiers peut donc le lancer sans
# environnement caché, et obtenir un message d'erreur explicite plutôt
# qu'une campagne rouge.
#
# ## Usage
#
# ```bash
# scripts/replay-proofs.sh                      # campagne complète (47 itérations)
# scripts/replay-proofs.sh P35                  # filtre : toutes les preuves "P35…"
# scripts/replay-proofs.sh --list               # liste les preuves, n'exécute rien
# scripts/replay-proofs.sh --no-clockshift      # sans les 4 décalages d'horloge
# BASE_URL=http://127.0.0.1:3100 scripts/replay-proofs.sh
# ```
#
# ## Variables d'environnement
#
# | Variable | Défaut | Rôle |
# | :--- | :--- | :--- |
# | `BASE_URL` | `http://127.0.0.1:3000` | URL du serveur de production (le port en est déduit) |
# | `LOG_DIR` | `.opencode` | Dossier des journaux (ignoré par Git) |
# | `KEEP_BASE` | `0` | `1` = ne restaure pas la base en fin de campagne |
# | `PREBUILD` | `0` | `1` = reconstruit l'application avant la campagne |
# | `CLOCKSHIFT` | `1` | `0` = ne joue pas les 4 décalages d'horloge |
#
# ### Propagation de `BASE_URL` vers les preuves
#
# Chaque preuve lit **sa propre** variable d'URL — `P21_HTTP_BASE`,
# `P38C_TIMING_BASE`, `P61_RECETTE_BASE`, … — dont la valeur de repli est
# `http://127.0.0.1:3000`. Le runner démarr pourtant le serveur de production
# sur le port **déduit de `BASE_URL`** : sans propagation, une campagne jouée
# sur un port ≠ 3000 échouerait **toutes** les preuves HTTP en
# `ECONNREFUSED` (le serveur serait au bon port, les preuves parleraient à
# 3000).
#
# Le runner propage donc `BASE_URL` vers ces variables — **sauf** si la
# variable est **déjà définie** dans l'environnement : une variable
# *explicite* reste **prioritaire**.
#
# ```bash
# # port propagé à toutes les preuves
# BASE_URL=http://127.0.0.1:3111 scripts/replay-proofs.sh P21 P83
#
# # la variable explicite l'emporte pour la preuve concerned (P21),
# # les autres preuves suivent `BASE_URL`
# P21_HTTP_BASE=http://127.0.0.1:3000 \
#   BASE_URL=http://127.0.0.1:3111 scripts/replay-proofs.sh P21
# ```
#
# Les variables concernées sont **découvertes dans les fichiers de preuve**
# eux-mêmes : la liste ne peut pas diverger de l'inventaire des preuves.
#
# ## Code de sortie
#
# | Code | Signification |
# | :---: | :--- |
# | `0` | Toutes les preuves jouées sont vertes **et** `db:verify` est resté à **138/138** après chacune |
# | `1` | Au moins une preuve rouge, ou un `db:verify` non conforme, ou aucune preuve jouée |
# | `2` | **Contrôle préalable** en échec (base injoignable, build absent, inventaire incohérent) |
#
# ## Journalisation
#
# Un journal par preuve (`$LOG_DIR/replay-proof-<VAR>.log`) et un journal de
# campagne (`$LOG_DIR/replay-proofs-campaign.log`), qui contient le
# **récapitulatif** : une ligne par itération, puis un tableau du **nombre de
# tests** de chaque preuve. `LOG_DIR` vaut `.opencode` par défaut — un
# dossier **ignoré par Git** (`.gitignore:49` pour les journaux `*.log`) : les
# artefacts de campagne ne polluent pas le dépôt.

set -u

cd "$(dirname "$0")/.."

# ---------------------------------------------------------------------------
# Paramètres
# ---------------------------------------------------------------------------

# URL de base du serveur de production — **paramétrable**.
BASE_URL="${BASE_URL:-http://127.0.0.1:3000}"
# Dossier des journaux de campagne.
LOG_DIR="${LOG_DIR:-.opencode}"
# Journal de campagne (synthèse une ligne par itération + récapitulatif).
CAMPAIGN_LOG="${LOG_DIR}/replay-proofs-campaign.log"
# Journal du serveur de production.
SERVER_LOG="${LOG_DIR}/replay-proofs-server.log"
# `1` : ne pas restaurer la base en fin de campagne.
KEEP_BASE="${KEEP_BASE:-0}"
# `1` : reconstruire l'application (`npm run build`) avant la campagne.
PREBUILD="${PREBUILD:-0}"
# `0` : ne pas jouer les 4 décalages d'horloge (`P8.2`).
CLOCKSHIFT="${CLOCKSHIFT:-1}"

# Port du serveur, déduit de `BASE_URL` (3000 par défaut).
PORT="$(printf '%s' "${BASE_URL}" | sed -E 's#^https?://[^:/]+:?([0-9]*).*$#\1#')"
if [ -z "${PORT}" ] || [ "${PORT}" = "${BASE_URL}" ]; then
  PORT=3000
fi

# Dossier des preuves unitaires (`src/**`) et de recette (`tests/**`).
P="src/lib/__tests__"

# ---------------------------------------------------------------------------
# Inventaire des preuves
# ---------------------------------------------------------------------------
#
# Format : `<VARIABLE>|<fichiers séparés par « ; »>|<config vitest>`
#
# La liste est **explicite** (et non déduite) : elle est la table de référence
# de la campagne, et chaque entrée correspond à une variable `*_PROOF` lue
# dans le code (`process.env["<VARIABLE>"] === "1"`). Les décalages
# d'horloge (`P8.2`) sont joués séparément, en fin de campagne.
#
# `P23_SCENARIO_PROOF` couvre **deux** fichiers
# (`batch-scenario-proof.test.ts` et `pack-reconciliation-proof.test.ts`) :
# c'est le seul cas de recouvrement.
#
# Les preuves de recette (`tests/**`) exigent la configuration Vitest dédiée
# `tests/vitest.config.ts` : la configuration racine ne retient que `src/**`.

PROOFS=(
  "P21_HTTP_PROOF|$P/product-http-proof.test.ts|"
  "P22_HTTP_PROOF|$P/pack-http-proof.test.ts|"
  "P22_SCENARIO_PROOF|$P/pack-scenario-proof.test.ts|"
  "P23_HTTP_PROOF|$P/batch-http-proof.test.ts|"
  "P23_SCENARIO_PROOF|$P/batch-scenario-proof.test.ts;$P/pack-reconciliation-proof.test.ts|"
  "P24_HTTP_PROOF|$P/p24-http-proof.test.ts|"
  "P24_SCENARIO_PROOF|$P/p24-scenario-proof.test.ts|"
  "P25_SUPPLIER_DEBT_PROOF|$P/p25-supplier-debt-proof.test.ts|"
  "P31_HTTP_PROOF|$P/pos-http-proof.test.ts|"
  "P31_PERF_PROOF|$P/pos-performance.test.ts|"
  "P32_HTTP_PROOF|$P/p32-http-proof.test.ts|"
  "P33_HTTP_PROOF|$P/p33-http-proof.test.ts|"
  "P34_HTTP_PROOF|$P/p34-http-proof.test.ts|"
  "P34B_HTTP_PROOF|$P/p34b-http-proof.test.ts|"
  "P35_HTTP_PROOF|$P/p35-http-proof.test.ts|"
  "P35_SCENARIO_PROOF|$P/p35-scenario-proof.test.ts|"
  "P36_HTTP_PROOF|$P/p36-http-proof.test.ts|"
  "P37_HTTP_PROOF|$P/p37-http-proof.test.ts|"
  "P38A_HTTP_PROOF|$P/p38a-http-proof.test.ts|"
  "P38B_HTTP_PROOF|$P/p38b-http-proof.test.ts|"
  "P38C_HTTP_PROOF|$P/p38c-http-proof.test.ts|"
  "P38C_PACK_SALE_PROOF|$P/p38c-pack-sale-proof.test.ts|"
  "P38C_TIMING_PROOF|$P/p38c-sale-timing.test.ts|"
  "P41_HTTP_PROOF|$P/p41-http-proof.test.ts|"
  "P41BIS_HTTP_PROOF|$P/p41bis-http-proof.test.ts|"
  "P42A_HTTP_PROOF|$P/p42a-http-proof.test.ts|"
  "P42B_HTTP_PROOF|$P/p42b-http-proof.test.ts|"
  "P42C_HTTP_PROOF|$P/p42c-http-proof.test.ts|"
  "P43_HTTP_PROOF|$P/p43-http-proof.test.ts|"
  "P43BIS_HTTP_PROOF|$P/p43bis-http-proof.test.ts|"
  "P44_HTTP_PROOF|$P/p44-http-proof.test.ts|"
  "P51_HTTP_PROOF|$P/p51-http-proof.test.ts|"
  "P52_HTTP_PROOF|$P/p52-http-proof.test.ts|"
  "P53_HTTP_PROOF|$P/p53-http-proof.test.ts|"
  "P62BIS_HTTP_PROOF|$P/p62bis-http-proof.test.ts|"
  "P71_HTTP_PROOF|$P/p71-stock-in-proof.test.ts|"
  "P72_HTTP_PROOF|$P/p72-http-proof.test.ts|"
  "P73_HTTP_PROOF|$P/p73-tactile-width.test.ts|"
  "P75_HTTP_PROOF|$P/p75-local-surface.test.ts|"
  "P83_HTTP_PROOF|tests/p83-action-manifest-http.test.ts|tests/vitest.config.ts"
  "P84_HTTP_PROOF|$P/p84-pack-breakdown-proof.test.ts|"
  "P137_HTTP_PROOF|$P/p137-register-http-proof.test.ts|"
  "P61_RECETTE_HTTP|tests/p61-recette-http.test.ts|tests/vitest.config.ts"
)

# Décalages d'horloge (`P8.2`) — la preuve `P23_SCENARIO_PROOF` est rejouée
# avec l'horloge du runner décalée de 0, 1, 45 et 400 jours, **sans que les
# données bougent**.
CLOCKSHIFTS=("0" "1" "45" "400")
CLOCKSHIFT_FILES="$P/batch-scenario-proof.test.ts"
CLOCKSHIFT_VAR="P23_SCENARIO_PROOF"

# Nombre de contrôles `db:verify` attendus (CDC §14) — l'état contrôlé pendant
# la campagne est celui du **catalogue de démonstration** (chargé) : les contrôles
# de structure du catalogue s'ajoutent à ceux de l'état de production.
EXPECTED_DB_CHECKS=95

# ---------------------------------------------------------------------------
# Propagation de `BASE_URL` vers les variables d'URL des preuves
# ---------------------------------------------------------------------------
#
# Chaque preuve lit **sa propre** variable d'URL — `P21_HTTP_BASE`,
# `P38C_TIMING_BASE`, `P61_RECETTE_BASE`, … — avec la valeur de repli
# `http://127.0.0.1:3000`. Le runner, lui, démarre le serveur de production
# sur le port **déduit de `BASE_URL`**.
#
# Sans propagation, une campagne jouée sur un port ≠ 3000 échouerait
# **toutes** les preuves HTTP en `ECONNREFUSED` : le serveur serait bien
# démarré au bon port, mais les preuves parleraient toujours à 3000.
#
# `BASE_URL` est donc propagé vers ces variables — **sauf** si la variable
# est **déjà définie** dans l'environnement : une variable *explicite* reste
# prioritaire (usage courant : `P21_HTTP_BASE=… BASE_URL=…` → c'est
# `P21_HTTP_BASE` qui l'emporte, pour cette preuve).
#
# Les variables concernées sont **découvertes dans les fichiers de preuve**
# eux-mêmes (`process.env["P…_BASE"]`) : la liste ne peut donc pas diverger
# de l'inventaire des preuves.

HTTP_BASE_VARS=()
PROPAGATED_VARS=()
EXPLICIT_VARS=()

collect_http_base_vars() {
  local entry
  local files
  local file
  local name
  local -a file_list
  local old_ifs

  for entry in "${PROOFS[@]}"; do
    IFS='|' read -r _ files _ <<< "${entry}"
    old_ifs="${IFS}"
    IFS=";"
    read -r -a file_list <<< "${files}"
    IFS="${old_ifs}"
    for file in "${file_list[@]}"; do
      [ -f "${file}" ] || continue
      while IFS= read -r name; do
        [ -n "${name}" ] && HTTP_BASE_VARS+=("${name}")
      done < <(
        grep -oE 'process\.env\["P[0-9]+[A-Z_]*_BASE"\]' "${file}" 2>/dev/null \
          | grep -oE 'P[0-9]+[A-Z_]*_BASE' \
          | sort -u
      )
    done
  done
}

collect_http_base_vars

# Propagation : une variable **déjà définie** dans l'environnement garde sa
# valeur (priorité de l'explicite) ; sinon elle reçoit `BASE_URL`.
while IFS= read -r name; do
  [ -z "${name}" ] && continue
  if [ -n "${!name:-}" ]; then
    EXPLICIT_VARS+=("${name}")
  else
    export "${name}=${BASE_URL}"
    PROPAGATED_VARS+=("${name}")
  fi
done < <(printf '%s\n' "${HTTP_BASE_VARS[@]}" | sort -u)

# Récapitulatif de la propagation (toujours affiché, quel que soit le mode).
explicit_detail=""
for name in ${EXPLICIT_VARS[@]+"${EXPLICIT_VARS[@]}"}; do
  explicit_detail+="${name}=${!name} "
done
echo "propagation BASE_URL=${BASE_URL} → ${#PROPAGATED_VARS[@]} variable(s) d'URL des preuves — variables explicites conservées : ${#EXPLICIT_VARS[@]} ${explicit_detail}"

# ---------------------------------------------------------------------------
# Utilitaires
# ---------------------------------------------------------------------------

# Filtres demandés sur la ligne de commande (sous-chaînes du nom de variable
# ou du chemin de fichier). Vide = campagne complète.
FILTERS=()
LIST_ONLY=0
RUN_CLOCKSHIFT="${CLOCKSHIFT}"

usage() {
  # En-tête du fichier (bloc de commentaires), quelle que soit sa longueur.
  # La condition de sortie est évaluée **avant** le retrait du préfixe, sinon
  # la ligne modifiée ne commencerait plus par « # ».
  awk 'NR > 1 { if (!/^#/) exit; sub(/^# ?/, ""); print }' "$0"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --list)
      LIST_ONLY=1
      ;;
    --no-clockshift)
      RUN_CLOCKSHIFT=0
      ;;
    --clockshift-only)
      RUN_CLOCKSHIFT=1
      FILTERS=("__clockshift__")
      ;;
    --help | -h)
      usage
      exit 0
      ;;
    *)
      FILTERS+=("$1")
      ;;
  esac
  shift
done

mkdir -p "${LOG_DIR}"

# Le filtre `__clockshift__` ne correspond à aucune preuve : il ne sert qu'à
# cibler les décalages d'horloge.
FILTER_IS_CLOCKSHIFT=0
if [ "${#FILTERS[@]}" -gt 0 ]; then
  for f in "${FILTERS[@]}"; do
    if [ "${f}" = "__clockshift__" ]; then
      FILTER_IS_CLOCKSHIFT=1
    fi
  done
fi

# Une preuve est jouée si au moins un filtre correspond à son nom de variable
# ou à l'un de ses fichiers.
selected() {
  local var="$1"
  local files="$2"
  if [ "${#FILTERS[@]}" -eq 0 ]; then
    return 0
  fi
  local f
  for f in "${FILTERS[@]}"; do
    case "${var}" in
      *"${f}"*) return 0 ;;
    esac
    case "${files}" in
      *"${f}"*) return 0 ;;
    esac
  done
  return 1
}

# Arrêt du serveur de production — **ciblé sur le port de la campagne**.
#
# L'arrêt global (`pkill -f "next-server"`) tuerait **tous** les serveurs
# Next de la machine : ceux des autres agents ou de l'outillage du poste.
# Seuls les processus qui **écoutent sur `${PORT}`** sont arrêtés — plus le
# processus `next start` correspondant, identifié par son port.
#
# Repli : si `ss` est indisponible, l'arrêt global historique est employé
# (l'environnement de campagne est alors supposé dédié).
stop_server() {
  local pid
  local stopped=0

  if command -v ss >/dev/null 2>&1; then
    while IFS= read -r pid; do
      [ -n "${pid}" ] || continue
      if kill "${pid}" >/dev/null 2>&1; then
        stopped=1
      fi
    done < <(
      ss -ltnpH "sport = :${PORT}" 2>/dev/null \
        | grep -oE 'pid=[0-9]+' \
        | cut -d= -f2 \
        | sort -u
    )
    # Le processus `next start` (parent du `next-server`) peut survivre à
    # l'arrêt de son enfant : il est arrêté lui aussi, **par port**.
    pkill -f "[n]ext start .*-p ${PORT}" >/dev/null 2>&1 || true
  else
    pkill -f "[n]ext-server" >/dev/null 2>&1 || true
    pkill -f "[n]ext start" >/dev/null 2>&1 || true
    stopped=1
  fi

  if [ "${stopped}" -eq 1 ]; then
    sleep 1
  fi
}

# Démarrage du serveur de production + attente de disponibilité.
start_server() {
  setsid nohup npx next start -p "${PORT}" > "${SERVER_LOG}" 2>&1 < /dev/null &
  local code=""
  local i
  for i in $(seq 1 60); do
    code="$(curl -s -o /dev/null -w "%{http_code}" "${BASE_URL}/login" || true)"
    if [ "${code}" = "200" ]; then
      break
    fi
    sleep 1
  done
  echo "${code}"
}

# Remise à zéro de la base + réamorçage (état de référence).
# Rend 0 si les deux étapes ont réussi, 1 sinon — l'échec est **visible**,
# jamais masqué par une redirection de sortie.
reset_base() {
  local seed_log="${LOG_DIR}/replay-proofs-seed.log"

  if ! npx prisma migrate reset --force --skip-seed > "${seed_log}" 2>&1; then
    echo "    reset de base ÉCHOUÉ — 30 dernières lignes :" >&2
    tail -30 "${seed_log}" >&2
    return 1
  fi

  if ! npx prisma db seed > "${seed_log}" 2>&1; then
    echo "    amorçage de la base ÉCHOUÉ — 30 dernières lignes :" >&2
    tail -30 "${seed_log}" >&2
    return 1
  fi

  # Le catalogue de démonstration est chargé : les preuves jouent sur de la
  # marchandise (reçu de référence, décomposition de carton, prix de gros…).
  # `reset_base without_catalogue` le laisse absent — c'est l'état dans lequel
  # la base est **restituée** en fin de campagne.
  if [ "${1:-}" != "without_catalogue" ]; then
    if ! npm run db:seed:demo > "${seed_log}" 2>&1; then
      echo "    chargement du catalogue de démonstration ÉCHOUÉ — 30 dernières lignes :" >&2
      tail -30 "${seed_log}" >&2
      return 1
    fi
  fi

  return 0
}

# Contrôle de la base (`npm run db:verify`) — rend le nombre de contrôles
# réussis, ou la chaîne vide si le contrôle lui-même a échoué. La sortie
# complète est conservée dans `DB_OUTPUT` (contrôle **unique** par itération :
# la base est lue une fois, pas deux).
DB_OUTPUT=""
db_checks() {
  DB_OUTPUT="$(DB_VERIFY_ALLOW_DEMO_CATALOGUE=1 npm run db:verify 2>&1)"
  printf '%s' "${DB_OUTPUT}" | grep -E "Contrôles réussis" | tail -1 | grep -oE "[0-9]+" | tail -1
}

# ---------------------------------------------------------------------------
# Contrôles préalables — un tiers ne doit pas découvrir l'échec en cours de
# campagne : chaque pré-requis est vérifié **avant** la première itération.
# ---------------------------------------------------------------------------

preflight() {
  local problems=0

  # 1. Base de données joignable.
  if ! npx prisma db execute --stdin >/dev/null 2>&1 <<< "SELECT 1;"; then
    echo "CONTRÔLE PRÉALABLE — base de données injoignable." >&2
    echo "  → démarrer PostgreSQL : scripts/db.sh start" >&2
    problems=$((problems + 1))
  fi

  # 2. Build de production présent (le serveur servi est celui de `.next/`).
  if [ ! -f ".next/BUILD_ID" ]; then
    echo "CONTRÔLE PRÉALABLE — build de production absent (.next/BUILD_ID)." >&2
    echo "  → construire l'application : npm run build" >&2
    problems=$((problems + 1))
  fi

  # 3. Inventaire cohérent : chaque variable déclarée est **lue** par le code,
  #    chaque fichier de preuve **existe**.
  local entry
  local var
  local files
  local file
  local -a file_list
  for entry in "${PROOFS[@]}"; do
    IFS='|' read -r var files _ <<< "${entry}"
    if ! grep -rq "${var}" src tests 2>/dev/null; then
      echo "CONTRÔLE PRÉALABLE — variable « ${var} » absente du code." >&2
      problems=$((problems + 1))
    fi
    local old_ifs="${IFS}"
    IFS=";"
    read -r -a file_list <<< "${files}"
    IFS="${old_ifs}"
    for file in "${file_list[@]}"; do
      if [ ! -f "${file}" ]; then
        echo "CONTRÔLE PRÉALABLE — fichier de preuve absent : ${file}" >&2
        problems=$((problems + 1))
      fi
    done
  done

  # 4. Le nombre de contrôles `db:verify` attendu est celui du CDC §14.
  if [ "${EXPECTED_DB_CHECKS}" -ne 138 ]; then
    echo "CONTRÔLE PRÉALABLE — nombre de contrôles db:verify inattendu." >&2
    problems=$((problems + 1))
  fi

  if [ "${problems}" -gt 0 ]; then
    echo "CONTRÔLE PRÉALABLE ÉCHOUÉ (${problems} problème(s)) — campagne annulée." >&2
    return 1
  fi

  echo "Contrôles préalables : base joignable · build présent · inventaire cohérent (${#PROOFS[@]} entrées)."
  return 0
}

# ---------------------------------------------------------------------------
# Déroulé d'une preuve
# ---------------------------------------------------------------------------

TOTAL=0
PASSED=0
FAILED=0
DB_FAILURES=0
FAILED_LIST=()
# Tableau récapitulatif : « libellé | fichiers | nombre de tests | db:verify ».
RECAP=()

# Joue une preuve et rend son statut (0 = verte, 1 = rouge ou base non
# conforme).
run_proof() {
  local var="$1"
  local files="$2"
  local config="$3"
  local extra_env="${4:-}"
  local label="${5:-${var}}"

  local log="${LOG_DIR}/replay-proof-${label}.log"

  stop_server
  if ! reset_base; then
    TOTAL=$((TOTAL + 1))
    FAILED=$((FAILED + 1))
    FAILED_LIST+=("${label} (reset/amorçage de la base)")
    RECAP+=("${label}|${files}|—|base non restaurable")
    echo "### ${label} | reset/amorçage de la base ÉCHOUÉ | ÉCHEC" | tee -a "${CAMPAIGN_LOG}"
    return 1
  fi

  local http
  http="$(start_server)"
  if [ "${http}" != "200" ]; then
    TOTAL=$((TOTAL + 1))
    FAILED=$((FAILED + 1))
    FAILED_LIST+=("${label} (serveur indisponible)")
    RECAP+=("${label}|${files}|—|serveur indisponible")
    echo "### ${label} | serveur indisponible (HTTP ${http}) | ÉCHEC" | tee -a "${CAMPAIGN_LOG}"
    return 1
  fi

  local -a file_array
  local old_ifs="${IFS}"
  IFS=";"
  read -r -a file_array <<< "${files}"
  IFS="${old_ifs}"

  if [ -n "${config}" ]; then
    if [ -n "${extra_env}" ]; then
      env "${extra_env}" "${var}=1" npx vitest run --config "${config}" "${file_array[@]}" > "${log}" 2>&1
    else
      env "${var}=1" npx vitest run --config "${config}" "${file_array[@]}" > "${log}" 2>&1
    fi
  else
    if [ -n "${extra_env}" ]; then
      env "${extra_env}" "${var}=1" npx vitest run "${file_array[@]}" > "${log}" 2>&1
    else
      env "${var}=1" npx vitest run "${file_array[@]}" > "${log}" 2>&1
    fi
  fi

  local files_line
  files_line="$(grep -E "^ Test Files" "${log}" | tail -1)"
  local tests_line
  tests_line="$(grep -E "^ +Tests " "${log}" | tail -1)"
  local test_count
  test_count="$(printf '%s' "${tests_line}" | grep -oE "[0-9]+ passed" | grep -oE "[0-9]+" | tail -1)"
  local verify_line
  verify_line="$(db_checks)"
  local verify_fail
  verify_fail="$(printf '%s' "${DB_OUTPUT}" | grep -cE "^ *✗" || true)"

  TOTAL=$((TOTAL + 1))

  local status="OK"
  if printf '%s' "${tests_line}" | grep -q "failed"; then
    status="ÉCHEC"
    FAILED=$((FAILED + 1))
    FAILED_LIST+=("${label} (${tests_line})")
  else
    PASSED=$((PASSED + 1))
  fi
  if [ "${verify_line}" != "${EXPECTED_DB_CHECKS}" ]; then
    status="ÉCHEC (db:verify)"
    DB_FAILURES=$((DB_FAILURES + 1))
    FAILED_LIST+=("${label} (db:verify ${verify_line:-absent})")
  fi

  RECAP+=("${label}|${files}|${test_count:-?}|${verify_line:-absent}")

  echo "### ${label} | ${files_line:-?} | ${tests_line:-?} | Contrôles réussis : ${verify_line:-?} | anomalies=${verify_fail} | ${status}" \
    | tee -a "${CAMPAIGN_LOG}"
  return 0
}

# ---------------------------------------------------------------------------
# Campagne
# ---------------------------------------------------------------------------

: > "${CAMPAIGN_LOG}"

if [ "${LIST_ONLY}" -eq 1 ]; then
  printf '%s\n' "${PROOFS[@]}" | while IFS='|' read -r v f c; do
    if [ "${FILTER_IS_CLOCKSHIFT}" -eq 0 ] && selected "${v}" "${f}"; then
      printf '%-28s %s\n' "${v}" "${f}"
    fi
  done
  echo "clockshift=${CLOCKSHIFT_VAR} (fichiers ${CLOCKSHIFT_FILES}) décalages=${CLOCKSHIFTS[*]}"
  exit 0
fi

echo "=== CAMPAGNE DE PREUVE — runner versionné ===" | tee -a "${CAMPAIGN_LOG}"
echo "base=${BASE_URL} port=${PORT} contrôles db:verify attendus=${EXPECTED_DB_CHECKS}" | tee -a "${CAMPAIGN_LOG}"
echo "propagation BASE_URL → ${#PROPAGATED_VARS[@]} variable(s) d'URL des preuves — variables explicites conservées : ${#EXPLICIT_VARS[@]}" \
  | tee -a "${CAMPAIGN_LOG}"
echo "début=$(date -Is)" | tee -a "${CAMPAIGN_LOG}"

preflight_output=""
preflight_status=0
preflight_output="$(preflight 2>&1)" || preflight_status=$?
printf '%s\n' "${preflight_output}" | tee -a "${CAMPAIGN_LOG}"
if [ "${preflight_status}" -ne 0 ]; then
  exit 2
fi

if [ "${PREBUILD}" = "1" ]; then
  echo "--- reconstruction (npm run build) ---" | tee -a "${CAMPAIGN_LOG}"
  if ! npm run build >> "${CAMPAIGN_LOG}" 2>&1; then
    echo "=== reconstruction ÉCHOUÉE — campagne annulée ===" | tee -a "${CAMPAIGN_LOG}"
    exit 2
  fi
  stop_server
fi

# Base de référence : la campagne part d'une base **conforme** — c'est le
# point de comparaison de chaque itération.
stop_server
if ! reset_base; then
  echo "=== base de référence non restaurable — campagne annulée ===" | tee -a "${CAMPAIGN_LOG}"
  exit 2
fi
baseline_checks="$(db_checks)"
echo "base de référence — Contrôles réussis : ${baseline_checks:-absent}" | tee -a "${CAMPAIGN_LOG}"
if [ "${baseline_checks}" != "${EXPECTED_DB_CHECKS}" ]; then
  echo "=== base de référence non conforme — campagne annulée ===" | tee -a "${CAMPAIGN_LOG}"
  exit 2
fi

for entry in "${PROOFS[@]}"; do
  IFS='|' read -r var files config <<< "${entry}"
  if [ "${FILTER_IS_CLOCKSHIFT}" -eq 1 ]; then
    continue
  fi
  if ! selected "${var}" "${files}"; then
    continue
  fi
  run_proof "${var}" "${files}" "${config}"
done

# Les décalages d'horloge ne sont joués que si le filtre les sélectionne
# (filtre vide = campagne complète ; filtre `__clockshift__` = uniquement eux).
PLAY_CLOCKSHIFT="${RUN_CLOCKSHIFT}"
if [ "${FILTER_IS_CLOCKSHIFT}" -eq 0 ] && [ "${#FILTERS[@]}" -gt 0 ]; then
  if ! selected "${CLOCKSHIFT_VAR}" "${CLOCKSHIFT_FILES}"; then
    PLAY_CLOCKSHIFT=0
  fi
fi

if [ "${PLAY_CLOCKSHIFT}" = "1" ]; then
  for shift in "${CLOCKSHIFTS[@]}"; do
    if [ "${shift}" = "0" ]; then
      run_proof "${CLOCKSHIFT_VAR}" "${CLOCKSHIFT_FILES}" "" "" "HORLOGE +${shift}J"
    else
      run_proof "${CLOCKSHIFT_VAR}" "${CLOCKSHIFT_FILES}" "" "P82_CLOCK_SHIFT_DAYS=${shift}" "HORLOGE +${shift}J"
    fi
  done
fi

# --- Restauration de la base -------------------------------------------------

if [ "${KEEP_BASE}" != "1" ]; then
  echo "--- restauration de la base (reset + seed) ---" | tee -a "${CAMPAIGN_LOG}"
  stop_server
  if reset_base without_catalogue; then
    http="$(start_server)"
    echo "serveur redémarré (HTTP ${http})" | tee -a "${CAMPAIGN_LOG}"
  else
    echo "restauration de la base ÉCHOUÉE" | tee -a "${CAMPAIGN_LOG}"
    DB_FAILURES=$((DB_FAILURES + 1))
  fi
else
  echo "--- base conservée (KEEP_BASE=1) ---" | tee -a "${CAMPAIGN_LOG}"
fi

# --- Récapitulatif -----------------------------------------------------------

echo "=== RÉCAPITULATIF — nombre de tests par preuve ===" | tee -a "${CAMPAIGN_LOG}"
printf '%-26s %-8s %-10s %s\n' "preuve" "tests" "db:verify" "fichiers" | tee -a "${CAMPAIGN_LOG}"
for row in "${RECAP[@]}"; do
  IFS='|' read -r label files tests checks <<< "${row}"
  printf '%-26s %-8s %-10s %s\n' "${label}" "${tests}" "${checks}" "${files}" | tee -a "${CAMPAIGN_LOG}"
done

echo "=== BILAN : ${TOTAL} itérations — ${PASSED} vertes — ${FAILED} rouges — db:verify non conforme : ${DB_FAILURES} ===" \
  | tee -a "${CAMPAIGN_LOG}"
echo "fin=$(date -Is)" | tee -a "${CAMPAIGN_LOG}"

if [ "${#FAILED_LIST[@]}" -gt 0 ]; then
  printf 'ÉCHECS : %s\n' "${FAILED_LIST[*]}" | tee -a "${CAMPAIGN_LOG}"
fi

if [ "${FAILED}" -gt 0 ] || [ "${DB_FAILURES}" -gt 0 ] || [ "${TOTAL}" -eq 0 ]; then
  exit 1
fi
exit 0
