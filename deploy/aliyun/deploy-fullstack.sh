#!/usr/bin/env bash
# Idempotent deployment script for Daoan Tianmingren Phase-1 Fullstack on Aliyun Ubuntu 24.04.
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
STAMP=$(date -u +"%Y%m%d-%H%M%S")
RELEASE_DIR="${WEB_BASE}/releases/${STAMP}"
NGINX_SNIPPET="/etc/nginx/snippets/daoan-demo.conf"
NGINX_SITE="/etc/nginx/sites-available/socrates"

echo "==> [1/6] Ensuring /etc/daoan-api.env and PostgreSQL prerequisites exist..."
if [[ ! -f /etc/daoan-api.env ]]; then
  echo "[ERROR] /etc/daoan-api.env not found. Run deploy/aliyun/setup-pg-and-swap.sh first." >&2
  exit 1
fi

echo "==> [2/6] Syncing FastAPI backend to ${APP_DIR}..."
mkdir -p "${APP_DIR}/backend" "${APP_DIR}/docs" "${APP_DIR}/platform-v2"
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

echo "==> [3/6] Running idempotent DB migration & seed..."
set -a
source /etc/daoan-api.env
[[ -f /etc/daoan-ai.env ]] && source /etc/daoan-ai.env
set +a
sudo -u daoan-api -E "${APP_DIR}/.venv/bin/python" -m backend.seed

echo "==> [4/6] Publishing static frontend release to ${RELEASE_DIR}..."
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

ln -sfn "${RELEASE_DIR}" "${WEB_BASE}/current-next"
mv -Tf "${WEB_BASE}/current-next" "${WEB_BASE}/current"

echo "==> [5/6] Switching port 8898 to daoan-api.service and updating Nginx subpath snippet..."
if systemctl is-active --quiet daoan-ai.service 2>/dev/null; then
  systemctl stop daoan-ai.service
  systemctl disable daoan-ai.service || true
  echo "    Disabled legacy daoan-ai.service (FastAPI now handles /daoan/api/ai/* + all Phase-1 APIs)."
fi

cp "${REPO_DIR}/deploy/aliyun/daoan-api.service" /etc/systemd/system/daoan-api.service
systemctl daemon-reload
systemctl enable daoan-api.service
systemctl restart daoan-api.service

mkdir -p /etc/nginx/snippets
cp "${REPO_DIR}/deploy/aliyun/nginx-subpath.conf" "${NGINX_SNIPPET}"
if [[ -f "${NGINX_SITE}" ]] && ! grep -q 'include /etc/nginx/snippets/daoan-demo.conf;' "${NGINX_SITE}"; then
  cp "${NGINX_SITE}" "/root/socrates-${STAMP}.conf.backup"
  echo "[WARN] Please verify ${NGINX_SITE} includes /etc/nginx/snippets/daoan-demo.conf."
fi
nginx -t
systemctl reload nginx

echo "==> [6/6] Running post-deploy health checks..."
sleep 2
curl -fsS http://127.0.0.1:8898/daoan/api/health
echo ""
curl -fsS http://127.0.0.1/daoan/api/health
echo ""
echo "[OK] Daoan Phase-1 fullstack deployed successfully (release=${STAMP})."
