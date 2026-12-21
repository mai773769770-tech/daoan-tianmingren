# 道安天命人 · 第一阶段全栈部署与运维指南（阿里云 2核2G Ubuntu 24.04）

本文档说明如何将第一阶段前后端打通版本（FastAPI + PostgreSQL + 本地独立上传目录 + 统一前端）安全部署到成都阿里云 2核2G Ubuntu 24.04 服务器（公网 IP 示例 `http://47.109.21.186/daoan/`），**严格保证原服务器 `/` 与 `/api/`（`socrates` 站点）零改动、零影响**。

---

## 1. 架构与资源预算（2核2G 优化）

| 组件 | 路径 / 端口 | 内存预算 | 说明 |
| --- | --- | --- | --- |
| Nginx（现有） | `80/443` | ~25 MB | 静态文件 `/var/www/daoan-demo/current/`（阻断 `/.` 隐藏点文件）；仅转发 `/daoan/api/*` 至 `127.0.0.1:8898`（`client_max_body_size 60m` 覆盖 50MB 附件 + multipart 边界） |
| FastAPI (`daoan-api.service`) | `127.0.0.1:8898` | 150~300 MB (`MemoryMax=450M`) | uvicorn 2 workers，`APP_ENV=production`、`SERVE_STATIC=false`，统一承接认证、六关进度、流式附件上传下载、规范防作弊阅读计时、四方评价、学生管理与异步 DeepSeek 代理/配置 |
| PostgreSQL | `127.0.0.1:5432` | ~200 MB | 低内存配置（`shared_buffers=128MB`、`max_connections=40`、`work_mem=4MB`、`effective_cache_size=384MB`），独立库 `daoan` |
| Swap | `/swapfile` | 2 GB | 自动核验生效大小（不足 1800MB 自动补齐并严格检查 `swapon` 成功），防止 2G 物理内存峰值 OOM |
| 附件存储 | `/var/data/daoan-uploads/` | 磁盘按需 | `LocalDiskStorage` 128KB 流式落盘 + 魔数校验 + UUID 隔离；`StorageBackend` 已预留 `AliyunOssStorage` 骨架以便后续无痛迁 OSS |

---

## 2. 首次生产部署步骤

> 所有脚本均为幂等设计，**不会触碰原站 `/` 与 `/api/` 或已有数据库**。

1. **上传或拉取最新仓库代码到服务器**（例如 `/root/daoan-src`）。
2. **初始化 Swap、Python 运行环境、PostgreSQL、上传目录、生产环境变量与每日全量备份 Cron**：
   ```bash
   sudo bash /root/daoan-src/deploy/aliyun/setup-pg-and-swap.sh
   ```
   - 无论服务器是否已有 PostgreSQL，均会安装 `python3-venv python3-pip openssl rsync curl tar gzip`；
   - 若服务器已有 PostgreSQL，将自动核验连接与参数并仅新建 `daoan` 角色与数据库（不覆盖原站 PG 配置）；
   - 自动生成（或加固补齐）`/etc/daoan-api.env`（强制 `APP_ENV=production`、`DEMO_MODE=false`、`AUTO_SEED=false`、`COOKIE_PATH=/daoan`，并分别用 `openssl rand -hex 32` 生成相互独立的 `APP_JWT_SECRET` 与 `AI_SETTINGS_ENCRYPTION_KEY`，权限 `640 root:daoan-api`）；
   - 自动注册 `/etc/cron.d/daoan-pg-backup`：每日凌晨 03:30 以 `umask 077` 在同批次临时目录 `/var/backups/daoan/.tmp-<ts>/` 中顺序生成 `daoan.dump`、`uploads.tar.gz`、`SHA256SUMS` 与 `manifest.json`，全部校验通过后原子 `mv` 为 `/var/backups/daoan/<ts>`，任一步失败清理临时目录并返回非零退出码；按批次目录保留最近 14 天。
   - **安全提示**：请务必将 `/etc/daoan-api.env`（特别是 `AI_SETTINGS_ENCRYPTION_KEY`）**离线妥善备份**，否则灾备恢复数据库后无法解密库内加密存储的 DeepSeek API Key。
3. **执行全栈发布脚本（前置检查 → 独立版本迁移 → 临时端口预验新后端 → 原子切流 → 校验双站 → 失败必自动回滚）**：
   ```bash
   sudo bash /root/daoan-src/deploy/aliyun/deploy-fullstack.sh /root/daoan-src
   ```
   脚本会自动完成：
   - 前置校验依赖、`/etc/daoan-api.env` 生产双密钥、Nginx `socrates` 站点是否已 `include /etc/nginx/snippets/daoan-demo.conf;`、PostgreSQL 可达及上传目录可写，并采集原站 `socrates` 的 `/`（状态码与内容特征）与 `/api/` 基线；
   - 将新后端部署到独立版本目录 `/opt/daoan-api/releases/<时间戳>`（此时不改动现网 `/opt/daoan-api/current`），单进程执行 `python -m backend.database --migrate` 与 `python -m backend.seed --migrate-only`（生产绝不写入公开演示口令账号）；
   - 将前端静态文件暂存至 `/var/www/daoan-demo/releases/<时间戳>`（暂不切流量）；
   - 先在**独立临时候选端口** `127.0.0.1:18898` 拉起新后端临时进程并验证 `/api/health` 与 `/daoan/api/health`（检查 `db=ok`、`storage=ok`、`rubric=ok`），确认 100% 健康后停止候选进程；
   - 原子切换 `/opt/daoan-api/current` 与 `/var/www/daoan-demo/current` 软链、重启正式 `daoan-api.service`（`SKIP_STARTUP_MIGRATIONS=true`）、更新 Nginx 子路径配置并 `nginx -t && systemctl reload nginx`；
   - 切流后自动校验 `/daoan/`、`/daoan/api/health`、`/daoan/.env` 点文件拦截（403/404）以及原站 `socrates` 的 `/` 与 `/api/` 与切流前基线一致；**任意阶段失败均统一调用 `fail_and_rollback`（无裸 `exit 1` 绕过），自动回滚后端/前端软链、systemd 单元与 Nginx，并复验回滚后服务恢复**。
4. **一次性初始化首位生产教师账号（仅在无任何教职账号时执行）**：
   ```bash
   cd /opt/daoan-api/current
   set -a && source /etc/daoan-api.env && set +a
   sudo -u daoan-api -E /opt/daoan-api/.venv/bin/python -m backend.seed --bootstrap-admin --account T202601 --name 课程管理员
   ```
   - 该命令仅在数据库尚无任何 `teacher`/`industry` 账号时运行，自动生成高强度随机一次性口令输出给运维并标记 `must_change_password=True`；
   - 教师首次登录 `http://<公网IP>/daoan/platform-v2/teacher-login.html` 将被后端强制要求先修改密码（修改后旧会话立即失效），登录页面在生产模式下（`demoMode=false`）自动隐藏一切演示快捷填入按钮。

---

## 3. DeepSeek 配置、密钥回退顺序与双 Worker 同步机制

- **出站安全边界（防 SSRF / 凭证外泄）**：仅允许 `https://` 且域名在 `AI_ALLOWED_HOSTS`（默认 `api.deepseek.com`）内、DNS 解析非私网/环回/保留地址、禁止重定向（`follow_redirects=False`）。测试连通时如更换 `base_url` 必须显式传入新 `api_key`，严禁复用库中旧密钥探测新地址。
- **API Key 回退顺序**：
  1. 校内教师在工作台「DeepSeek 配置」加密保存的数据库密钥（使用独立 `AI_SETTINGS_ENCRYPTION_KEY` 加密，`keySource="database"`）；
  2. 服务端环境文件兜底密钥（`/etc/daoan-ai.env`、`/etc/daoan-api.env` 或进程环境变量 `DEEPSEEK_API_KEY`，`keySource="env"`）；
  3. 未配置（`keySource="none"`，AI 接口返回 HTTP 503，学生端回退离线方法提示）。
- **双 Worker 热刷新一致性**：`AiConfigCache` 每次请求通过轻量查询 `ai_settings.updated_at` 版本号 + 5 秒短 TTL 自动感知变更，确保 uvicorn 2 个 worker 在教师保存、停用或清空 Key 后立即同步生效。

---

## 4. 日常发版、回滚与备份恢复

### 日常发版
```bash
sudo bash /root/daoan-src/deploy/aliyun/deploy-fullstack.sh /root/daoan-src
```

### 快速回滚静态版本
```bash
ls -lt /var/www/daoan-demo/releases/
sudo ln -sfn /var/www/daoan-demo/releases/<上一版本时间戳> /var/www/daoan-demo/current-rollback
sudo mv -Tf /var/www/daoan-demo/current-rollback /var/www/daoan-demo/current
```

### 手动备份与同批次恢复（PostgreSQL + 学生附件 + SHA256 校验）
```bash
# 手动触发一次同批次原子备份（生成 /var/backups/daoan/<ts>/{daoan.dump,uploads.tar.gz,SHA256SUMS,manifest.json}）
sudo /usr/local/bin/daoan-backup.sh
sudo ls -lh /var/backups/daoan/

# 恢复指定批次（先停服务避免写入冲突；由 root shell 校验 SHA256SUMS 并打开 600 权限的 daoan.dump 流式喂给 postgres）
BACKUP_TS="YYYYMMDD-HHMMSS"
sudo systemctl stop daoan-api.service
sudo sh -c "set -e
  cd /var/backups/daoan/${BACKUP_TS}
  sha256sum -c SHA256SUMS
  su -s /bin/sh postgres -c 'pg_restore -d daoan --clean --if-exists --single-transaction' < /var/backups/daoan/${BACKUP_TS}/daoan.dump
  rm -rf /var/data/daoan-uploads.pre-restore
  [ -d /var/data/daoan-uploads ] && mv /var/data/daoan-uploads /var/data/daoan-uploads.pre-restore
  tar -xzf /var/backups/daoan/${BACKUP_TS}/uploads.tar.gz -C /var/data
  chown -R daoan-api:daoan-api /var/data/daoan-uploads
  chmod 750 /var/data/daoan-uploads
"
sudo systemctl start daoan-api.service

# 恢复后一致性核验（服务健康 + 数据库附件记录与磁盘文件数核对）
curl -fsS http://127.0.0.1:8898/daoan/api/health
sudo su - postgres -c "psql -d daoan -c 'SELECT count(*) AS users FROM users; SELECT count(*) AS submissions FROM submissions; SELECT count(*) AS files FROM submission_files;'"
sudo find /var/data/daoan-uploads -type f | wc -l
```

### 后续平滑迁移至阿里云 OSS
修改 `/etc/daoan-api.env` 中的 `STORAGE_BACKEND=oss` 并补充 `ALIYUN_OSS_ENDPOINT` / `ALIYUN_OSS_BUCKET` / `ALIYUN_OSS_PREFIX`（在 `backend/storage.py` 中补齐 `AliyunOssStorage` 的 `oss2` 调用实现即可，无需改动上层路由或数据库表结构）。

---

## 5. 本地开发与联调启动

本地开发模式（默认 `APP_ENV=development`、`DEMO_MODE=true`）会自动初始化演示账号以便试玩；生产环境（`APP_ENV=production`）严禁演示种子与弱密钥。

```bash
# 1. 创建虚拟环境并安装依赖（首次）
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt

# 2. 运行全部自动化测试
backend/.venv/bin/python -m pytest -v backend/tests/test_backend.py
node tests/assessment.mjs
python3 tests/assessment-proxy.py
python3 tests/deepseek-proxy.py

# 3. 启动本地一站式前后端服务（示例端口 8910，不干扰已有预览端口）
backend/.venv/bin/python -m backend.main --host 127.0.0.1 --port 8910
```

启动后访问：
- 导航索引：`http://127.0.0.1:8910/platform-v2/index.html`
- 学生登录：`http://127.0.0.1:8910/platform-v2/student-login.html`
- 教师/行业导师登录：`http://127.0.0.1:8910/platform-v2/teacher-login.html`
