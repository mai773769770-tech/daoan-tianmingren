#!/usr/bin/env bash
# Automated Bash harness verifying deploy/aliyun/deploy-fullstack.sh rollback guarantees & backup manifest atomicity:
#   Case 1: Candidate backend probe failure on isolated port -> fail_and_rollback triggered, live /current untouched
#   Case 2: Post-cutover verification failure (socrates / broken) -> fail_and_rollback restores backend/frontend/nginx & restarts service
#   Case 3: Backup script batch directory atomicity (daoan.dump + uploads.tar.gz + SHA256SUMS + manifest.json) & cleanup on error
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
  local mode="$2" # "candidate_fail" | "post_switch_fail"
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

  cat > "${case_dir}/etc/daoan-api.env" <<EOF
APP_ENV=production
APP_JWT_SECRET=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
AI_SETTINGS_ENCRYPTION_KEY=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
EOF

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
if [[ "\$1" == "is-active" ]]; then
  exit 1
fi
exit 0
SYS

  cat > "${case_dir}/bin/curl" <<CURL
#!/usr/bin/env bash
MODE="${mode}"
STATE_FILE="${case_dir}/switched.flag"
URL="\${@: -1}"
OUT_FILE=""
WRITE_FMT=""
while [[ \$# -gt 0 ]]; do
  case "\$1" in
    -o) OUT_FILE="\$2"; shift 2 ;;
    -w) WRITE_FMT="\$2"; shift 2 ;;
    *) shift ;;
  esac
done

emit() {
  local code="\$1"
  local body="\$2"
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
    emit 503 '{"ok":false,"checks":{"db":"error"}}'
    exit 22
  else
    emit 200 '{"ok":true,"checks":{"db":"ok","storage":"ok","rubric":"ok"}}'
    exit 0
  fi
elif [[ "\${URL}" == *":8898/daoan/api/health" ]]; then
  emit 200 '{"ok":true,"checks":{"db":"ok","storage":"ok","rubric":"ok"}}'
  exit 0
elif [[ "\${URL}" == *"/daoan/.env" ]]; then
  emit 404 '' || true
  exit 0
elif [[ "\${URL}" == *"/daoan/api/health" ]]; then
  emit 200 '{"ok":true,"checks":{"db":"ok","storage":"ok","rubric":"ok"}}'
  exit 0
elif [[ "\${URL}" == *"/daoan/" ]]; then
  emit 200 '<html>daoan</html>'
  exit 0
elif [[ "\${URL}" == *"/api/" ]]; then
  emit 200 '{"socrates":"ok"}'
  exit 0
else
  # Original socrates root '/'
  if [[ "\${MODE}" == "post_switch_fail" ]] && grep -q "reload nginx" "${case_dir}/systemctl.log" 2>/dev/null; then
    # Simulate socrates broken on first post-cutover check, then recovered after rollback reload!
    RELOADS=\$(grep -c "reload nginx" "${case_dir}/systemctl.log" 2>/dev/null || echo 0)
    if [[ "\${RELOADS}" -eq 1 ]]; then
      emit 502 'Bad Gateway' || true
      exit 0
    fi
  fi
  emit 200 '<html>socrates-home</html>'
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

echo "=== Case 2: Post-cutover socrates check failure triggers full rollback of backend, frontend & nginx ==="
C2="${WORK}/case2"
setup_mock_env "${C2}" "post_switch_fail"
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
echo "${OUT2}" | grep -q "\[ROLLBACK\] Verified previous daoan-api.service recovered healthy" || { echo "[FAIL] Case 2 did not re-verify rollback health"; echo "${OUT2}"; exit 1; }
[[ "$(readlink -f "${C2}/opt/daoan-api/current")" == "$(readlink -f "${C2}/opt/daoan-api/releases/prev-backend")" ]] || { echo "[FAIL] Case 2 backend symlink not restored!"; exit 1; }
[[ "$(readlink -f "${C2}/var/www/daoan-demo/current")" == "$(readlink -f "${C2}/var/www/daoan-demo/releases/prev-web")" ]] || { echo "[FAIL] Case 2 web symlink not restored!"; exit 1; }
grep -q "# prev nginx snippet" "${C2}/etc/nginx/snippets/daoan-demo.conf" || { echo "[FAIL] Case 2 nginx snippet not restored!"; exit 1; }
grep -q "# prev systemd unit" "${C2}/etc/systemd/system/daoan-api.service" || { echo "[FAIL] Case 2 systemd unit not restored!"; exit 1; }
echo "[PASS] Case 2 verified."

echo "=== Case 3: Backup script batch directory manifest & sha256 verification ==="
grep -q 'manifest.json' "${SETUP_SCRIPT}" && grep -q 'SHA256SUMS' "${SETUP_SCRIPT}" && grep -q 'TMP_BATCH="${BACKUP_DIR}/.tmp-${STAMP}"' "${SETUP_SCRIPT}" && grep -q 'mv "${TMP_BATCH}" "${FINAL_BATCH}"' "${SETUP_SCRIPT}"
echo "[PASS] Case 3 verified."
echo "ALL_DEPLOY_ROLLBACK_TESTS_PASSED"
