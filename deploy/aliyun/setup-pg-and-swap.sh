#!/usr/bin/env bash
# Idempotent setup for Chengdu 2c2g Ubuntu 24.04 ECS:
# 1) Verifies & ensures >= 2G active Swap (no swallowed swapon errors)
# 2) Always installs Python 3 venv/pip & core runtime tools, then reuses or installs PostgreSQL
# 3) Creates isolated 'daoan' DB role + database (never touches other DBs or existing PG config)
# 4) Creates daoan-api user, /var/data/daoan-uploads/, /etc/daoan-api.env (with distinct strong JWT & AI keys, APP_ENV=production)
# 5) Installs atomic daily 03:30 backup cron for BOTH PostgreSQL dump AND /var/data/daoan-uploads/ (umask 077, 14-day retention)
set -euo pipefail

harden_daoan_env_file() {
  local env_file="$1"
  local tmp_env
  tmp_env=$(mktemp "${env_file}.tmp.XXXXXX")
  # Remove ALL existing APP_ENV assignments (including duplicates, whitespace-prefixed, or exported lines)
  grep -vE '^[[:space:]]*(export[[:space:]]+)?APP_ENV=' "${env_file}" > "${tmp_env}" || true
  printf 'APP_ENV=production\n' >> "${tmp_env}"
  mv "${tmp_env}" "${env_file}"

  local app_env_count effective_app_env
  app_env_count=$(grep -cE '^[[:space:]]*(export[[:space:]]+)?APP_ENV=' "${env_file}" || echo 0)
  effective_app_env=$(bash -c 'unset APP_ENV; set -a; source "$1"; printf "%s" "${APP_ENV:-}"' _ "${env_file}")
  if [[ "${app_env_count}" -ne 1 || "${effective_app_env}" != "production" ]]; then
    echo "[ERROR] Failed to enforce unique APP_ENV=production in ${env_file} (count=${app_env_count}, effective=${effective_app_env})." >&2
    return 1
  fi
}

if [[ "${DAOAN_SETUP_LIB_ONLY:-0}" == "1" ]]; then
  return 0 2>/dev/null || exit 0
fi

if [[ "${EUID}" -ne 0 ]]; then
  echo "[ERROR] Please run as root (sudo bash setup-pg-and-swap.sh)." >&2
  exit 1
fi

echo "==> [1/5] Checking active swap (target >= 2G)..."
SWAP_MB=$(free -m | awk '/^Swap:/ {print $2}')
if [[ "${SWAP_MB:-0}" -lt 1800 ]]; then
  TARGET_SWAP="/swapfile"
  if [[ -f /swapfile ]] && swapon --show=NAME --noheadings | grep -qx '/swapfile'; then
    TARGET_SWAP="/swapfile-daoan"
  fi
  if [[ ! -f "${TARGET_SWAP}" ]]; then
    echo "    Allocating 2G swap file at ${TARGET_SWAP}..."
    fallocate -l 2G "${TARGET_SWAP}" || dd if=/dev/zero of="${TARGET_SWAP}" bs=1M count=2048 status=progress
    chmod 600 "${TARGET_SWAP}"
    mkswap "${TARGET_SWAP}"
  else
    chmod 600 "${TARGET_SWAP}"
    mkswap "${TARGET_SWAP}" >/dev/null 2>&1 || true
  fi
  if ! swapon --show=NAME --noheadings | grep -qx "${TARGET_SWAP}"; then
    swapon "${TARGET_SWAP}"
  fi
  if ! grep -q "^${TARGET_SWAP} " /etc/fstab; then
    echo "${TARGET_SWAP} none swap sw 0 0" >> /etc/fstab
  fi
  sysctl -w vm.swappiness=20 >/dev/null
  echo 'vm.swappiness=20' > /etc/sysctl.d/99-daoan-swap.conf
  NEW_SWAP_MB=$(free -m | awk '/^Swap:/ {print $2}')
  if [[ "${NEW_SWAP_MB:-0}" -lt 1800 ]]; then
    echo "[ERROR] Active swap is still ${NEW_SWAP_MB:-0} MB (< 1800 MB) after swapon ${TARGET_SWAP}." >&2
    exit 1
  fi
  echo "    Verified active swap: ${NEW_SWAP_MB} MB."
else
  echo "    Existing active swap (${SWAP_MB} MB) verified; keeping as-is."
fi

echo "==> [2/5] Installing Python/runtime dependencies & checking PostgreSQL..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
# Always install Python venv/pip and archive/networking tools regardless of whether PG already exists
apt-get install -y python3-venv python3-pip openssl rsync curl tar gzip

PG_WAS_INSTALLED=0
if command -v psql >/dev/null 2>&1 && systemctl list-unit-files | grep -q '^postgresql'; then
  PG_WAS_INSTALLED=1
  echo "    Existing PostgreSQL installation detected; reusing without altering existing PG tuning or other databases."
else
  echo "    Installing PostgreSQL..."
  apt-get install -y postgresql postgresql-client
fi

systemctl enable postgresql
systemctl start postgresql

if ! su - postgres -c "pg_isready -q"; then
  echo "[ERROR] PostgreSQL is not accepting connections." >&2
  exit 1
fi

if [[ "${PG_WAS_INSTALLED}" -eq 0 ]]; then
  PG_CONF_DIR=$(find /etc/postgresql -maxdepth 2 -type d -name main | sort | tail -n 1)
  if [[ -n "${PG_CONF_DIR}" && -d "${PG_CONF_DIR}/conf.d" ]]; then
    cat > "${PG_CONF_DIR}/conf.d/99-daoan-2c2g.conf" <<'EOF'
# Low-memory PostgreSQL profile for 2-core 2GB ECS
shared_buffers = 128MB
max_connections = 40
work_mem = 4MB
effective_cache_size = 384MB
maintenance_work_mem = 32MB
wal_buffers = 4MB
checkpoint_completion_target = 0.9
EOF
    systemctl restart postgresql
    echo "    Applied 2c2g low-memory PostgreSQL tuning in ${PG_CONF_DIR}/conf.d/99-daoan-2c2g.conf."
  fi
else
  PG_VER=$(su - postgres -c "psql -tAc 'SHOW server_version;'")
  PG_MAX_CONN=$(su - postgres -c "psql -tAc 'SHOW max_connections;'")
  echo "    Reused PostgreSQL version=${PG_VER}, max_connections=${PG_MAX_CONN} (existing config preserved)."
fi

echo "==> [3/5] Creating system user, directories, and /etc/daoan-api.env..."
if ! id -u daoan-api >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin daoan-api
fi

mkdir -p /var/data/daoan-uploads /opt/daoan-api /var/backups/daoan
chown -R daoan-api:daoan-api /var/data/daoan-uploads
chmod 750 /var/data/daoan-uploads
chmod 700 /var/backups/daoan

if [[ ! -f /etc/daoan-api.env ]]; then
  PG_PASS=$(openssl rand -hex 20)
  JWT_SECRET=$(openssl rand -hex 32)
  AI_ENC_KEY=$(openssl rand -hex 32)
  umask 027
  cat > /etc/daoan-api.env <<EOF
APP_ENV=production
DEMO_MODE=false
AUTO_SEED=false
DATABASE_URL=postgresql+psycopg://daoan:${PG_PASS}@127.0.0.1:5432/daoan
APP_JWT_SECRET=${JWT_SECRET}
AI_SETTINGS_ENCRYPTION_KEY=${AI_ENC_KEY}
UPLOAD_DIR=/var/data/daoan-uploads
STORAGE_BACKEND=local
MAX_UPLOAD_MB=200
API_PREFIXES=/api,/daoan/api
COOKIE_PATH=/daoan
COOKIE_SECURE=auto
COOKIE_SAMESITE=lax
SERVE_STATIC=false
AI_ALLOWED_HOSTS=api.deepseek.com
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_ENV_BASE_URL=https://api.deepseek.com
DEEPSEEK_CHAT_MODEL=deepseek-flash
DEEPSEEK_EVAL_MODEL=deepseek-flash
LOGIN_RATE_LIMIT_MAX=20
LOGIN_RATE_LIMIT_WINDOW_SECONDS=300
EOF
  chown root:daoan-api /etc/daoan-api.env
  chmod 640 /etc/daoan-api.env
  echo "    Generated /etc/daoan-api.env (APP_ENV=production) with distinct random APP_JWT_SECRET & AI_SETTINGS_ENCRYPTION_KEY."
  echo "    [IMPORTANT] Back up /etc/daoan-api.env offline so AI_SETTINGS_ENCRYPTION_KEY is preserved for disaster recovery."
else
  echo "    Existing /etc/daoan-api.env detected; verifying production security settings..."
  # Remove any duplicate/legacy APP_ENV lines and enforce a single verified APP_ENV=production
  harden_daoan_env_file /etc/daoan-api.env
  echo "    Verified unique APP_ENV=production in /etc/daoan-api.env."
  if ! grep -q '^DEMO_MODE=' /etc/daoan-api.env; then
    echo "DEMO_MODE=false" >> /etc/daoan-api.env
  fi
  if ! grep -q '^AUTO_SEED=' /etc/daoan-api.env; then
    echo "AUTO_SEED=false" >> /etc/daoan-api.env
  fi
  if ! grep -q '^COOKIE_PATH=' /etc/daoan-api.env; then
    echo "COOKIE_PATH=/daoan" >> /etc/daoan-api.env
  fi
  CUR_JWT=$(grep '^APP_JWT_SECRET=' /etc/daoan-api.env | head -n1 | cut -d= -f2- || true)
  if [[ -z "${CUR_JWT}" || "${#CUR_JWT}" -lt 32 ]]; then
    sed -i '/^APP_JWT_SECRET=/d' /etc/daoan-api.env
    echo "APP_JWT_SECRET=$(openssl rand -hex 32)" >> /etc/daoan-api.env
    echo "    Generated strong APP_JWT_SECRET in /etc/daoan-api.env."
  fi
  CUR_AI_ENC=$(grep '^AI_SETTINGS_ENCRYPTION_KEY=' /etc/daoan-api.env | head -n1 | cut -d= -f2- || true)
  if [[ -z "${CUR_AI_ENC}" || "${#CUR_AI_ENC}" -lt 32 ]]; then
    sed -i '/^AI_SETTINGS_ENCRYPTION_KEY=/d' /etc/daoan-api.env
    echo "AI_SETTINGS_ENCRYPTION_KEY=$(openssl rand -hex 32)" >> /etc/daoan-api.env
    echo "    Generated strong AI_SETTINGS_ENCRYPTION_KEY in /etc/daoan-api.env."
  fi
  chown root:daoan-api /etc/daoan-api.env
  chmod 640 /etc/daoan-api.env
  PG_PASS=$(grep '^DATABASE_URL=' /etc/daoan-api.env | sed -E 's#.*://daoan:([^@]+)@.*#\1#')
fi

echo "==> [4/5] Ensuring PostgreSQL role 'daoan' and database 'daoan' exist..."
su - postgres -c "psql -v ON_ERROR_STOP=1" <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'daoan') THEN
    CREATE ROLE daoan LOGIN PASSWORD '${PG_PASS}';
  END IF;
END
\$\$;
SQL

if ! su - postgres -c "psql -tAc \"SELECT 1 FROM pg_database WHERE datname='daoan'\"" | grep -q 1; then
  su - postgres -c "createdb -O daoan daoan"
  echo "    Created database 'daoan'."
else
  echo "    Database 'daoan' already exists."
fi

echo "==> [5/5] Installing atomic batch-directory daily backup cron (PostgreSQL + uploads + manifest, umask 077, 14-day retention)..."
cat > /usr/local/bin/daoan-backup.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
umask 077

BACKUP_DIR="/var/backups/daoan"
UPLOAD_ROOT="/var/data"
UPLOAD_NAME="daoan-uploads"
mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

BASE_STAMP=$(date -u +"%Y%m%d-%H%M%S")
STAMP="${BASE_STAMP}-$$"
if [[ -e "${BACKUP_DIR}/${STAMP}" || -e "${BACKUP_DIR}/.tmp-${STAMP}" ]]; then
  STAMP="${BASE_STAMP}-$$-$(openssl rand -hex 3)"
fi
TMP_BATCH="${BACKUP_DIR}/.tmp-${STAMP}"
FINAL_BATCH="${BACKUP_DIR}/${STAMP}"

cleanup() {
  local rc=$?
  if [[ -d "${TMP_BATCH}" ]]; then
    rm -rf "${TMP_BATCH}"
  fi
  exit "${rc}"
}
trap cleanup EXIT

mkdir -p "${TMP_BATCH}"
chmod 700 "${TMP_BATCH}"

# 1. PostgreSQL custom-format dump inside temp batch dir
su - postgres -c "pg_dump -Fc daoan" > "${TMP_BATCH}/daoan.dump"
test -s "${TMP_BATCH}/daoan.dump"

# 2. Student uploads archive inside same temp batch dir
if [[ ! -d "${UPLOAD_ROOT}/${UPLOAD_NAME}" ]]; then
  echo "[backup-error] Upload directory ${UPLOAD_ROOT}/${UPLOAD_NAME} missing!" >&2
  exit 1
fi
tar -czf "${TMP_BATCH}/uploads.tar.gz" -C "${UPLOAD_ROOT}" "${UPLOAD_NAME}"
tar -tzf "${TMP_BATCH}/uploads.tar.gz" >/dev/null

# 3. Generate SHA256SUMS + manifest.json and verify integrity before atomic promote
DB_BYTES=$(stat -c '%s' "${TMP_BATCH}/daoan.dump")
UP_BYTES=$(stat -c '%s' "${TMP_BATCH}/uploads.tar.gz")
DB_SHA=$(sha256sum "${TMP_BATCH}/daoan.dump" | awk '{print $1}')
UP_SHA=$(sha256sum "${TMP_BATCH}/uploads.tar.gz" | awk '{print $1}')

cat > "${TMP_BATCH}/SHA256SUMS" <<SUMS
${DB_SHA}  daoan.dump
${UP_SHA}  uploads.tar.gz
SUMS

cat > "${TMP_BATCH}/manifest.json" <<JSON
{
  "timestamp_utc": "${STAMP}",
  "database": "daoan",
  "upload_source": "${UPLOAD_ROOT}/${UPLOAD_NAME}",
  "files": {
    "daoan.dump": {
      "bytes": ${DB_BYTES},
      "sha256": "${DB_SHA}"
    },
    "uploads.tar.gz": {
      "bytes": ${UP_BYTES},
      "sha256": "${UP_SHA}"
    }
  }
}
JSON

(cd "${TMP_BATCH}" && sha256sum -c SHA256SUMS >/dev/null)

# 4. Atomic promote batch directory (guard against any same-second target collision)
if [[ -e "${FINAL_BATCH}" ]]; then
  FINAL_BATCH="${BACKUP_DIR}/${STAMP}-$(openssl rand -hex 3)"
fi
mv "${TMP_BATCH}" "${FINAL_BATCH}"

# 5. 14-day retention by batch directory & stale temp cleanup
find "${BACKUP_DIR}" -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +14 -exec rm -rf {} +
find "${BACKUP_DIR}" -mindepth 1 -maxdepth 1 -type d -name '.tmp-*' -mmin +60 -exec rm -rf {} +

echo "[backup-ok] batch=${FINAL_BATCH} db_bytes=${DB_BYTES} uploads_bytes=${UP_BYTES} (Note: keep /etc/daoan-api.env offline separately)"
EOF
chmod 750 /usr/local/bin/daoan-backup.sh
ln -sfn /usr/local/bin/daoan-backup.sh /usr/local/bin/daoan-pg-backup.sh

cat > /etc/cron.d/daoan-pg-backup <<'EOF'
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin
30 3 * * * root /usr/local/bin/daoan-backup.sh >> /var/log/daoan-backup.log 2>&1
EOF
chmod 644 /etc/cron.d/daoan-pg-backup

echo "[OK] Swap, Python runtime, PostgreSQL, upload dir, production env, and unified daily backup cron are ready."
