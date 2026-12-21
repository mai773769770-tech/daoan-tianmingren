#!/usr/bin/env bash
# Safe, atomic deployment script for Daoan Tianmingren Phase-1 Fullstack on Aliyun Ubuntu 24.04:
#   Pre-flight checks -> Stage & migrate backend -> Verify new backend health ->
#   Atomically switch frontend & Nginx -> Verify Daoan + original socrates -> Auto-rollback on failure!
# Preserves existing / and /api/ (socrates site) completely untouched!
# Usage: sudo bash deploy/aliyun/deploy-fullstack.sh [REPO_DIR]
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "[ERROR] Please run as root (sudo bash deploy/aliyun/deploy-fullstack.sh)." >&2
  exit 1
fi

REPO_DIR="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
APP_DIR="/opt/daoan-api"
WEB_BASE="/var/www/daoan-demo"
UPLOAD_DIR="/var/data/daoan-uploads"
STAMP=$(date -u +"%Y%m%d-%H%M%S")
RELEASE_DIR="${WEB_BASE}/releases/${STAMP}"
BACKEND_BACKUP_DIR="${APP_DIR}/.rollback-${STAMP}"
NGINX_SNIPPET="/etc/nginx/snippets/daoan-demo.conf"
NGINX_SNIPPET_BACKUP="/tmp/daoan-demo-${STAMP}.conf.bak"
NGINX_SITE="/etc/nginx/sites-available/socrates"
PREV_WEB_TARGET=""
BACKEND_MODIFIED=0
FRONTEND_SWITCHED=0
NGINX_MODIFIED=0

rollback_release() {
  local exit_code=$?
  trap - ERR
  echo "[ROLLBACK] Deployment failed (exit=${exit_code}); restoring previous state..." >&2
  if [[ "${FRONTEND_SWITCHED}" -eq 1 && -n "${PREV_WEB_TARGET}" && -d "${PREV_WEB_TARGET}" ]]; then
    ln -sfn "${PREV_WEB_TARGET}" "${WEB_BASE}/current-rollback"
    mv -Tf "${WEB_BASE}/current-rollback" "${WEB_BASE}/current" || true
    echo "[ROLLBACK] Restored ${WEB_BASE}/current -> ${PREV_WEB_TARGET}" >&2
  fi
  if [[ "${NGINX_MODIFIED}" -eq 1 && -f "${NGINX_SNIPPET_BACKUP}" ]]; then
    cp "${NGINX_SNIPPET_BACKUP}" "${NGINX_SNIPPET}" || true
    nginx -t && systemctl reload nginx || true
    echo "[ROLLBACK] Restored ${NGINX_SNIPPET} and reloaded Nginx" >&2
  fi
  if [[ "${BACKEND_MODIFIED}" -eq 1 && -d "${BACKEND_BACKUP_DIR}/backend" ]]; then
    rsync -a --delete "${BACKEND_BACKUP_DIR}/backend/" "${APP_DIR}/backend/" || true
    [[ -f "${BACKEND_BACKUP_DIR}/docs/assessment-rubric.json" ]] && cp "${BACKEND_BACKUP_DIR}/docs/assessment-rubric.json" "${APP_DIR}/docs/assessment-rubric.json" || true
    [[ -f "${BACKEND_BACKUP_DIR}/platform-v2/gate-quiz-bank.js" ]] && cp "${BACKEND_BACKUP_DIR}/platform-v2/gate-quiz-bank.js" "${APP_DIR}/platform-v2/gate-quiz-bank.js" || true
    [[ -f "${BACKEND_BACKUP_DIR}/platform-v2/qualification-data.js" ]] && cp "${BACKEND_BACKUP_DIR}/platform-v2/qualification-data.js" "${APP_DIR}/platform-v2/qualification-data.js" || true
    chown -R daoan-api:daoan-api "${APP_DIR}" || true
    systemctl restart daoan-api.service || true
    echo "[ROLLBACK] Restored previous backend and restarted daoan-api.service" >&2
  fi
  exit "${exit_code}"
}

echo "==> [1/7] Running pre-flight checks..."
for cmd in rsync python3 nginx curl systemctl su; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "[ERROR] Required command '${cmd}' not found. Run setup-pg-and-swap.sh first." >&2
    exit 1
  fi
done

if [[ ! -f /etc/daoan-api.env ]]; then
  echo "[ERROR] /etc/daoan-api.env not found. Run deploy/aliyun/setup-pg-and-swap.sh first." >&2
  exit 1
fi

set -a
source /etc/daoan-api.env
[[ -f /etc/daoan-ai.env ]] && source /etc/daoan-ai.env
set +a

if [[ "${APP_ENV:-production}" == "production" ]]; then
  if [[ -z "${APP_JWT_SECRET:-}" || -z "${AI_SETTINGS_ENCRYPTION_KEY:-}" ]]; then
    echo "[ERROR] APP_JWT_SECRET and AI_SETTINGS_ENCRYPTION_KEY must both be set in /etc/daoan-api.env." >&2
    exit 1
  fi
fi

if [[ ! -f "${NGINX_SITE}" ]]; then
  echo "[ERROR] Expected Nginx site file ${NGINX_SITE} not found." >&2
  exit 1
fi
if ! grep -q 'include /etc/nginx/snippets/daoan-demo.conf;' "${NGINX_SITE}"; then
  echo "[ERROR] ${NGINX_SITE} does not include /etc/nginx/snippets/daoan-demo.conf. Add the include safely before deploying." >&2
  exit 1
fi

if ! su - postgres -c "pg_isready -q"; then
  echo "[ERROR] PostgreSQL is not ready." >&2
  exit 1
fi

if ! sudo -u daoan-api test -w "${UPLOAD_DIR}"; then
  echo "[ERROR] Upload directory ${UPLOAD_DIR} is not writable by daoan-api." >&2
  exit 1
fi

for req in "${REPO_DIR}/docs/assessment-rubric.json" "${REPO_DIR}/platform-v2/gate-quiz-bank.js" "${REPO_DIR}/platform-v2/qualification-data.js"; do
  if [[ ! -f "${req}" ]]; then
    echo "[ERROR] Required repository asset missing: ${req}" >&2
    exit 1
  fi
done

# Record rollback state before modifying anything
if [[ -L "${WEB_BASE}/current" ]]; then
  PREV_WEB_TARGET=$(readlink -f "${WEB_BASE}/current" || true)
fi
if [[ -f "${NGINX_SNIPPET}" ]]; then
  cp "${NGINX_SNIPPET}" "${NGINX_SNIPPET_BACKUP}"
fi

trap rollback_release ERR

echo "==> [2/7] Backing up previous backend & syncing new FastAPI backend to ${APP_DIR}..."
mkdir -p "${APP_DIR}/backend" "${APP_DIR}/docs" "${APP_DIR}/platform-v2"
if [[ -d "${APP_DIR}/backend" && -f "${APP_DIR}/backend/main.py" ]]; then
  mkdir -p "${BACKEND_BACKUP_DIR}/backend" "${BACKEND_BACKUP_DIR}/docs" "${BACKEND_BACKUP_DIR}/platform-v2"
  rsync -a --exclude '.venv' --exclude 'data' --exclude '__pycache__' "${APP_DIR}/backend/" "${BACKEND_BACKUP_DIR}/backend/"
  [[ -f "${APP_DIR}/docs/assessment-rubric.json" ]] && cp "${APP_DIR}/docs/assessment-rubric.json" "${BACKEND_BACKUP_DIR}/docs/"
  [[ -f "${APP_DIR}/platform-v2/gate-quiz-bank.js" ]] && cp "${APP_DIR}/platform-v2/gate-quiz-bank.js" "${BACKEND_BACKUP_DIR}/platform-v2/"
  [[ -f "${APP_DIR}/platform-v2/qualification-data.js" ]] && cp "${APP_DIR}/platform-v2/qualification-data.js" "${BACKEND_BACKUP_DIR}/platform-v2/"
fi

BACKEND_MODIFIED=1
rsync -a --delete --exclude '.venv' --exclude 'data' --exclude '__pycache__' "${REPO_DIR}/backend/" "${APP_DIR}/backend/"
cp "${REPO_DIR}/docs/assessment-rubric.json" "${APP_DIR}/docs/assessment-rubric.json"
cp "${REPO_DIR}/platform-v2/gate-quiz-bank.js" "${APP_DIR}/platform-v2/gate-quiz-bank.js"
cp "${REPO_DIR}/platform-v2/qualification-data.js" "${APP_DIR}/platform-v2/qualification-data.js"

if [[ ! -x "${APP_DIR}/.venv/bin/python" ]]; then
  python3 -m venv "${APP_DIR}/.venv"
fi
"${APP_DIR}/.venv/bin/pip" install --upgrade pip -q
"${APP_DIR}/.venv/bin/pip" install -q -r "${APP_DIR}/backend/requirements.txt"
chown -R daoan-api:daoan-api "${APP_DIR}"

echo "==> [3/7] Running idempotent DB schema migration from ${APP_DIR}..."
(
  cd "${APP_DIR}"
  sudo -u daoan-api -E "${APP_DIR}/.venv/bin/python" -m backend.seed --migrate-only
)

echo "==> [4/7] Staging static frontend release to ${RELEASE_DIR} (not switched yet)..."
mkdir -p "${RELEASE_DIR}/platform-v2" "${RELEASE_DIR}/docs/requirements" "${RELEASE_DIR}/wukong-ui-refs"
rsync -a --exclude '.DS_Store' "${REPO_DIR}/platform-v2/" "${RELEASE_DIR}/platform-v2/"
cp "${REPO_DIR}/docs/requirements/assessment-rubric-v3.docx" "${RELEASE_DIR}/docs/requirements/" 2>/dev/null || true
rsync -a --exclude '.DS_Store' "${REPO_DIR}/wukong-ui-refs/" "${RELEASE_DIR}/wukong-ui-refs/"
cat > "${RELEASE_DIR}/index.html" <<'EOF'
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
chmod -R a+rX "${RELEASE_DIR}"

echo "==> [5/7] Starting daoan-api.service and verifying deep backend health BEFORE traffic switch..."
if systemctl is-active --quiet daoan-ai.service 2>/dev/null; then
  systemctl stop daoan-ai.service
  systemctl disable daoan-ai.service || true
  echo "    Disabled legacy daoan-ai.service."
fi

cp "${REPO_DIR}/deploy/aliyun/daoan-api.service" /etc/systemd/system/daoan-api.service
systemctl daemon-reload
systemctl enable daoan-api.service
systemctl restart daoan-api.service

BACKEND_HEALTH_OK=0
for i in $(seq 1 15); do
  HEALTH_JSON=$(curl -fsS http://127.0.0.1:8898/daoan/api/health 2>/dev/null || true)
  if echo "${HEALTH_JSON}" | grep -q '"ok":true' && echo "${HEALTH_JSON}" | grep -q '"db":"ok"' && echo "${HEALTH_JSON}" | grep -q '"storage":"ok"'; then
    BACKEND_HEALTH_OK=1
    echo "    Backend health verified on attempt ${i}: ${HEALTH_JSON}"
    break
  fi
  sleep 1
done
if [[ "${BACKEND_HEALTH_OK}" -ne 1 ]]; then
  echo "[ERROR] New daoan-api backend failed health check on 127.0.0.1:8898!" >&2
  exit 1
fi

echo "==> [6/7] Atomically switching frontend release & reloading Nginx..."
ln -sfn "${RELEASE_DIR}" "${WEB_BASE}/current-next"
mv -Tf "${WEB_BASE}/current-next" "${WEB_BASE}/current"
FRONTEND_SWITCHED=1

mkdir -p /etc/nginx/snippets
cp "${REPO_DIR}/deploy/aliyun/nginx-subpath.conf" "${NGINX_SNIPPET}"
NGINX_MODIFIED=1
nginx -t
systemctl reload nginx

echo "==> [7/7] Post-deploy verification (Daoan subpath + original socrates health)..."
EXT_HEALTH=$(curl -fsS http://127.0.0.1/daoan/api/health)
echo "    /daoan/api/health -> ${EXT_HEALTH}"

# Verify dotfile blocking works through Nginx
DOT_CODE=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/daoan/.env || echo "000")
if [[ "${DOT_CODE}" != "403" && "${DOT_CODE}" != "404" ]]; then
  echo "[ERROR] Dotfile protection check failed: /daoan/.env returned HTTP ${DOT_CODE}" >&2
  exit 1
fi
echo "    /daoan/.env dotfile block verified (HTTP ${DOT_CODE})."

# Verify existing socrates root site & /api/ were NOT broken
ROOT_CODE=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/ || echo "000")
ROOT_API_CODE=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/api/ || echo "000")
if [[ "${ROOT_CODE}" -ge 500 || "${ROOT_CODE}" == "000" ]]; then
  echo "[ERROR] Original socrates '/' returned HTTP ${ROOT_CODE}!" >&2
  exit 1
fi
if [[ "${ROOT_API_CODE}" -ge 500 || "${ROOT_API_CODE}" == "000" ]]; then
  echo "[ERROR] Original socrates '/api/' returned HTTP ${ROOT_API_CODE}!" >&2
  exit 1
fi
echo "    Original socrates preserved: '/' -> HTTP ${ROOT_CODE}, '/api/' -> HTTP ${ROOT_API_CODE}."

# Success: disable rollback trap & prune old rollback directories (keep latest 3)
trap - ERR
rm -f "${NGINX_SNIPPET_BACKUP}"
ls -dt "${APP_DIR}"/.rollback-* 2>/dev/null | tail -n +4 | xargs -r rm -rf

echo "[OK] Daoan Phase-1 fullstack deployed successfully (release=${STAMP})."
echo "     If this is a fresh production database with no staff accounts yet, run once:"
echo "     cd ${APP_DIR} && sudo -u daoan-api -E ${APP_DIR}/.venv/bin/python -m backend.seed --bootstrap-admin --account T202601 --name 课程管理员"
