#!/usr/bin/env bash
# Safe, atomic deployment script for Daoan Tianmingren Phase-1 Fullstack on Aliyun Ubuntu 24.04:
#   Pre-flight checks -> Capture original socrates baseline -> Stage backend release & run single-process DB migration ->
#   Verify NEW backend on isolated temporary candidate port (127.0.0.1:18898) BEFORE touching live traffic ->
#   Atomically switch backend & frontend symlinks, restart daoan-api.service, reload Nginx ->
#   Verify Daoan subpath + original socrates parity -> Explicit fail_and_rollback on ANY error!
# Preserves existing / and /api/ (socrates site) completely untouched!
# Usage: sudo bash deploy/aliyun/deploy-fullstack.sh [REPO_DIR]
set -euo pipefail

if [[ "${EUID}" -ne 0 && "${DAOAN_DEPLOY_DRY_TEST:-0}" != "1" ]]; then
  echo "[ERROR] Please run as root (sudo bash deploy/aliyun/deploy-fullstack.sh)." >&2
  exit 1
fi

REPO_DIR="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
APP_DIR="${APP_DIR:-/opt/daoan-api}"
WEB_BASE="${WEB_BASE:-/var/www/daoan-demo}"
UPLOAD_DIR="${UPLOAD_DIR:-/var/data/daoan-uploads}"
ENV_FILE="${ENV_FILE:-/etc/daoan-api.env}"
AI_ENV_FILE="${AI_ENV_FILE:-/etc/daoan-ai.env}"
RUN_AS_USER="${RUN_AS_USER:-daoan-api}"
CANDIDATE_PORT="${CANDIDATE_PORT:-18898}"
PROD_PORT="${PROD_PORT:-8898}"
NGINX_HOST_URL="${NGINX_HOST_URL:-http://127.0.0.1}"
NGINX_SNIPPET="${NGINX_SNIPPET:-/etc/nginx/snippets/daoan-demo.conf}"
NGINX_SITE="${NGINX_SITE:-/etc/nginx/sites-available/socrates}"
SYSTEMD_UNIT_PATH="${SYSTEMD_UNIT_PATH:-/etc/systemd/system/daoan-api.service}"
HEALTH_RETRIES="${HEALTH_RETRIES:-15}"
HEALTH_SLEEP="${HEALTH_SLEEP:-1}"

STAMP="${STAMP:-$(date -u +"%Y%m%d-%H%M%S")}"
BACKEND_RELEASE_DIR="${APP_DIR}/releases/${STAMP}"
FRONTEND_RELEASE_DIR="${WEB_BASE}/releases/${STAMP}"
NGINX_SNIPPET_BACKUP="${TMPDIR:-/tmp}/daoan-demo-${STAMP}.conf.bak"
SYSTEMD_UNIT_BACKUP="${TMPDIR:-/tmp}/daoan-api-${STAMP}.service.bak"
ENV_FILE_BACKUP="${TMPDIR:-/tmp}/daoan-api-${STAMP}.env.bak"
CANDIDATE_LOG="${TMPDIR:-/tmp}/daoan-candidate-${STAMP}.log"
MIN_UPLOAD_MB="${DAOAN_MIN_UPLOAD_MB:-200}"

PREV_WEB_TARGET=""
PREV_BACKEND_TARGET=""
NGINX_SNIPPET_EXISTED=0
SYSTEMD_UNIT_EXISTED=0
ENV_MODIFIED=0
BACKEND_SWITCHED=0
FRONTEND_SWITCHED=0
NGINX_MODIFIED=0
CANDIDATE_PID=""
ROLLING_BACK=0

OLD_API_WAS_ENABLED=0
OLD_API_WAS_ACTIVE=0
OLD_AI_WAS_ENABLED=0
OLD_AI_WAS_ACTIVE=0
OLD_AI_STOPPED=0

PRE_ROOT_CODE=""
PRE_ROOT_HDR_SIG=""
PRE_ROOT_BODY_SIG=""
PRE_ROOT_LOC=""
PRE_ROOT_BODY_STATIC=1
PRE_API_CODE=""
PRE_API_HDR_SIG=""
PRE_API_BODY_SIG=""
PRE_API_LOC=""
PRE_API_BODY_STATIC=1

run_as_app_user() {
  if [[ "${DAOAN_DEPLOY_DRY_TEST:-0}" == "1" ]]; then
    "$@"
  else
    sudo -u "${RUN_AS_USER}" -E "$@"
  fi
}

chown_app_dir() {
  if [[ "${DAOAN_DEPLOY_DRY_TEST:-0}" != "1" ]]; then
    chown -R "${RUN_AS_USER}:${RUN_AS_USER}" "$1"
  fi
}

atomic_symlink_swap() {
  local target="$1"
  local link_path="$2"
  local tmp_link="${link_path}.swap-$$"
  ln -sfn "${target}" "${tmp_link}"
  if mv --version >/dev/null 2>&1; then
    mv -Tf "${tmp_link}" "${link_path}"
  else
    rm -f "${tmp_link}"
    ln -sfn "${target}" "${link_path}"
  fi
}

stop_candidate() {
  if [[ -n "${CANDIDATE_PID}" ]]; then
    kill "${CANDIDATE_PID}" 2>/dev/null || true
    wait "${CANDIDATE_PID}" 2>/dev/null || true
    CANDIDATE_PID=""
  fi
}

health_json_ok() {
  local json="${1:-}"
  echo "${json}" | grep -q '"ok":true' \
    && echo "${json}" | grep -q '"db":"ok"' \
    && echo "${json}" | grep -q '"storage":"ok"' \
    && echo "${json}" | grep -q '"rubric":"ok"'
}

candidate_health_json_ok() {
  local json="${1:-}"
  health_json_ok "${json}" \
    && echo "${json}" | grep -q '"evidenceData":"ok"' || return 1
  if [[ "${DAOAN_KEEP_UPLOAD_MB:-0}" != "1" ]]; then
    local mb
    mb=$(echo "${json}" | grep -oE '"maxUploadMb":[0-9]+' | head -n 1 | cut -d: -f2 || true)
    if [[ -z "${mb}" || "${mb}" -lt "${MIN_UPLOAD_MB}" ]]; then
      echo "    [HEALTH] maxUploadMb=${mb:-<missing>} is below required ${MIN_UPLOAD_MB} MB" >&2
      return 1
    fi
  fi
  return 0
}

migrate_upload_limit_env() {
  if [[ "${DAOAN_KEEP_UPLOAD_MB:-0}" == "1" ]]; then
    echo "    Skipping MAX_UPLOAD_MB migration (DAOAN_KEEP_UPLOAD_MB=1)."
    return 0
  fi
  local cur_raw cur_val
  cur_raw=$(grep -E '^[[:space:]]*(export[[:space:]]+)?MAX_UPLOAD_MB=' "${ENV_FILE}" 2>/dev/null | tail -n 1 | sed -E 's/^[^=]*=//' | tr -d '"' | tr -d "'" | tr -d '[:space:]' || true)
  cur_val="${cur_raw:-0}"
  if [[ "${cur_val}" =~ ^[0-9]+$ && "${cur_val}" -ge "${MIN_UPLOAD_MB}" ]]; then
    echo "    ${ENV_FILE} MAX_UPLOAD_MB=${cur_val} already >= ${MIN_UPLOAD_MB}; preserving existing value."
    return 0
  fi
  local env_dir tmp_env had_db_url=0
  env_dir=$(dirname "${ENV_FILE}")
  if grep -qE '^[[:space:]]*(export[[:space:]]+)?DATABASE_URL=' "${ENV_FILE}" 2>/dev/null; then
    had_db_url=1
  fi
  tmp_env=$(mktemp "${env_dir}/.daoan-env.tmp.XXXXXX") || fail_and_rollback "Failed to create temp file for ${ENV_FILE} migration"
  if ! awk -v target="${MIN_UPLOAD_MB}" '
    /^[[:space:]]*(export[[:space:]]+)?MAX_UPLOAD_MB=/ { next }
    { print }
    END { print "MAX_UPLOAD_MB=" target }
  ' "${ENV_FILE}" > "${tmp_env}"; then
    rm -f "${tmp_env}" || true
    fail_and_rollback "Failed while writing staged MAX_UPLOAD_MB migration for ${ENV_FILE} (original untouched)"
  fi
  if [[ ! -s "${tmp_env}" ]] || ! grep -q "^MAX_UPLOAD_MB=${MIN_UPLOAD_MB}$" "${tmp_env}"; then
    rm -f "${tmp_env}" || true
    fail_and_rollback "Staged ${ENV_FILE} migration incomplete (original untouched)"
  fi
  if [[ "${had_db_url}" -eq 1 ]] && ! grep -qE '^[[:space:]]*(export[[:space:]]+)?DATABASE_URL=' "${tmp_env}"; then
    rm -f "${tmp_env}" || true
    fail_and_rollback "Staged ${ENV_FILE} migration lost DATABASE_URL (original untouched)"
  fi
  chmod --reference="${ENV_FILE}" "${tmp_env}" 2>/dev/null || chmod 600 "${tmp_env}" 2>/dev/null || true
  chown --reference="${ENV_FILE}" "${tmp_env}" 2>/dev/null || true
  if ! mv -f "${tmp_env}" "${ENV_FILE}"; then
    rm -f "${tmp_env}" || true
    fail_and_rollback "Atomic mv failed while updating ${ENV_FILE} (original untouched)"
  fi
  ENV_MODIFIED=1
  export MAX_UPLOAD_MB="${MIN_UPLOAD_MB}"
  echo "    Migrated ${ENV_FILE} MAX_UPLOAD_MB (${cur_raw:-<unset>} -> ${MIN_UPLOAD_MB}); rollback backup saved."
}

url_status_and_sig() {
  local url="$1"
  local tmp_body tmp_hdr
  tmp_body=$(mktemp)
  tmp_hdr=$(mktemp)
  local code
  code=$(curl -sS -D "${tmp_hdr}" -o "${tmp_body}" -w '%{http_code}' "${url}" 2>/dev/null || true)
  if [[ -z "${code}" ]]; then
    code="000"
  fi
  local sha_cmd="sha256sum"
  if ! command -v sha256sum >/dev/null 2>&1; then
    sha_cmd="shasum -a 256"
  fi
  local location
  location=$(grep -i '^location:' "${tmp_hdr}" 2>/dev/null | head -n 1 | sed -E 's/^[^:]*:[[:space:]]*//' | tr -d '\r' || true)
  local ctype
  ctype=$(grep -i '^content-type:' "${tmp_hdr}" 2>/dev/null | head -n 1 | sed -E 's/^[^:]*:[[:space:]]*//' | tr -d '\r' | tr '[:upper:]' '[:lower:]' || true)
  local hdr_sig
  hdr_sig=$(printf 'content-type:%s\nlocation:%s\n' "${ctype}" "${location}" | ${sha_cmd} | awk '{print $1}')
  local body_sig
  body_sig=$(${sha_cmd} "${tmp_body}" | awk '{print $1}')
  rm -f "${tmp_body}" "${tmp_hdr}"
  printf '%s|%s|%s|%s\n' "${code}" "${hdr_sig}" "${body_sig}" "${location}"
}

verify_socrates_endpoint() {
  local label="$1"
  local pre_code="$2"
  local pre_hdr_sig="$3"
  local pre_body_sig="$4"
  local pre_loc="$5"
  local pre_body_static="$6"
  local post_code="$7"
  local post_hdr_sig="$8"
  local post_body_sig="$9"
  local post_loc="${10}"

  if [[ "${post_code}" == "000" || "${post_code}" -ge 500 ]]; then
    fail_and_rollback "Original socrates '${label}' returned HTTP ${post_code}!"
  fi
  if [[ -n "${pre_code}" && "${pre_code}" != "000" && "${pre_code}" -lt 500 ]]; then
    if [[ "${post_code}" != "${pre_code}" ]]; then
      fail_and_rollback "Original socrates '${label}' status shifted (before=${pre_code}, after=${post_code})!"
    fi
    if [[ "${post_loc}" != "${pre_loc}" ]]; then
      fail_and_rollback "Original socrates '${label}' Location shifted (before='${pre_loc}', after='${post_loc}')!"
    fi
    if [[ "${pre_body_static}" -eq 1 && "${post_body_sig}" != "${pre_body_sig}" ]]; then
      fail_and_rollback "Original socrates '${label}' response fingerprint changed after cutover (before=${pre_body_sig:0:12}, after=${post_body_sig:0:12})!"
    fi
    if [[ "${post_hdr_sig}" != "${pre_hdr_sig}" ]]; then
      fail_and_rollback "Original socrates '${label}' response header fingerprint changed after cutover (before=${pre_hdr_sig:0:12}, after=${post_hdr_sig:0:12})!"
    fi
  fi
}

fail_and_rollback() {
  local reason="${1:-Unknown deployment error}"
  if [[ "${ROLLING_BACK}" -eq 1 ]]; then
    exit 1
  fi
  ROLLING_BACK=1
  trap - ERR

  echo "[ROLLBACK] Deployment failed: ${reason}" >&2
  stop_candidate

  if [[ "${FRONTEND_SWITCHED}" -eq 1 ]]; then
    if [[ -n "${PREV_WEB_TARGET}" && -d "${PREV_WEB_TARGET}" ]]; then
      atomic_symlink_swap "${PREV_WEB_TARGET}" "${WEB_BASE}/current" || true
      echo "[ROLLBACK] Restored ${WEB_BASE}/current -> ${PREV_WEB_TARGET}" >&2
    else
      rm -f "${WEB_BASE}/current" || true
      echo "[ROLLBACK] Removed initial ${WEB_BASE}/current symlink" >&2
    fi
  fi

  if [[ "${NGINX_MODIFIED}" -eq 1 ]]; then
    if [[ "${NGINX_SNIPPET_EXISTED}" -eq 1 && -f "${NGINX_SNIPPET_BACKUP}" ]]; then
      cp "${NGINX_SNIPPET_BACKUP}" "${NGINX_SNIPPET}" || true
    else
      rm -f "${NGINX_SNIPPET}" || true
    fi
    if nginx -t >/dev/null 2>&1; then
      systemctl reload nginx || true
      echo "[ROLLBACK] Restored ${NGINX_SNIPPET} and reloaded Nginx" >&2
    else
      echo "[ROLLBACK][WARN] nginx -t failed while restoring snippet" >&2
    fi
  fi

  local env_restore_failed=0
  if [[ "${ENV_MODIFIED}" -eq 1 && -f "${ENV_FILE_BACKUP}" ]]; then
    local rb_dir rb_tmp
    rb_dir=$(dirname "${ENV_FILE}")
    rb_tmp=$(mktemp "${rb_dir}/.daoan-env-rb.tmp.XXXXXX" 2>/dev/null || true)
    if [[ -n "${rb_tmp}" ]] \
      && cp -p "${ENV_FILE_BACKUP}" "${rb_tmp}" 2>/dev/null \
      && [[ -s "${rb_tmp}" ]] \
      && cmp -s "${ENV_FILE_BACKUP}" "${rb_tmp}" 2>/dev/null \
      && mv -f "${rb_tmp}" "${ENV_FILE}" 2>/dev/null; then
      echo "[ROLLBACK] Restored original ${ENV_FILE} atomically from backup" >&2
    else
      [[ -n "${rb_tmp}" ]] && rm -f "${rb_tmp}" 2>/dev/null || true
      env_restore_failed=1
      echo "[ROLLBACK][ERROR] Failed to restore ${ENV_FILE}; preserving original backup at ${ENV_FILE_BACKUP}" >&2
    fi
  fi

  if [[ "${BACKEND_SWITCHED}" -eq 1 ]]; then
    if [[ "${OLD_API_WAS_ACTIVE}" -eq 1 && "${OLD_AI_WAS_ACTIVE}" -eq 0 && -n "${PREV_BACKEND_TARGET}" && -d "${PREV_BACKEND_TARGET}" ]]; then
      atomic_symlink_swap "${PREV_BACKEND_TARGET}" "${APP_DIR}/current" || true
      if [[ "${SYSTEMD_UNIT_EXISTED}" -eq 1 && -f "${SYSTEMD_UNIT_BACKUP}" ]]; then
        cp "${SYSTEMD_UNIT_BACKUP}" "${SYSTEMD_UNIT_PATH}" || true
      fi
      if [[ "${OLD_API_WAS_ENABLED}" -eq 0 ]]; then
        systemctl disable daoan-api.service || true
      fi
      systemctl daemon-reload || true
      systemctl restart daoan-api.service || true
      echo "[ROLLBACK] Restored ${APP_DIR}/current -> ${PREV_BACKEND_TARGET} and restarted daoan-api.service" >&2

      # Re-verify rolled-back service health
      local rb_ok=0
      for _ in $(seq 1 10); do
        local rb_json
        rb_json=$(curl -fsS "http://127.0.0.1:${PROD_PORT}/daoan/api/health" 2>/dev/null || true)
        if health_json_ok "${rb_json}"; then
          rb_ok=1
          echo "[ROLLBACK] Verified previous daoan-api.service recovered healthy." >&2
          break
        fi
        sleep "${HEALTH_SLEEP}"
      done
      if [[ "${rb_ok}" -ne 1 ]]; then
        echo "[ROLLBACK][WARN] Rolled-back daoan-api.service did not report healthy within timeout." >&2
      fi
    else
      systemctl stop daoan-api.service || true
      if [[ "${OLD_API_WAS_ENABLED}" -eq 0 ]]; then
        systemctl disable daoan-api.service || true
      fi
      if [[ -n "${PREV_BACKEND_TARGET}" && -d "${PREV_BACKEND_TARGET}" ]]; then
        atomic_symlink_swap "${PREV_BACKEND_TARGET}" "${APP_DIR}/current" || true
        echo "[ROLLBACK] Restored ${APP_DIR}/current -> ${PREV_BACKEND_TARGET} (daoan-api.service stopped)" >&2
      else
        rm -f "${APP_DIR}/current" || true
        echo "[ROLLBACK] Removed ${APP_DIR}/current symlink (daoan-api.service stopped)" >&2
      fi
      if [[ "${SYSTEMD_UNIT_EXISTED}" -eq 1 && -f "${SYSTEMD_UNIT_BACKUP}" ]]; then
        cp "${SYSTEMD_UNIT_BACKUP}" "${SYSTEMD_UNIT_PATH}" || true
      elif [[ "${SYSTEMD_UNIT_EXISTED}" -eq 0 ]]; then
        rm -f "${SYSTEMD_UNIT_PATH}" || true
      fi
      systemctl daemon-reload || true
      echo "[ROLLBACK] Stopped daoan-api.service to release port ${PROD_PORT}" >&2
    fi
  fi

  if [[ "${OLD_AI_STOPPED}" -eq 1 ]]; then
    if [[ "${OLD_AI_WAS_ACTIVE}" -eq 1 ]]; then
      if systemctl is-active --quiet daoan-api.service 2>/dev/null; then
        systemctl stop daoan-api.service || true
      fi
      if [[ "${OLD_API_WAS_ENABLED}" -eq 0 ]] && systemctl is-enabled --quiet daoan-api.service 2>/dev/null; then
        systemctl disable daoan-api.service || true
      fi
    fi
    if [[ "${OLD_AI_WAS_ENABLED}" -eq 1 ]]; then
      systemctl enable daoan-ai.service || true
      echo "[ROLLBACK] Re-enabled legacy daoan-ai.service" >&2
    fi
    if [[ "${OLD_AI_WAS_ACTIVE}" -eq 1 ]]; then
      systemctl start daoan-ai.service || true
      local old_ai_ok=0
      for _ in $(seq 1 5); do
        if systemctl is-active --quiet daoan-ai.service 2>/dev/null; then
          old_ai_ok=1
          echo "[ROLLBACK] Verified legacy daoan-ai.service recovered active." >&2
          break
        fi
        sleep "${HEALTH_SLEEP}"
      done
      if [[ "${old_ai_ok}" -ne 1 ]]; then
        echo "[ROLLBACK][WARN] Legacy daoan-ai.service did not report active within timeout." >&2
      fi
    fi
  fi

  # Re-check original socrates '/' and '/api/' availability & parity after rollback
  if [[ -n "${PRE_ROOT_CODE}" || -n "${PRE_API_CODE}" ]]; then
    local rb_root_code rb_root_hdr_sig rb_root_body_sig rb_root_loc
    local rb_api_code rb_api_hdr_sig rb_api_body_sig rb_api_loc
    IFS='|' read -r rb_root_code rb_root_hdr_sig rb_root_body_sig rb_root_loc <<< "$(url_status_and_sig "${NGINX_HOST_URL}/")"
    IFS='|' read -r rb_api_code rb_api_hdr_sig rb_api_body_sig rb_api_loc <<< "$(url_status_and_sig "${NGINX_HOST_URL}/api/")"
    echo "[ROLLBACK] Post-rollback original site '/': HTTP=${rb_root_code} location='${rb_root_loc}' body=${rb_root_body_sig:0:12}" >&2
    echo "[ROLLBACK] Post-rollback original site '/api/': HTTP=${rb_api_code} location='${rb_api_loc}' body=${rb_api_body_sig:0:12}" >&2
    if [[ -n "${PRE_ROOT_CODE}" && "${PRE_ROOT_CODE}" != "000" && "${PRE_ROOT_CODE}" -lt 500 ]]; then
      if [[ "${rb_root_code}" != "${PRE_ROOT_CODE}" || "${rb_root_loc}" != "${PRE_ROOT_LOC}" || ( "${PRE_ROOT_BODY_STATIC}" -eq 1 && "${rb_root_body_sig}" != "${PRE_ROOT_BODY_SIG}" ) || "${rb_root_hdr_sig}" != "${PRE_ROOT_HDR_SIG}" ]]; then
        echo "[ROLLBACK][WARN] Post-rollback original site '/' does not match baseline (before=${PRE_ROOT_CODE}/'${PRE_ROOT_LOC}'/${PRE_ROOT_BODY_SIG:0:12}, after=${rb_root_code}/'${rb_root_loc}'/${rb_root_body_sig:0:12})!" >&2
      fi
    fi
    if [[ -n "${PRE_API_CODE}" && "${PRE_API_CODE}" != "000" && "${PRE_API_CODE}" -lt 500 ]]; then
      if [[ "${rb_api_code}" != "${PRE_API_CODE}" || "${rb_api_loc}" != "${PRE_API_LOC}" || ( "${PRE_API_BODY_STATIC}" -eq 1 && "${rb_api_body_sig}" != "${PRE_API_BODY_SIG}" ) || "${rb_api_hdr_sig}" != "${PRE_API_HDR_SIG}" ]]; then
        echo "[ROLLBACK][WARN] Post-rollback original site '/api/' does not match baseline (before=${PRE_API_CODE}/'${PRE_API_LOC}'/${PRE_API_BODY_SIG:0:12}, after=${rb_api_code}/'${rb_api_loc}'/${rb_api_body_sig:0:12})!" >&2
      fi
    fi
  fi

  if [[ "${env_restore_failed:-0}" -eq 0 ]]; then
    rm -f "${NGINX_SNIPPET_BACKUP}" "${SYSTEMD_UNIT_BACKUP}" "${ENV_FILE_BACKUP}" "${CANDIDATE_LOG}"
  else
    rm -f "${NGINX_SNIPPET_BACKUP}" "${SYSTEMD_UNIT_BACKUP}" "${CANDIDATE_LOG}"
    echo "[ROLLBACK][ERROR] Backup retained at ${ENV_FILE_BACKUP} for manual recovery." >&2
  fi
  exit 1
}

trap 'fail_and_rollback "Unexpected command failure at line ${LINENO}"' ERR

echo "==> [1/8] Running pre-flight checks..."
for cmd in rsync python3 nginx curl systemctl su; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    fail_and_rollback "Required command '${cmd}' not found. Run setup-pg-and-swap.sh first."
  fi
done

if [[ ! -f "${ENV_FILE}" ]]; then
  fail_and_rollback "${ENV_FILE} not found. Run deploy/aliyun/setup-pg-and-swap.sh first."
fi

unset APP_ENV APP_JWT_SECRET AI_SETTINGS_ENCRYPTION_KEY
set -a
# shellcheck source=/dev/null
source "${ENV_FILE}"
set +a

PRIMARY_APP_ENV="${APP_ENV:-}"
if [[ "${PRIMARY_APP_ENV}" != "production" ]]; then
  fail_and_rollback "Production deployment requires APP_ENV=production in ${ENV_FILE} (got APP_ENV='${PRIMARY_APP_ENV:-<unset>}'). Run setup-pg-and-swap.sh first."
fi
if [[ -z "${APP_JWT_SECRET:-}" || -z "${AI_SETTINGS_ENCRYPTION_KEY:-}" ]]; then
  fail_and_rollback "APP_JWT_SECRET and AI_SETTINGS_ENCRYPTION_KEY must both be set in ${ENV_FILE}."
fi

if [[ -f "${AI_ENV_FILE}" ]]; then
  set -a
  # shellcheck source=/dev/null
  source "${AI_ENV_FILE}"
  set +a
  if [[ "${APP_ENV:-}" != "production" ]]; then
    fail_and_rollback "Auxiliary env file ${AI_ENV_FILE} overrode APP_ENV to '${APP_ENV:-<unset>}'; production deployment requires APP_ENV=production."
  fi
fi

if [[ ! -f "${NGINX_SITE}" ]]; then
  fail_and_rollback "Expected Nginx site file ${NGINX_SITE} not found."
fi
if ! grep -q "include ${NGINX_SNIPPET};" "${NGINX_SITE}" && ! grep -q 'include /etc/nginx/snippets/daoan-demo.conf;' "${NGINX_SITE}"; then
  fail_and_rollback "${NGINX_SITE} does not include ${NGINX_SNIPPET}. Add the include safely before deploying."
fi

if ! su - postgres -c "pg_isready -q"; then
  fail_and_rollback "PostgreSQL is not ready."
fi

if [[ "${DAOAN_DEPLOY_DRY_TEST:-0}" == "1" ]]; then
  test -w "${UPLOAD_DIR}" || fail_and_rollback "Upload directory ${UPLOAD_DIR} is not writable."
else
  if ! sudo -u "${RUN_AS_USER}" test -w "${UPLOAD_DIR}"; then
    fail_and_rollback "Upload directory ${UPLOAD_DIR} is not writable by ${RUN_AS_USER}."
  fi
fi

for req in "${REPO_DIR}/docs/assessment-rubric.json" "${REPO_DIR}/platform-v2/gate-quiz-bank.js" "${REPO_DIR}/platform-v2/qualification-data.js"; do
  if [[ ! -f "${req}" ]]; then
    fail_and_rollback "Required repository asset missing: ${req}"
  fi
done

echo "==> [2/8] Recording rollback state & capturing original socrates baseline..."
mkdir -p "${APP_DIR}/releases" "${WEB_BASE}/releases"

if [[ -L "${WEB_BASE}/current" ]]; then
  PREV_WEB_TARGET=$(readlink -f "${WEB_BASE}/current" || true)
fi

if [[ -L "${APP_DIR}/current" ]]; then
  PREV_BACKEND_TARGET=$(readlink -f "${APP_DIR}/current" || true)
elif [[ -d "${APP_DIR}/backend" && -f "${APP_DIR}/backend/main.py" ]]; then
  # Smoothly snapshot legacy non-symlink layout into a release dir so rollback always has a valid target
  LEGACY_REL="${APP_DIR}/releases/legacy-${STAMP}"
  mkdir -p "${LEGACY_REL}/backend" "${LEGACY_REL}/docs" "${LEGACY_REL}/platform-v2"
  rsync -a --exclude '.venv' --exclude 'data' --exclude '__pycache__' "${APP_DIR}/backend/" "${LEGACY_REL}/backend/"
  [[ -f "${APP_DIR}/docs/assessment-rubric.json" ]] && cp "${APP_DIR}/docs/assessment-rubric.json" "${LEGACY_REL}/docs/"
  [[ -f "${APP_DIR}/platform-v2/gate-quiz-bank.js" ]] && cp "${APP_DIR}/platform-v2/gate-quiz-bank.js" "${LEGACY_REL}/platform-v2/"
  [[ -f "${APP_DIR}/platform-v2/qualification-data.js" ]] && cp "${APP_DIR}/platform-v2/qualification-data.js" "${LEGACY_REL}/platform-v2/"
  chown_app_dir "${LEGACY_REL}"
  PREV_BACKEND_TARGET="${LEGACY_REL}"
fi

if [[ -f "${NGINX_SNIPPET}" ]]; then
  NGINX_SNIPPET_EXISTED=1
  cp "${NGINX_SNIPPET}" "${NGINX_SNIPPET_BACKUP}"
fi
if [[ -f "${SYSTEMD_UNIT_PATH}" ]]; then
  SYSTEMD_UNIT_EXISTED=1
  cp "${SYSTEMD_UNIT_PATH}" "${SYSTEMD_UNIT_BACKUP}"
fi
cp -p "${ENV_FILE}" "${ENV_FILE_BACKUP}"
migrate_upload_limit_env

if systemctl is-enabled --quiet daoan-api.service 2>/dev/null; then
  OLD_API_WAS_ENABLED=1
fi
if systemctl is-active --quiet daoan-api.service 2>/dev/null; then
  OLD_API_WAS_ACTIVE=1
fi
if systemctl is-enabled --quiet daoan-ai.service 2>/dev/null; then
  OLD_AI_WAS_ENABLED=1
fi
if systemctl is-active --quiet daoan-ai.service 2>/dev/null; then
  OLD_AI_WAS_ACTIVE=1
fi

IFS='|' read -r PRE_ROOT_CODE PRE_ROOT_HDR_SIG PRE_ROOT_BODY_SIG PRE_ROOT_LOC <<< "$(url_status_and_sig "${NGINX_HOST_URL}/")"
IFS='|' read -r _PRE_ROOT_CODE2 _PRE_ROOT_HDR_SIG2 _PRE_ROOT_BODY_SIG2 _PRE_ROOT_LOC2 <<< "$(url_status_and_sig "${NGINX_HOST_URL}/")"
if [[ "${PRE_ROOT_BODY_SIG}" == "${_PRE_ROOT_BODY_SIG2}" ]]; then
  PRE_ROOT_BODY_STATIC=1
else
  PRE_ROOT_BODY_STATIC=0
fi
IFS='|' read -r PRE_API_CODE PRE_API_HDR_SIG PRE_API_BODY_SIG PRE_API_LOC <<< "$(url_status_and_sig "${NGINX_HOST_URL}/api/")"
IFS='|' read -r _PRE_API_CODE2 _PRE_API_HDR_SIG2 _PRE_API_BODY_SIG2 _PRE_API_LOC2 <<< "$(url_status_and_sig "${NGINX_HOST_URL}/api/")"
if [[ "${PRE_API_BODY_SIG}" == "${_PRE_API_BODY_SIG2}" ]]; then
  PRE_API_BODY_STATIC=1
else
  PRE_API_BODY_STATIC=0
fi
echo "    Baseline socrates: '/' HTTP=${PRE_ROOT_CODE} loc='${PRE_ROOT_LOC}' (body=${PRE_ROOT_BODY_SIG:0:12}, static=${PRE_ROOT_BODY_STATIC}), '/api/' HTTP=${PRE_API_CODE} loc='${PRE_API_LOC}' (body=${PRE_API_BODY_SIG:0:12}, static=${PRE_API_BODY_STATIC})"

echo "==> [3/8] Staging new FastAPI backend into ${BACKEND_RELEASE_DIR} (live untouched)..."
mkdir -p "${BACKEND_RELEASE_DIR}/backend" \
  "${BACKEND_RELEASE_DIR}/docs" \
  "${BACKEND_RELEASE_DIR}/platform-v2/ch1-guanlan" \
  "${BACKEND_RELEASE_DIR}/platform-v2/ch5-jianwang"
rsync -a --delete --exclude '.venv' --exclude 'data' --exclude '__pycache__' "${REPO_DIR}/backend/" "${BACKEND_RELEASE_DIR}/backend/"
cp "${REPO_DIR}/docs/assessment-rubric.json" "${BACKEND_RELEASE_DIR}/docs/assessment-rubric.json"
cp "${REPO_DIR}/platform-v2/gate-quiz-bank.js" "${BACKEND_RELEASE_DIR}/platform-v2/gate-quiz-bank.js"
cp "${REPO_DIR}/platform-v2/qualification-data.js" "${BACKEND_RELEASE_DIR}/platform-v2/qualification-data.js"
cp "${REPO_DIR}/platform-v2/ch1-country-archives-data.js" "${BACKEND_RELEASE_DIR}/platform-v2/ch1-country-archives-data.js"
cp "${REPO_DIR}/platform-v2/ch1-guanlan/real-archives.js" "${BACKEND_RELEASE_DIR}/platform-v2/ch1-guanlan/real-archives.js"
cp "${REPO_DIR}/platform-v2/ch5-jianwang/real-data.js" "${BACKEND_RELEASE_DIR}/platform-v2/ch5-jianwang/real-data.js"
cp "${REPO_DIR}/platform-v2/ch6-shenhuan-data.js" "${BACKEND_RELEASE_DIR}/platform-v2/ch6-shenhuan-data.js"

if [[ ! -x "${APP_DIR}/.venv/bin/python" ]]; then
  python3 -m venv "${APP_DIR}/.venv"
fi
if [[ "${DAOAN_DEPLOY_SKIP_PIP:-0}" != "1" ]]; then
  "${APP_DIR}/.venv/bin/pip" install --upgrade pip -q
  "${APP_DIR}/.venv/bin/pip" install -q -r "${BACKEND_RELEASE_DIR}/backend/requirements.txt"
fi
chown_app_dir "${BACKEND_RELEASE_DIR}"

echo "==> [4/8] Running single-process idempotent DB schema migration from ${BACKEND_RELEASE_DIR}..."
(
  cd "${BACKEND_RELEASE_DIR}"
  run_as_app_user "${APP_DIR}/.venv/bin/python" -m backend.database --migrate
  run_as_app_user "${APP_DIR}/.venv/bin/python" -m backend.seed --migrate-only
)

echo "==> [5/8] Staging static frontend release to ${FRONTEND_RELEASE_DIR} (not switched yet)..."
mkdir -p "${FRONTEND_RELEASE_DIR}/platform-v2" "${FRONTEND_RELEASE_DIR}/docs/requirements" "${FRONTEND_RELEASE_DIR}/wukong-ui-refs"
rsync -a --exclude '.DS_Store' "${REPO_DIR}/platform-v2/" "${FRONTEND_RELEASE_DIR}/platform-v2/"
cp "${REPO_DIR}/docs/requirements/assessment-rubric-v3.docx" "${FRONTEND_RELEASE_DIR}/docs/requirements/" 2>/dev/null || true
if [[ -d "${REPO_DIR}/wukong-ui-refs" ]]; then
  rsync -a --exclude '.DS_Store' "${REPO_DIR}/wukong-ui-refs/" "${FRONTEND_RELEASE_DIR}/wukong-ui-refs/"
fi
cat > "${FRONTEND_RELEASE_DIR}/index.html" <<'EOF'
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta http-equiv="refresh" content="0; url=platform-v2/index.html" />
<title>道安天命人 · 正在前往导航页</title>
<script>window.location.replace('platform-v2/index.html' + window.location.search + window.location.hash);</script>
</head>
<body><p>正在前往 <a href="platform-v2/index.html">道安天命人导航索引</a>……</p></body>
</html>
EOF
chmod -R a+rX "${FRONTEND_RELEASE_DIR}"

echo "==> [6/8] Starting candidate backend on isolated 127.0.0.1:${CANDIDATE_PORT} BEFORE traffic cutover..."
(
  cd "${BACKEND_RELEASE_DIR}"
  SERVE_STATIC=false SKIP_STARTUP_MIGRATIONS=true run_as_app_user \
    "${APP_DIR}/.venv/bin/uvicorn" backend.main:app \
    --host 127.0.0.1 --port "${CANDIDATE_PORT}" --workers 1 \
    >"${CANDIDATE_LOG}" 2>&1
) &
CANDIDATE_PID=$!

CANDIDATE_OK=0
for i in $(seq 1 "${HEALTH_RETRIES}"); do
  if ! kill -0 "${CANDIDATE_PID}" 2>/dev/null; then
    echo "    Candidate process exited early. Log tail:" >&2
    tail -n 20 "${CANDIDATE_LOG}" >&2 || true
    fail_and_rollback "Candidate backend exited prematurely on 127.0.0.1:${CANDIDATE_PORT}"
  fi
  C_H1=$(curl -fsS "http://127.0.0.1:${CANDIDATE_PORT}/api/health" 2>/dev/null || true)
  C_H2=$(curl -fsS "http://127.0.0.1:${CANDIDATE_PORT}/daoan/api/health" 2>/dev/null || true)
  if candidate_health_json_ok "${C_H1}" && candidate_health_json_ok "${C_H2}"; then
    CANDIDATE_OK=1
    echo "    Candidate backend health verified on attempt ${i}: ${C_H2}"
    break
  fi
  sleep "${HEALTH_SLEEP}"
done

if [[ "${CANDIDATE_OK}" -ne 1 ]]; then
  tail -n 20 "${CANDIDATE_LOG}" >&2 || true
  fail_and_rollback "Candidate backend failed /api/health or /daoan/api/health on 127.0.0.1:${CANDIDATE_PORT}"
fi

stop_candidate
rm -f "${CANDIDATE_LOG}"

echo "==> [7/8] Atomically switching backend & frontend symlinks, restarting daoan-api.service, reloading Nginx..."
if [[ "${OLD_AI_WAS_ACTIVE}" -eq 1 || "${OLD_AI_WAS_ENABLED}" -eq 1 ]]; then
  OLD_AI_STOPPED=1
  if [[ "${OLD_AI_WAS_ACTIVE}" -eq 1 ]]; then
    systemctl stop daoan-ai.service
  fi
  if [[ "${OLD_AI_WAS_ENABLED}" -eq 1 ]]; then
    systemctl disable daoan-ai.service || true
  fi
  echo "    Disabled legacy daoan-ai.service (was_active=${OLD_AI_WAS_ACTIVE}, was_enabled=${OLD_AI_WAS_ENABLED})."
fi

atomic_symlink_swap "${BACKEND_RELEASE_DIR}" "${APP_DIR}/current"
BACKEND_SWITCHED=1

cp "${REPO_DIR}/deploy/aliyun/daoan-api.service" "${SYSTEMD_UNIT_PATH}"
systemctl daemon-reload
systemctl enable daoan-api.service
systemctl restart daoan-api.service

PROD_HEALTH_OK=0
for i in $(seq 1 "${HEALTH_RETRIES}"); do
  HEALTH_JSON=$(curl -fsS "http://127.0.0.1:${PROD_PORT}/daoan/api/health" 2>/dev/null || true)
  if candidate_health_json_ok "${HEALTH_JSON}"; then
    PROD_HEALTH_OK=1
    echo "    Live daoan-api.service verified on attempt ${i}: ${HEALTH_JSON}"
    break
  fi
  sleep "${HEALTH_SLEEP}"
done
if [[ "${PROD_HEALTH_OK}" -ne 1 ]]; then
  fail_and_rollback "Live daoan-api.service failed health probe on 127.0.0.1:${PROD_PORT}"
fi

atomic_symlink_swap "${FRONTEND_RELEASE_DIR}" "${WEB_BASE}/current"
FRONTEND_SWITCHED=1

mkdir -p "$(dirname "${NGINX_SNIPPET}")"
cp "${REPO_DIR}/deploy/aliyun/nginx-subpath.conf" "${NGINX_SNIPPET}"
NGINX_MODIFIED=1
nginx -t || fail_and_rollback "nginx -t failed after updating ${NGINX_SNIPPET}"
systemctl reload nginx || fail_and_rollback "systemctl reload nginx failed"
# Give Nginx master/workers a moment to finish graceful reload before probing
sleep "${HEALTH_SLEEP}"

echo "==> [8/8] Post-cutover verification (Daoan subpath + original socrates parity)..."
DAOAN_PAGE_CODE=$(curl -s -o /dev/null -w '%{http_code}' "${NGINX_HOST_URL}/daoan/" 2>/dev/null || echo "000")
if [[ "${DAOAN_PAGE_CODE}" != "200" && "${DAOAN_PAGE_CODE}" != "301" && "${DAOAN_PAGE_CODE}" != "302" ]]; then
  fail_and_rollback "/daoan/ returned unexpected HTTP ${DAOAN_PAGE_CODE}"
fi

EXT_HEALTH=""
EXT_HEALTH_OK=0
for i in $(seq 1 "${HEALTH_RETRIES}"); do
  EXT_HEALTH=$(curl -fsS "${NGINX_HOST_URL}/daoan/api/health" 2>/dev/null || true)
  if candidate_health_json_ok "${EXT_HEALTH}"; then
    EXT_HEALTH_OK=1
    break
  fi
  sleep "${HEALTH_SLEEP}"
done
if [[ "${EXT_HEALTH_OK}" -ne 1 ]]; then
  fail_and_rollback "External ${NGINX_HOST_URL}/daoan/api/health failed deep check: ${EXT_HEALTH}"
fi
echo "    /daoan/ (HTTP ${DAOAN_PAGE_CODE}) & /daoan/api/health verified."

DOT_CODE=$(curl -s -o /dev/null -w '%{http_code}' "${NGINX_HOST_URL}/daoan/.env" 2>/dev/null || echo "000")
if [[ "${DOT_CODE}" != "403" && "${DOT_CODE}" != "404" ]]; then
  fail_and_rollback "Dotfile protection check failed: /daoan/.env returned HTTP ${DOT_CODE}"
fi
echo "    /daoan/.env dotfile block verified (HTTP ${DOT_CODE})."

IFS='|' read -r POST_ROOT_CODE POST_ROOT_HDR_SIG POST_ROOT_BODY_SIG POST_ROOT_LOC <<< "$(url_status_and_sig "${NGINX_HOST_URL}/")"
IFS='|' read -r POST_API_CODE POST_API_HDR_SIG POST_API_BODY_SIG POST_API_LOC <<< "$(url_status_and_sig "${NGINX_HOST_URL}/api/")"

verify_socrates_endpoint "/" \
  "${PRE_ROOT_CODE}" "${PRE_ROOT_HDR_SIG}" "${PRE_ROOT_BODY_SIG}" "${PRE_ROOT_LOC}" "${PRE_ROOT_BODY_STATIC}" \
  "${POST_ROOT_CODE}" "${POST_ROOT_HDR_SIG}" "${POST_ROOT_BODY_SIG}" "${POST_ROOT_LOC}"
verify_socrates_endpoint "/api/" \
  "${PRE_API_CODE}" "${PRE_API_HDR_SIG}" "${PRE_API_BODY_SIG}" "${PRE_API_LOC}" "${PRE_API_BODY_STATIC}" \
  "${POST_API_CODE}" "${POST_API_HDR_SIG}" "${POST_API_BODY_SIG}" "${POST_API_LOC}"
echo "    Original socrates preserved: '/' -> HTTP ${POST_ROOT_CODE} loc='${POST_ROOT_LOC}' (fingerprint match), '/api/' -> HTTP ${POST_API_CODE} loc='${POST_API_LOC}' (fingerprint match)."

# Success: disable rollback trap & prune old releases (keep latest 5)
trap - ERR
rm -f "${NGINX_SNIPPET_BACKUP}" "${SYSTEMD_UNIT_BACKUP}" "${ENV_FILE_BACKUP}" "${CANDIDATE_LOG}"
for old_dir in $(ls -dt "${APP_DIR}"/releases/20* 2>/dev/null | tail -n +6); do
  rm -rf "${old_dir}"
done
for old_dir in $(ls -dt "${WEB_BASE}"/releases/20* 2>/dev/null | tail -n +6); do
  rm -rf "${old_dir}"
done

echo "[OK] Daoan Phase-1 fullstack deployed successfully (release=${STAMP})."
echo "     If this is a fresh production database with no staff accounts yet, run once:"
echo "     cd ${APP_DIR}/current && sudo -u ${RUN_AS_USER} -E ${APP_DIR}/.venv/bin/python -m backend.seed --bootstrap-admin --account T202601 --name 课程管理员"
