#!/usr/bin/env bash
# Idempotent setup for Chengdu 2c2g Ubuntu 24.04 ECS:
# 1) Ensures >= 2G /swapfile
# 2) Reuses existing PostgreSQL if present, or installs PG with 2c2g low-memory tuning
# 3) Creates isolated 'daoan' DB role + database (never touches other DBs)
# 4) Creates daoan-api user, /var/data/daoan-uploads/, /etc/daoan-api.env (if missing)
# 5) Installs daily 03:30 pg_dump backup cron with 14-day retention
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "[ERROR] Please run as root (sudo bash setup-pg-and-swap.sh)." >&2
  exit 1
fi

echo "==> [1/5] Checking swap (target >= 2G)..."
SWAP_MB=$(free -m | awk '/^Swap:/ {print $2}')
if [[ "${SWAP_MB:-0}" -lt 1500 ]]; then
  if [[ ! -f /swapfile ]]; then
    fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
    chmod 600 /swapfile
    mkswap /swapfile
  fi
  swapon /swapfile || true
  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  sysctl -w vm.swappiness=20 >/dev/null
  echo 'vm.swappiness=20' > /etc/sysctl.d/99-daoan-swap.conf
  echo "    Configured 2G /swapfile."
else
  echo "    Existing swap (${SWAP_MB} MB) detected; keeping as-is."
fi

echo "==> [2/5] Checking PostgreSQL..."
PG_WAS_INSTALLED=0
if command -v psql >/dev/null 2>&1 && systemctl list-unit-files | grep -q '^postgresql'; then
  PG_WAS_INSTALLED=1
  echo "    Existing PostgreSQL installation detected; reusing without altering other databases."
else
  echo "    Installing PostgreSQL..."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y postgresql postgresql-client python3-venv python3-pip
fi

systemctl enable postgresql
systemctl start postgresql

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
fi

echo "==> [3/5] Creating system user, upload directory, and /etc/daoan-api.env..."
if ! id -u daoan-api >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin daoan-api
fi

mkdir -p /var/data/daoan-uploads /opt/daoan-api /var/backups/daoan-pg
chown -R daoan-api:daoan-api /var/data/daoan-uploads
chmod 750 /var/data/daoan-uploads

if [[ ! -f /etc/daoan-api.env ]]; then
  PG_PASS=$(openssl rand -hex 20)
  APP_SECRET=$(openssl rand -hex 32)
  cat > /etc/daoan-api.env <<EOF
DATABASE_URL=postgresql+psycopg://daoan:${PG_PASS}@127.0.0.1:5432/daoan
APP_SECRET_KEY=${APP_SECRET}
UPLOAD_DIR=/var/data/daoan-uploads
STORAGE_BACKEND=local
MAX_UPLOAD_MB=50
API_PREFIXES=/api,/daoan/api
COOKIE_SECURE=auto
COOKIE_SAMESITE=lax
SERVE_STATIC=false
AUTO_SEED=true
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_CHAT_MODEL=deepseek-chat
DEEPSEEK_EVAL_MODEL=deepseek-chat
EOF
  chown root:daoan-api /etc/daoan-api.env
  chmod 640 /etc/daoan-api.env
  echo "    Generated /etc/daoan-api.env with random credentials."
else
  echo "    Existing /etc/daoan-api.env preserved."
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

echo "==> [5/5] Installing daily PostgreSQL backup cron (03:30, 14-day retention)..."
cat > /usr/local/bin/daoan-pg-backup.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
BACKUP_DIR="/var/backups/daoan-pg"
mkdir -p "${BACKUP_DIR}"
STAMP=$(date -u +"%Y%m%d-%H%M%S")
OUT="${BACKUP_DIR}/daoan-${STAMP}.dump"
su - postgres -c "pg_dump -Fc daoan" > "${OUT}"
chmod 600 "${OUT}"
find "${BACKUP_DIR}" -type f -name 'daoan-*.dump' -mtime +14 -delete
EOF
chmod 750 /usr/local/bin/daoan-pg-backup.sh

cat > /etc/cron.d/daoan-pg-backup <<'EOF'
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin
30 3 * * * root /usr/local/bin/daoan-pg-backup.sh >> /var/log/daoan-pg-backup.log 2>&1
EOF
chmod 644 /etc/cron.d/daoan-pg-backup

echo "[OK] PostgreSQL, swap, upload directory, and daily backup cron are ready."
