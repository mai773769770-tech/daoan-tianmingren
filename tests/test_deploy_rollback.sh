#!/usr/bin/env bash
# Automated Bash harness verifying deploy/aliyun/deploy-fullstack.sh rollback guarantees, APP_ENV hardening & backup atomicity:
#   Case 1: Candidate backend probe failure on isolated port -> fail_and_rollback triggered, live /current untouched
#   Case 2: Post-cutover socrates '/' 502 with active+enabled legacy daoan-ai.service + leftover prev-backend (8898 mutex) -> daoan-api stopped/disabled, daoan-ai active+enabled
#   Case 2b: Post-cutover socrates '/api/' response fingerprint drift -> rollback stops daoan-api & restores legacy daoan-ai.service
#   Case 2c: Standard redeployment rollback (OLD_API_WAS_ACTIVE=1, OLD_AI_WAS_ACTIVE=0) -> restores prev-backend & restarts daoan-api.service healthy
#   Case 3: Backup script same-second collision guard + manifest/sha256 + transactional pg_restore in docs
#   Case 4: setup-pg-and-swap.sh duplicate APP_ENV cleanup (production + development -> unique APP_ENV=production)
#   Case 5: deploy-fullstack.sh strictly refuses APP_ENV=development without touching live state
#   Case 6a/6b: Codex Fault Injection A - leftover release dir + active legacy daoan-ai.service (8898 mutex) + post-cutover '/' & '/api/' 302 Location/body fingerprint drift -> non-zero exit, daoan-api stopped+disabled, daoan-ai active+enabled
#   Case 7: Codex Fault Injection B - /etc/daoan-api.env APP_ENV=development masked by auxiliary /etc/daoan-ai.env APP_ENV=production -> deploy refused immediately
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEPLOY_SCRIPT="${REPO_DIR}/deploy/aliyun/deploy-fullstack.sh"
SETUP_SCRIPT="${REPO_DIR}/deploy/aliyun/setup-pg-and-swap.sh"

bash -n "${DEPLOY_SCRIPT}"
bash -n "${SETUP_SCRIPT}"

# Ensure zero bare 'exit 1' remain after trap setup in deploy-fullstack.sh
POST_TRAP_EXIT=$(awk '/^trap /{found=1; next} found && /exit 1/ && !/ROLLING_BACK/ {print NR ":" $0}' "${DEPLOY_SCRIPT}" | grep -v 'fail_and_rollback' | grep -v '^[0-9]*:  exit 1$' || true)
if [[ -n "${POST_TRAP_EXIT}" ]]; then
  echo "[FAIL] Unexpected bare 'exit 1' found after trap in deploy-fullstack.sh:" >&2
  echo "${POST_TRAP_EXIT}" >&2
  exit 1
fi

WORK=$(mktemp -d)
cleanup_work() {
  rm -rf "${WORK}"
}
trap cleanup_work EXIT

setup_mock_env() {
  local case_dir="$1"
  local mode="$2" # "candidate_fail" | "post_switch_fail" | "api_sig_drift" | "root_302_drift" | "api_302_drift" | "dev_env_reject" | "dev_env_masked_by_ai"
  local legacy_ai="${3:-0}" # "1" => legacy daoan-ai.service starts active + enabled (daoan-api inactive + disabled)
  local initial_upload_mb="${4:-}" # e.g. "50" to simulate legacy prod env
  local health_upload_mb="${5:-200}" # what mock /health reports as maxUploadMb
  mkdir -p "${case_dir}/bin" "${case_dir}/opt/daoan-api/releases/prev-backend" \
    "${case_dir}/opt/daoan-api/.venv/bin" \
    "${case_dir}/var/www/daoan-demo/releases/prev-web" \
    "${case_dir}/var/data/daoan-uploads" \
    "${case_dir}/etc/nginx/snippets" \
    "${case_dir}/etc/nginx/sites-available" \
    "${case_dir}/etc/systemd/system" \
    "${case_dir}/tmp"

  ln -sfn "${case_dir}/opt/daoan-api/releases/prev-backend" "${case_dir}/opt/daoan-api/current"
  ln -sfn "${case_dir}/var/www/daoan-demo/releases/prev-web" "${case_dir}/var/www/daoan-demo/current"
  echo "# prev nginx snippet" > "${case_dir}/etc/nginx/snippets/daoan-demo.conf"
  echo "include ${case_dir}/etc/nginx/snippets/daoan-demo.conf;" > "${case_dir}/etc/nginx/sites-available/socrates"
  echo "# prev systemd unit" > "${case_dir}/etc/systemd/system/daoan-api.service"

  if [[ "${legacy_ai}" == "1" ]]; then
    echo "1" > "${case_dir}/daoan-ai.active"
    echo "1" > "${case_dir}/daoan-ai.enabled"
    echo "0" > "${case_dir}/daoan-api.active"
    echo "0" > "${case_dir}/daoan-api.enabled"
  else
    echo "0" > "${case_dir}/daoan-ai.active"
    echo "0" > "${case_dir}/daoan-ai.enabled"
    echo "1" > "${case_dir}/daoan-api.active"
    echo "1" > "${case_dir}/daoan-api.enabled"
  fi

  local env_val="production"
  if [[ "${mode}" == "dev_env_reject" || "${mode}" == "dev_env_masked_by_ai" ]]; then
    env_val="development"
  fi
  cat > "${case_dir}/etc/daoan-api.env" <<EOF
APP_ENV=${env_val}
DATABASE_URL=postgresql+psycopg://daoan:keep-secret@127.0.0.1:5432/daoan
UPLOAD_DIR=${case_dir}/var/data/daoan-uploads
APP_JWT_SECRET=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
AI_SETTINGS_ENCRYPTION_KEY=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
EOF
  if [[ -n "${initial_upload_mb}" ]]; then
    echo "MAX_UPLOAD_MB=${initial_upload_mb}" >> "${case_dir}/etc/daoan-api.env"
  fi
  if [[ "${mode}" == "dev_env_masked_by_ai" ]]; then
    cat > "${case_dir}/etc/daoan-ai.env" <<EOF
APP_ENV=production
OPENAI_API_KEY=sk-test-placeholder
EOF
  fi

  # Mock python & uvicorn inside venv
  cat > "${case_dir}/opt/daoan-api/.venv/bin/python" <<'PY'
#!/usr/bin/env bash
exit 0
PY
  chmod +x "${case_dir}/opt/daoan-api/.venv/bin/python"

  cat > "${case_dir}/opt/daoan-api/.venv/bin/uvicorn" <<'UV'
#!/usr/bin/env bash
# Stay alive as mock candidate server until killed
sleep 30
UV
  chmod +x "${case_dir}/opt/daoan-api/.venv/bin/uvicorn"

  # Mock su, nginx, systemctl, curl
  cat > "${case_dir}/bin/su" <<'SU'
#!/usr/bin/env bash
exit 0
SU
  cat > "${case_dir}/bin/nginx" <<'NG'
#!/usr/bin/env bash
exit 0
NG
  cat > "${case_dir}/bin/systemctl" <<SYS
#!/usr/bin/env bash
echo "\$*" >> "${case_dir}/systemctl.log"
CMD="\$1"
UNIT="\${@: -1}"
if [[ "\${UNIT}" == "daoan-ai.service" ]]; then
  case "\${CMD}" in
    is-active)
      [[ "\$(cat "${case_dir}/daoan-ai.active" 2>/dev/null || echo 0)" == "1" ]] && exit 0 || exit 3
      ;;
    is-enabled)
      [[ "\$(cat "${case_dir}/daoan-ai.enabled" 2>/dev/null || echo 0)" == "1" ]] && exit 0 || exit 1
      ;;
    stop)
      echo "0" > "${case_dir}/daoan-ai.active"
      exit 0
      ;;
    start|restart)
      if [[ "\$(cat "${case_dir}/daoan-api.active" 2>/dev/null || echo 0)" == "1" ]]; then
        echo "[MOCK-SYSTEMD] Port 8898 conflict: daoan-api.service is still active!" >&2
        exit 1
      fi
      echo "1" > "${case_dir}/daoan-ai.active"
      exit 0
      ;;
    disable)
      echo "0" > "${case_dir}/daoan-ai.enabled"
      exit 0
      ;;
    enable)
      echo "1" > "${case_dir}/daoan-ai.enabled"
      exit 0
      ;;
  esac
elif [[ "\${UNIT}" == "daoan-api.service" ]]; then
  case "\${CMD}" in
    is-active)
      [[ "\$(cat "${case_dir}/daoan-api.active" 2>/dev/null || echo 0)" == "1" ]] && exit 0 || exit 3
      ;;
    is-enabled)
      [[ "\$(cat "${case_dir}/daoan-api.enabled" 2>/dev/null || echo 0)" == "1" ]] && exit 0 || exit 1
      ;;
    stop)
      echo "0" > "${case_dir}/daoan-api.active"
      exit 0
      ;;
    start|restart)
      if [[ "\$(cat "${case_dir}/daoan-ai.active" 2>/dev/null || echo 0)" == "1" ]]; then
        echo "[MOCK-SYSTEMD] Port 8898 conflict: daoan-ai.service is still active!" >&2
        exit 1
      fi
      echo "1" > "${case_dir}/daoan-api.active"
      exit 0
      ;;
    disable)
      echo "0" > "${case_dir}/daoan-api.enabled"
      exit 0
      ;;
    enable)
      echo "1" > "${case_dir}/daoan-api.enabled"
      exit 0
      ;;
  esac
fi
if [[ "\${CMD}" == "is-active" || "\${CMD}" == "is-enabled" ]]; then
  exit 1
fi
exit 0
SYS

  cat > "${case_dir}/bin/curl" <<CURL
#!/usr/bin/env bash
MODE="${mode}"
URL="\${@: -1}"
OUT_FILE=""
HDR_FILE=""
WRITE_FMT=""
while [[ \$# -gt 0 ]]; do
  case "\$1" in
    -o) OUT_FILE="\$2"; shift 2 ;;
    -D) HDR_FILE="\$2"; shift 2 ;;
    -w) WRITE_FMT="\$2"; shift 2 ;;
    *) shift ;;
  esac
done

emit() {
  local code="\$1"
  local body="\$2"
  local ctype="\${3:-application/json}"
  local loc="\${4:-}"
  if [[ -n "\${HDR_FILE}" ]]; then
    {
      printf "HTTP/1.1 %s OK\r\n" "\${code}"
      printf "Content-Type: %s\r\n" "\${ctype}"
      if [[ -n "\${loc}" ]]; then
        printf "Location: %s\r\n" "\${loc}"
      fi
      printf "Date: Mon, 21 Dec 2026 14:00:00 GMT\r\n\r\n"
    } > "\${HDR_FILE}"
  fi
  if [[ -n "\${OUT_FILE}" && "\${OUT_FILE}" != "/dev/null" ]]; then
    printf "%s" "\${body}" > "\${OUT_FILE}"
  elif [[ -z "\${OUT_FILE}" ]]; then
    printf "%s" "\${body}"
  fi
  if [[ -n "\${WRITE_FMT}" ]]; then
    printf "%s" "\${code}"
  fi
  [[ "\${code}" -lt 400 ]] && return 0 || return 22
}

if [[ "\${URL}" == *":18898/"* ]]; then
  if [[ "\${MODE}" == "candidate_fail" ]]; then
    emit 503 '{"ok":false,"maxUploadMb":${health_upload_mb},"checks":{"db":"error","evidenceData":"error"}}'
    exit 22
  else
    emit 200 '{"ok":true,"maxUploadMb":${health_upload_mb},"checks":{"db":"ok","storage":"ok","rubric":"ok","evidenceData":"ok"}}'
    exit 0
  fi
elif [[ "\${URL}" == *":8898/daoan/api/health" ]]; then
  emit 200 '{"ok":true,"maxUploadMb":${health_upload_mb},"checks":{"db":"ok","storage":"ok","rubric":"ok","evidenceData":"ok"}}'
  exit 0
elif [[ "\${URL}" == *"/daoan/.env" ]]; then
  emit 404 '' 'text/plain' || true
  exit 0
elif [[ "\${URL}" == *"/daoan/api/health" ]]; then
  emit 200 '{"ok":true,"maxUploadMb":${health_upload_mb},"checks":{"db":"ok","storage":"ok","rubric":"ok","evidenceData":"ok"}}'
  exit 0
elif [[ "\${URL}" == *"/daoan/" ]]; then
  emit 200 '<html>daoan</html>' 'text/html'
  exit 0
elif [[ "\${URL}" == *"/api/" ]]; then
  if [[ "\${MODE}" == "api_302_drift" ]]; then
    RELOADS=\$(grep -c "reload nginx" "${case_dir}/systemctl.log" 2>/dev/null || echo 0)
    if [[ "\${RELOADS}" -eq 1 ]]; then
      emit 302 '<html>hijacked-302-body</html>' 'text/html' '/api/v1/'
      exit 0
    fi
    emit 302 '<html>redirecting-to-socrates-api-v1</html>' 'text/html' '/api/v1/'
    exit 0
  fi
  if [[ "\${MODE}" == "api_sig_drift" ]] && grep -q "reload nginx" "${case_dir}/systemctl.log" 2>/dev/null; then
    RELOADS=\$(grep -c "reload nginx" "${case_dir}/systemctl.log" 2>/dev/null || echo 0)
    if [[ "\${RELOADS}" -eq 1 ]]; then
      emit 200 '{"hijacked":"wrong-upstream"}' 'application/json'
      exit 0
    fi
  fi
  emit 200 '{"socrates":"ok"}' 'application/json'
  exit 0
else
  # Original socrates root '/'
  if [[ "\${MODE}" == "root_302_drift" ]]; then
    RELOADS=\$(grep -c "reload nginx" "${case_dir}/systemctl.log" 2>/dev/null || echo 0)
    if [[ "\${RELOADS}" -eq 1 ]]; then
      emit 302 '<html>Redirecting</html>' 'text/html' '/daoan/hijacked'
      exit 0
    fi
    emit 302 '<html>Redirecting</html>' 'text/html' '/socrates/login'
    exit 0
  fi
  if [[ "\${MODE}" == "post_switch_fail" ]] && grep -q "reload nginx" "${case_dir}/systemctl.log" 2>/dev/null; then
    RELOADS=\$(grep -c "reload nginx" "${case_dir}/systemctl.log" 2>/dev/null || echo 0)
    if [[ "\${RELOADS}" -eq 1 ]]; then
      emit 502 'Bad Gateway' 'text/html' || true
      exit 0
    fi
  fi
  emit 200 '<html>socrates-home</html>' 'text/html'
  exit 0
fi
CURL

  chmod +x "${case_dir}/bin/"*
}

echo "=== Case 1: Candidate probe failure triggers fail_and_rollback without touching live ==="
C1="${WORK}/case1"
setup_mock_env "${C1}" "candidate_fail"
set +e
OUT1=$(
  PATH="${C1}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C1}/opt/daoan-api" \
  WEB_BASE="${C1}/var/www/daoan-demo" \
  UPLOAD_DIR="${C1}/var/data/daoan-uploads" \
  ENV_FILE="${C1}/etc/daoan-api.env" \
  AI_ENV_FILE="${C1}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C1}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C1}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C1}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C1}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC1=$?
set -e
if [[ "${RC1}" -eq 0 ]]; then
  echo "[FAIL] Case 1 expected non-zero exit, got 0" >&2
  echo "${OUT1}" >&2
  exit 1
fi
echo "${OUT1}" | grep -q "\[ROLLBACK\] Deployment failed: Candidate backend failed" || { echo "[FAIL] Case 1 missing rollback message"; echo "${OUT1}"; exit 1; }
[[ "$(readlink -f "${C1}/opt/daoan-api/current")" == "$(readlink -f "${C1}/opt/daoan-api/releases/prev-backend")" ]] || { echo "[FAIL] Case 1 modified backend current!"; exit 1; }
[[ "$(readlink -f "${C1}/var/www/daoan-demo/current")" == "$(readlink -f "${C1}/var/www/daoan-demo/releases/prev-web")" ]] || { echo "[FAIL] Case 1 modified web current!"; exit 1; }
[[ ! -f "${C1}/systemctl.log" ]] || ! grep -q "restart daoan-api.service" "${C1}/systemctl.log" || { echo "[FAIL] Case 1 touched live daoan-api.service!"; exit 1; }
echo "[PASS] Case 1 verified."

echo "=== Case 2: Post-cutover socrates '/' 502 triggers full rollback INCLUDING legacy daoan-ai.service (active+enabled) ==="
C2="${WORK}/case2"
setup_mock_env "${C2}" "post_switch_fail" 1
set +e
OUT2=$(
  PATH="${C2}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C2}/opt/daoan-api" \
  WEB_BASE="${C2}/var/www/daoan-demo" \
  UPLOAD_DIR="${C2}/var/data/daoan-uploads" \
  ENV_FILE="${C2}/etc/daoan-api.env" \
  AI_ENV_FILE="${C2}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C2}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C2}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C2}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C2}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC2=$?
set -e
if [[ "${RC2}" -eq 0 ]]; then
  echo "[FAIL] Case 2 expected non-zero exit, got 0" >&2
  echo "${OUT2}" >&2
  exit 1
fi
echo "${OUT2}" | grep -q "\[ROLLBACK\] Deployment failed: Original socrates '/' returned HTTP 502" || { echo "[FAIL] Case 2 missing rollback reason"; echo "${OUT2}"; exit 1; }
echo "${OUT2}" | grep -q "\[ROLLBACK\] Restored .*current -> .*prev-web" || { echo "[FAIL] Case 2 did not restore web"; echo "${OUT2}"; exit 1; }
echo "${OUT2}" | grep -q "\[ROLLBACK\] Restored .*current -> .*prev-backend" || { echo "[FAIL] Case 2 did not restore backend"; echo "${OUT2}"; exit 1; }
echo "${OUT2}" | grep -q "\[ROLLBACK\] Stopped daoan-api.service to release port 8898" || { echo "[FAIL] Case 2 did not stop daoan-api.service to release port 8898"; echo "${OUT2}"; exit 1; }
echo "${OUT2}" | grep -q "\[ROLLBACK\] Re-enabled legacy daoan-ai.service" || { echo "[FAIL] Case 2 did not re-enable legacy daoan-ai.service"; echo "${OUT2}"; exit 1; }
echo "${OUT2}" | grep -q "\[ROLLBACK\] Verified legacy daoan-ai.service recovered active" || { echo "[FAIL] Case 2 did not restart/verify legacy daoan-ai.service"; echo "${OUT2}"; exit 1; }
[[ "$(cat "${C2}/daoan-api.active")" == "0" ]] || { echo "[FAIL] Case 2 daoan-api.service is STILL active after rollback!"; exit 1; }
[[ "$(cat "${C2}/daoan-api.enabled")" == "0" ]] || { echo "[FAIL] Case 2 daoan-api.service is STILL enabled after rollback!"; exit 1; }
[[ "$(cat "${C2}/daoan-ai.active")" == "1" ]] || { echo "[FAIL] Case 2 legacy daoan-ai.service is NOT active after rollback!"; exit 1; }
[[ "$(cat "${C2}/daoan-ai.enabled")" == "1" ]] || { echo "[FAIL] Case 2 legacy daoan-ai.service is NOT enabled after rollback!"; exit 1; }
[[ "$(readlink -f "${C2}/opt/daoan-api/current")" == "$(readlink -f "${C2}/opt/daoan-api/releases/prev-backend")" ]] || { echo "[FAIL] Case 2 backend symlink not restored!"; exit 1; }
[[ "$(readlink -f "${C2}/var/www/daoan-demo/current")" == "$(readlink -f "${C2}/var/www/daoan-demo/releases/prev-web")" ]] || { echo "[FAIL] Case 2 web symlink not restored!"; exit 1; }
grep -q "# prev nginx snippet" "${C2}/etc/nginx/snippets/daoan-demo.conf" || { echo "[FAIL] Case 2 nginx snippet not restored!"; exit 1; }
grep -q "# prev systemd unit" "${C2}/etc/systemd/system/daoan-api.service" || { echo "[FAIL] Case 2 systemd unit not restored!"; exit 1; }
echo "[PASS] Case 2 verified."

echo "=== Case 2b: Post-cutover socrates '/api/' response fingerprint drift triggers rollback ==="
C2B="${WORK}/case2b"
setup_mock_env "${C2B}" "api_sig_drift" 1
set +e
OUT2B=$(
  PATH="${C2B}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C2B}/opt/daoan-api" \
  WEB_BASE="${C2B}/var/www/daoan-demo" \
  UPLOAD_DIR="${C2B}/var/data/daoan-uploads" \
  ENV_FILE="${C2B}/etc/daoan-api.env" \
  AI_ENV_FILE="${C2B}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C2B}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C2B}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C2B}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C2B}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC2B=$?
set -e
if [[ "${RC2B}" -eq 0 ]]; then
  echo "[FAIL] Case 2b expected non-zero exit on /api/ fingerprint drift, got 0" >&2
  echo "${OUT2B}" >&2
  exit 1
fi
echo "${OUT2B}" | grep -q "\[ROLLBACK\] Deployment failed: Original socrates '/api/' response fingerprint changed" || { echo "[FAIL] Case 2b missing fingerprint rollback reason"; echo "${OUT2B}"; exit 1; }
[[ "$(cat "${C2B}/daoan-api.active")" == "0" && "$(cat "${C2B}/daoan-api.enabled")" == "0" ]] || { echo "[FAIL] Case 2b daoan-api.service not stopped/disabled!"; exit 1; }
[[ "$(cat "${C2B}/daoan-ai.active")" == "1" && "$(cat "${C2B}/daoan-ai.enabled")" == "1" ]] || { echo "[FAIL] Case 2b legacy daoan-ai.service not restored!"; exit 1; }
echo "[PASS] Case 2b verified."

echo "=== Case 2c: Standard redeployment rollback (OLD_API_WAS_ACTIVE=1, OLD_AI_WAS_ACTIVE=0) restarts daoan-api.service ==="
C2C="${WORK}/case2c"
setup_mock_env "${C2C}" "post_switch_fail" 0
set +e
OUT2C=$(
  PATH="${C2C}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C2C}/opt/daoan-api" \
  WEB_BASE="${C2C}/var/www/daoan-demo" \
  UPLOAD_DIR="${C2C}/var/data/daoan-uploads" \
  ENV_FILE="${C2C}/etc/daoan-api.env" \
  AI_ENV_FILE="${C2C}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C2C}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C2C}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C2C}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C2C}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC2C=$?
set -e
if [[ "${RC2C}" -eq 0 ]]; then
  echo "[FAIL] Case 2c expected non-zero exit, got 0" >&2
  echo "${OUT2C}" >&2
  exit 1
fi
echo "${OUT2C}" | grep -q "\[ROLLBACK\] Verified previous daoan-api.service recovered healthy" || { echo "[FAIL] Case 2c did not restart/verify previous daoan-api.service"; echo "${OUT2C}"; exit 1; }
[[ "$(cat "${C2C}/daoan-api.active")" == "1" && "$(cat "${C2C}/daoan-api.enabled")" == "1" ]] || { echo "[FAIL] Case 2c daoan-api.service not active+enabled after rollback!"; exit 1; }
[[ "$(cat "${C2C}/daoan-ai.active")" == "0" && "$(cat "${C2C}/daoan-ai.enabled")" == "0" ]] || { echo "[FAIL] Case 2c legacy daoan-ai.service should remain inactive+disabled!"; exit 1; }
echo "[PASS] Case 2c verified."

echo "=== Case 3: Backup script batch collision guard, manifest/sha256 & transactional pg_restore ==="
grep -q 'manifest.json' "${SETUP_SCRIPT}" \
  && grep -q 'SHA256SUMS' "${SETUP_SCRIPT}" \
  && grep -q 'STAMP="${BASE_STAMP}-\$\$"' "${SETUP_SCRIPT}" \
  && grep -q 'TMP_BATCH="${BACKUP_DIR}/.tmp-${STAMP}"' "${SETUP_SCRIPT}" \
  && grep -q 'mv "${TMP_BATCH}" "${FINAL_BATCH}"' "${SETUP_SCRIPT}" \
  && grep -q -- '--single-transaction' "${REPO_DIR}/docs/fullstack-deployment.md"
echo "[PASS] Case 3 verified."

echo "=== Case 4: setup-pg-and-swap.sh strips duplicate APP_ENV lines & enforces unique APP_ENV=production ==="
DUP_ENV="${WORK}/legacy-dup.env"
cat > "${DUP_ENV}" <<'EOF'
APP_ENV=production
DATABASE_URL=postgresql+psycopg://daoan:pass@127.0.0.1:5432/daoan
APP_ENV=development
export APP_ENV=staging
DEMO_MODE=false
EOF
(
  DAOAN_SETUP_LIB_ONLY=1 source "${SETUP_SCRIPT}"
  harden_daoan_env_file "${DUP_ENV}"
)
DUP_COUNT=$(grep -cE '^[[:space:]]*(export[[:space:]]+)?APP_ENV=' "${DUP_ENV}")
DUP_EFFECTIVE=$(bash -c 'unset APP_ENV; set -a; source "$1"; printf "%s" "${APP_ENV:-}"' _ "${DUP_ENV}")
if [[ "${DUP_COUNT}" -ne 1 || "${DUP_EFFECTIVE}" != "production" ]]; then
  echo "[FAIL] Case 4 expected 1 APP_ENV=production, got count=${DUP_COUNT} effective=${DUP_EFFECTIVE}" >&2
  cat "${DUP_ENV}" >&2
  exit 1
fi
grep -q '^DATABASE_URL=postgresql+psycopg://daoan:pass@127.0.0.1:5432/daoan$' "${DUP_ENV}" || { echo "[FAIL] Case 4 lost other env lines!"; exit 1; }
echo "[PASS] Case 4 verified."

echo "=== Case 5: deploy-fullstack.sh rejects APP_ENV=development immediately ==="
C5="${WORK}/case5"
setup_mock_env "${C5}" "dev_env_reject" 0
set +e
OUT5=$(
  PATH="${C5}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C5}/opt/daoan-api" \
  WEB_BASE="${C5}/var/www/daoan-demo" \
  UPLOAD_DIR="${C5}/var/data/daoan-uploads" \
  ENV_FILE="${C5}/etc/daoan-api.env" \
  AI_ENV_FILE="${C5}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C5}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C5}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C5}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C5}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC5=$?
set -e
if [[ "${RC5}" -eq 0 ]]; then
  echo "[FAIL] Case 5 expected deploy-fullstack.sh to reject APP_ENV=development, got 0" >&2
  echo "${OUT5}" >&2
  exit 1
fi
echo "${OUT5}" | grep -q "requires APP_ENV=production" || { echo "[FAIL] Case 5 missing APP_ENV rejection message"; echo "${OUT5}"; exit 1; }
[[ ! -f "${C5}/systemctl.log" ]] || { echo "[FAIL] Case 5 touched systemctl despite APP_ENV=development!"; exit 1; }
echo "[PASS] Case 5 verified."

echo "=== Case 6a (Codex Fault Injection A - root 302 Location drift + 8898 mutex): leftover prev-backend + active daoan-ai.service ==="
C6A="${WORK}/case6a"
setup_mock_env "${C6A}" "root_302_drift" 1
set +e
OUT6A=$(
  PATH="${C6A}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C6A}/opt/daoan-api" \
  WEB_BASE="${C6A}/var/www/daoan-demo" \
  UPLOAD_DIR="${C6A}/var/data/daoan-uploads" \
  ENV_FILE="${C6A}/etc/daoan-api.env" \
  AI_ENV_FILE="${C6A}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C6A}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C6A}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C6A}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C6A}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC6A=$?
set -e
if [[ "${RC6A}" -eq 0 ]]; then
  echo "[FAIL] Case 6a expected non-zero exit on '/' 302 Location drift, got 0" >&2
  echo "${OUT6A}" >&2
  exit 1
fi
echo "${OUT6A}" | grep -q "\[ROLLBACK\] Deployment failed: Original socrates '/' Location shifted" || { echo "[FAIL] Case 6a missing '/' 302 Location rollback reason"; echo "${OUT6A}"; exit 1; }
[[ "$(cat "${C6A}/daoan-api.active")" == "0" ]] || { echo "[FAIL] Case 6a daoan-api.service MUST be stopped after rollback!"; exit 1; }
[[ "$(cat "${C6A}/daoan-api.enabled")" == "0" ]] || { echo "[FAIL] Case 6a daoan-api.service MUST be disabled after rollback!"; exit 1; }
[[ "$(cat "${C6A}/daoan-ai.active")" == "1" ]] || { echo "[FAIL] Case 6a legacy daoan-ai.service MUST be active after rollback!"; exit 1; }
[[ "$(cat "${C6A}/daoan-ai.enabled")" == "1" ]] || { echo "[FAIL] Case 6a legacy daoan-ai.service MUST be enabled after rollback!"; exit 1; }
echo "[PASS] Case 6a verified."

echo "=== Case 6b (Codex Fault Injection A - /api/ 302 body drift + 8898 mutex): leftover prev-backend + active daoan-ai.service ==="
C6B="${WORK}/case6b"
setup_mock_env "${C6B}" "api_302_drift" 1
set +e
OUT6B=$(
  PATH="${C6B}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C6B}/opt/daoan-api" \
  WEB_BASE="${C6B}/var/www/daoan-demo" \
  UPLOAD_DIR="${C6B}/var/data/daoan-uploads" \
  ENV_FILE="${C6B}/etc/daoan-api.env" \
  AI_ENV_FILE="${C6B}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C6B}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C6B}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C6B}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C6B}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC6B=$?
set -e
if [[ "${RC6B}" -eq 0 ]]; then
  echo "[FAIL] Case 6b expected non-zero exit on '/api/' 302 body drift, got 0" >&2
  echo "${OUT6B}" >&2
  exit 1
fi
echo "${OUT6B}" | grep -q "\[ROLLBACK\] Deployment failed: Original socrates '/api/' response fingerprint changed" || { echo "[FAIL] Case 6b missing '/api/' 302 body drift rollback reason"; echo "${OUT6B}"; exit 1; }
[[ "$(cat "${C6B}/daoan-api.active")" == "0" ]] || { echo "[FAIL] Case 6b daoan-api.service MUST be stopped after rollback!"; exit 1; }
[[ "$(cat "${C6B}/daoan-api.enabled")" == "0" ]] || { echo "[FAIL] Case 6b daoan-api.service MUST be disabled after rollback!"; exit 1; }
[[ "$(cat "${C6B}/daoan-ai.active")" == "1" ]] || { echo "[FAIL] Case 6b legacy daoan-ai.service MUST be active after rollback!"; exit 1; }
[[ "$(cat "${C6B}/daoan-ai.enabled")" == "1" ]] || { echo "[FAIL] Case 6b legacy daoan-ai.service MUST be enabled after rollback!"; exit 1; }
echo "[PASS] Case 6b verified."

echo "=== Case 7 (Codex Fault Injection B): /etc/daoan-api.env APP_ENV=development cannot be masked by /etc/daoan-ai.env APP_ENV=production ==="
C7="${WORK}/case7"
setup_mock_env "${C7}" "dev_env_masked_by_ai" 0
set +e
OUT7=$(
  PATH="${C7}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C7}/opt/daoan-api" \
  WEB_BASE="${C7}/var/www/daoan-demo" \
  UPLOAD_DIR="${C7}/var/data/daoan-uploads" \
  ENV_FILE="${C7}/etc/daoan-api.env" \
  AI_ENV_FILE="${C7}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C7}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C7}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C7}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C7}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC7=$?
set -e
if [[ "${RC7}" -eq 0 ]]; then
  echo "[FAIL] Case 7 expected deploy-fullstack.sh to reject primary APP_ENV=development even when daoan-ai.env has APP_ENV=production, got 0" >&2
  echo "${OUT7}" >&2
  exit 1
fi
echo "${OUT7}" | grep -q "requires APP_ENV=production" || { echo "[FAIL] Case 7 missing APP_ENV rejection message"; echo "${OUT7}"; exit 1; }
[[ ! -f "${C7}/systemctl.log" ]] || { echo "[FAIL] Case 7 touched systemctl despite primary APP_ENV=development!"; exit 1; }
echo "[PASS] Case 7 verified."

echo "=== Case 8 (P1-1 Release Layout Smoke Test): Backend release includes Ch1/Ch5/Ch6 evidence data (43/43, 4/4, 8 cards, 14 questions) ==="
REL_STAGE="${WORK}/staged-backend-release"
mkdir -p "${REL_STAGE}/backend" "${REL_STAGE}/docs" "${REL_STAGE}/platform-v2/ch1-guanlan" "${REL_STAGE}/platform-v2/ch5-jianwang"
rsync -a --delete --exclude '.venv' --exclude 'data' --exclude '__pycache__' "${REPO_DIR}/backend/" "${REL_STAGE}/backend/"
cp "${REPO_DIR}/docs/assessment-rubric.json" "${REL_STAGE}/docs/assessment-rubric.json"
cp "${REPO_DIR}/platform-v2/gate-quiz-bank.js" "${REL_STAGE}/platform-v2/gate-quiz-bank.js"
cp "${REPO_DIR}/platform-v2/qualification-data.js" "${REL_STAGE}/platform-v2/qualification-data.js"
cp "${REPO_DIR}/platform-v2/ch1-country-archives-data.js" "${REL_STAGE}/platform-v2/ch1-country-archives-data.js"
cp "${REPO_DIR}/platform-v2/ch1-guanlan/real-archives.js" "${REL_STAGE}/platform-v2/ch1-guanlan/real-archives.js"
cp "${REPO_DIR}/platform-v2/ch5-jianwang/real-data.js" "${REL_STAGE}/platform-v2/ch5-jianwang/real-data.js"
cp "${REPO_DIR}/platform-v2/ch6-shenhuan-data.js" "${REL_STAGE}/platform-v2/ch6-shenhuan-data.js"

for req_ref in \
  "platform-v2/ch1-country-archives-data.js" \
  "platform-v2/ch1-guanlan/real-archives.js" \
  "platform-v2/ch5-jianwang/real-data.js" \
  "platform-v2/ch6-shenhuan-data.js"; do
  grep -q "${req_ref}" "${DEPLOY_SCRIPT}" || { echo "[FAIL] Case 8: deploy-fullstack.sh missing ${req_ref}" >&2; exit 1; }
done

PY_BIN="${REPO_DIR}/backend/.venv/bin/python"
if [[ ! -x "${PY_BIN}" ]]; then
  PY_BIN="python3"
fi
(
  cd "${REL_STAGE}"
  PYTHONPATH="${REL_STAGE}" "${PY_BIN}" - <<'PY'
from backend import config, evidence_builder as eb

assert config.ROOT_DIR.resolve().name == "staged-backend-release", config.ROOT_DIR
eb.clear_evidence_data_caches()
probe = eb.check_evidence_reference_data()
assert probe["ok"] is True, probe
assert probe["ch1Countries"] >= 43, probe
assert probe["ch5Yoy"] >= 4, probe
assert probe["ch5Tables"] >= 21, probe
assert probe["ch6Cards"] >= 8, probe
assert probe["ch6Questions"] >= 14, probe
print("[PASS] Staged release layout verified:", probe)
PY
)
echo "[PASS] Case 8 verified."

echo "=== Case 9a (P1-02): Legacy MAX_UPLOAD_MB=50 migrates safely to 200 while preserving DB/secrets ==="
C9A="${WORK}/case9a"
setup_mock_env "${C9A}" "success" 0 "50" "200"
OUT9A=$(
  PATH="${C9A}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C9A}/opt/daoan-api" \
  WEB_BASE="${C9A}/var/www/daoan-demo" \
  UPLOAD_DIR="${C9A}/var/data/daoan-uploads" \
  ENV_FILE="${C9A}/etc/daoan-api.env" \
  AI_ENV_FILE="${C9A}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C9A}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C9A}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C9A}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C9A}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
grep -q '^MAX_UPLOAD_MB=200$' "${C9A}/etc/daoan-api.env" || { echo "[FAIL] Case 9a did not migrate MAX_UPLOAD_MB to 200"; cat "${C9A}/etc/daoan-api.env"; exit 1; }
grep -q '^DATABASE_URL=postgresql+psycopg://daoan:keep-secret@127.0.0.1:5432/daoan$' "${C9A}/etc/daoan-api.env" || { echo "[FAIL] Case 9a altered DATABASE_URL!"; exit 1; }
grep -q '^APP_JWT_SECRET=aaaa' "${C9A}/etc/daoan-api.env" || { echo "[FAIL] Case 9a altered APP_JWT_SECRET!"; exit 1; }
grep -q 'location = /daoan/api/files/upload' "${C9A}/etc/nginx/snippets/daoan-demo.conf" || { echo "[FAIL] Case 9a nginx snippet missing dedicated upload location"; exit 1; }
grep -q 'client_max_body_size 16m;' "${C9A}/etc/nginx/snippets/daoan-demo.conf" || { echo "[FAIL] Case 9a nginx snippet missing 16m general API cap"; exit 1; }
echo "[PASS] Case 9a verified."

echo "=== Case 9b (P1-02): Post-cutover rollback restores original MAX_UPLOAD_MB=50 in ENV_FILE ==="
C9B="${WORK}/case9b"
setup_mock_env "${C9B}" "api_sig_drift" 0 "50" "200"
set +e
OUT9B=$(
  PATH="${C9B}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C9B}/opt/daoan-api" \
  WEB_BASE="${C9B}/var/www/daoan-demo" \
  UPLOAD_DIR="${C9B}/var/data/daoan-uploads" \
  ENV_FILE="${C9B}/etc/daoan-api.env" \
  AI_ENV_FILE="${C9B}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C9B}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C9B}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C9B}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C9B}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC9B=$?
set -e
[[ "${RC9B}" -ne 0 ]] || { echo "[FAIL] Case 9b expected rollback exit code != 0"; exit 1; }
grep -q '^MAX_UPLOAD_MB=50$' "${C9B}/etc/daoan-api.env" || { echo "[FAIL] Case 9b did not restore MAX_UPLOAD_MB=50 on rollback!"; cat "${C9B}/etc/daoan-api.env"; exit 1; }
echo "[PASS] Case 9b verified."

echo "=== Case 9c (P1-02): Health probe rejects candidate still reporting maxUploadMb=50 ==="
C9C="${WORK}/case9c"
setup_mock_env "${C9C}" "success" 0 "50" "50"
set +e
OUT9C=$(
  PATH="${C9C}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C9C}/opt/daoan-api" \
  WEB_BASE="${C9C}/var/www/daoan-demo" \
  UPLOAD_DIR="${C9C}/var/data/daoan-uploads" \
  ENV_FILE="${C9C}/etc/daoan-api.env" \
  AI_ENV_FILE="${C9C}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C9C}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C9C}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C9C}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C9C}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC9C=$?
set -e
[[ "${RC9C}" -ne 0 ]] || { echo "[FAIL] Case 9c expected health probe rejection when maxUploadMb=50"; exit 1; }
echo "${OUT9C}" | grep -q "maxUploadMb=50 is below required 200 MB" || { echo "[FAIL] Case 9c missing maxUploadMb rejection log"; echo "${OUT9C}"; exit 1; }
grep -q '^MAX_UPLOAD_MB=50$' "${C9C}/etc/daoan-api.env" || { echo "[FAIL] Case 9c did not restore MAX_UPLOAD_MB=50 after candidate failure"; exit 1; }
echo "[PASS] Case 9c verified."

echo "=== Case 9d (P1-02 R2): Migration partial write failure leaves original ENV_FILE intact (0 truncation) ==="
C9D="${WORK}/case9d"
setup_mock_env "${C9D}" "success" 0 "50" "200"
cat > "${C9D}/bin/awk" <<'AWK'
#!/usr/bin/env bash
# Simulate partial write failure (1 truncated line + exit 23) when migrating daoan-api.env
if [[ "$*" == *"MAX_UPLOAD_MB="* ]]; then
  echo "APP_ENV=production"
  exit 23
fi
exec /usr/bin/awk "$@"
AWK
chmod +x "${C9D}/bin/awk"
set +e
OUT9D=$(
  PATH="${C9D}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C9D}/opt/daoan-api" \
  WEB_BASE="${C9D}/var/www/daoan-demo" \
  UPLOAD_DIR="${C9D}/var/data/daoan-uploads" \
  ENV_FILE="${C9D}/etc/daoan-api.env" \
  AI_ENV_FILE="${C9D}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C9D}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C9D}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C9D}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C9D}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC9D=$?
set -e
[[ "${RC9D}" -ne 0 ]] || { echo "[FAIL] Case 9d expected non-zero exit on migration write failure"; exit 1; }
grep -q '^DATABASE_URL=postgresql+psycopg://daoan:keep-secret@127.0.0.1:5432/daoan$' "${C9D}/etc/daoan-api.env" || { echo "[FAIL] Case 9d original ENV_FILE lost DATABASE_URL!"; cat "${C9D}/etc/daoan-api.env"; exit 1; }
grep -q '^MAX_UPLOAD_MB=50$' "${C9D}/etc/daoan-api.env" || { echo "[FAIL] Case 9d original ENV_FILE lost MAX_UPLOAD_MB=50!"; cat "${C9D}/etc/daoan-api.env"; exit 1; }
LEFTOVER_9D=$(ls -A "${C9D}/etc" | grep 'daoan-env\.tmp' || true)
[[ -z "${LEFTOVER_9D}" ]] || { echo "[FAIL] Case 9d left temp file behind: ${LEFTOVER_9D}"; exit 1; }
echo "[PASS] Case 9d verified."

echo "=== Case 9e (P1-02 R2): Rollback restore write failure preserves backup and reports error ==="
C9E="${WORK}/case9e"
setup_mock_env "${C9E}" "api_sig_drift" 0 "50" "200"
cat > "${C9E}/bin/cp" <<'CP'
#!/usr/bin/env bash
# Simulate partial copy failure ONLY during rollback restoration from .env.bak
if [[ "$*" == *".env.bak"* && "$*" == *".daoan-env-rb.tmp."* ]]; then
  TARGET="${@: -1}"
  echo "APP_ENV=production" > "${TARGET}"
  exit 1
fi
exec /bin/cp "$@"
CP
chmod +x "${C9E}/bin/cp"
set +e
OUT9E=$(
  PATH="${C9E}/bin:${PATH}" \
  DAOAN_DEPLOY_DRY_TEST=1 \
  DAOAN_DEPLOY_SKIP_PIP=1 \
  APP_DIR="${C9E}/opt/daoan-api" \
  WEB_BASE="${C9E}/var/www/daoan-demo" \
  UPLOAD_DIR="${C9E}/var/data/daoan-uploads" \
  ENV_FILE="${C9E}/etc/daoan-api.env" \
  AI_ENV_FILE="${C9E}/etc/daoan-ai.env" \
  NGINX_SNIPPET="${C9E}/etc/nginx/snippets/daoan-demo.conf" \
  NGINX_SITE="${C9E}/etc/nginx/sites-available/socrates" \
  SYSTEMD_UNIT_PATH="${C9E}/etc/systemd/system/daoan-api.service" \
  TMPDIR="${C9E}/tmp" \
  HEALTH_RETRIES=2 HEALTH_SLEEP=0 \
  bash "${DEPLOY_SCRIPT}" "${REPO_DIR}" 2>&1
)
RC9E=$?
set -e
[[ "${RC9E}" -ne 0 ]] || { echo "[FAIL] Case 9e expected non-zero exit on rollback failure"; exit 1; }
echo "${OUT9E}" | grep -q "\[ROLLBACK\]\[ERROR\] Failed to restore" || { echo "[FAIL] Case 9e missing explicit restore error log"; echo "${OUT9E}"; exit 1; }
# Original ENV_FILE must NOT be truncated (still holds valid migrated file with DATABASE_URL)
grep -q '^DATABASE_URL=postgresql+psycopg://daoan:keep-secret@127.0.0.1:5432/daoan$' "${C9E}/etc/daoan-api.env" || { echo "[FAIL] Case 9e truncated ENV_FILE during failed restore!"; cat "${C9E}/etc/daoan-api.env"; exit 1; }
# Backup MUST be preserved intact on disk when restore fails!
BAK9E=$(ls "${C9E}/tmp"/daoan-api-*.env.bak 2>/dev/null | head -n 1 || true)
[[ -n "${BAK9E}" && -f "${BAK9E}" ]] || { echo "[FAIL] Case 9e deleted original backup despite restore failure!"; ls -la "${C9E}/tmp"; exit 1; }
grep -q '^MAX_UPLOAD_MB=50$' "${BAK9E}" && grep -q '^DATABASE_URL=postgresql+psycopg://daoan:keep-secret@127.0.0.1:5432/daoan$' "${BAK9E}" || { echo "[FAIL] Case 9e preserved backup is incomplete!"; cat "${BAK9E}"; exit 1; }
echo "[PASS] Case 9e verified."
echo "ALL_DEPLOY_ROLLBACK_TESTS_PASSED"
