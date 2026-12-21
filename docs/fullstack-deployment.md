# 道安天命人 · 第一阶段全栈部署与运维指南（阿里云 2核2G Ubuntu 24.04）

本文档说明如何将第一阶段前后端打通版本（FastAPI + PostgreSQL + 本地独立上传目录 + 统一前端）安全部署到成都阿里云 2核2G Ubuntu 24.04 服务器（公网 IP 示例 `http://47.109.21.186/daoan/`），**严格保证原服务器 `/` 与 `/api/`（`socrates` 站点）零改动、零影响**。

---

## 1. 架构与资源预算（2核2G 优化）

| 组件 | 路径 / 端口 | 内存预算 | 说明 |
| --- | --- | --- | --- |
| Nginx（现有） | `80/443` | ~25 MB | 静态文件 `/var/www/daoan-demo/current/`；仅转发 `/daoan/api/*` 至 `127.0.0.1:8898`（`client_max_body_size 50m`） |
| FastAPI (`daoan-api.service`) | `127.0.0.1:8898` | 150~300 MB (`MemoryMax=450M`) | uvicorn 2 workers，`SERVE_STATIC=false`，统一承接认证、六关进度、附件上传下载、规范阅读、四方评价、学生管理与 DeepSeek 代理/配置 |
| PostgreSQL | `127.0.0.1:5432` | ~200 MB | 低内存配置（`shared_buffers=128MB`、`max_connections=40`、`work_mem=4MB`、`effective_cache_size=384MB`），独立库 `daoan` |
| Swap | `/swapfile` | 2 GB | 自动检测并补齐，防止 2G 物理内存峰值 OOM |
| 附件存储 | `/var/data/daoan-uploads/` | 磁盘按需 | `LocalDiskStorage` UUID 隔离落盘；`StorageBackend` 已预留 `AliyunOssStorage` 骨架以便后续无痛迁 OSS |

---

## 2. 首次部署步骤

> 所有脚本均为幂等设计，**不会触碰原站 `/` 与 `/api/` 或已有数据库**。

1. **上传或拉取最新仓库代码到服务器**（例如 `/root/daoan-src`）。
2. **初始化 Swap、PostgreSQL、上传目录、环境变量与每日备份 Cron**：
   ```bash
   sudo bash /root/daoan-src/deploy/aliyun/setup-pg-and-swap.sh
   ```
   - 若服务器已有 PostgreSQL，将自动复用并仅新建 `daoan` 角色与数据库；
   - 自动生成 `/etc/daoan-api.env`（含随机数据库密码与 `APP_SECRET_KEY`，权限 `640 root:daoan-api`）；
   - 自动注册 `/etc/cron.d/daoan-pg-backup`：每日凌晨 03:30 执行 `pg_dump -Fc daoan` 至 `/var/backups/daoan-pg/`，自动保留 14 天。
3. **检查原 DeepSeek 环境文件（可选兜底）**：
   - 若服务器上已有 `/etc/daoan-ai.env`（含 `DEEPSEEK_API_KEY=...`），请确认权限允许 `daoan-api` 组读取，或部署后直接由校内教师登录工作台 →「DeepSeek 配置」加密写入数据库（写入后自动优先使用数据库配置并即时热刷新）。
4. **执行全栈发布脚本**：
   ```bash
   sudo bash /root/daoan-src/deploy/aliyun/deploy-fullstack.sh /root/daoan-src
   ```
   脚本会自动完成：
   - 同步 `backend/` 至 `/opt/daoan-api/` 并建立 Python 虚拟环境；
   - 执行 `python -m backend.seed` 幂等建表与初始化默认账号；
   - 发布前端静态文件至 `/var/www/daoan-demo/releases/<时间戳>` 并原子切换 `current`；
   - 停用旧的 `daoan-ai.service`，启用并启动 `daoan-api.service` 接管 `127.0.0.1:8898`；
   - 更新 `/etc/nginx/snippets/daoan-demo.conf` 并执行 `nginx -t && systemctl reload nginx`；
   - 自动验收 `http://127.0.0.1/daoan/api/health`。

---

## 3. 预置账号与生产改密清单

首次运行 `backend.seed` 会幂等预置以下测试/初始化账号（**生产上线后请立即修改默认口令**）：

| 角色 | 账号 | 姓名 | 默认初始口令 | 说明 |
| --- | --- | --- | --- | --- |
| 校内任课教师 (`teacher`) | `T202601` | 陈明远 | `shuyuan2026` | 全部学生视角、教师评分席位、学生名单管理、DeepSeek 配置 |
| 行业导师 (`industry`) | `E202608` | 周正衡 | `shuyuan2026` | 全部学生视角、行业评分席位（无学生管理与 DeepSeek 配置权限） |
| 演示学生 (`student`) | `2023080412` | 陆青川 | `080412` | 学号 + 姓名 + 密码三项核验登录 |
| 演示学生 (`student`) | `2023080403` | 沈知微 | `080403` | 首次登录将触发强制/建议改密提示 |

- **批量导入学生默认密码规则**：学号后 6 位（不足 6 位在左侧补 `0`，例如 `S009` → `00S009`），首次登录提示修改密码；校内教师可随时一键重置。
- **修改教师/行业导师默认口令**：登录后调用 `POST /daoan/api/auth/change-password`，或在服务器使用 `/opt/daoan-api/.venv/bin/python` 更新 `users.password_hash`。
- **HTTP 与 HTTPS Cookie 自适应**：`/etc/daoan-api.env` 中 `COOKIE_SECURE=auto` 默认按请求协议（含 `X-Forwarded-Proto`）自适应，确保公网纯 HTTP IP 访问与未来切换 HTTPS 均可正常登录。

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

### 手动备份与恢复 PostgreSQL
```bash
# 手动触发一次备份
sudo /usr/local/bin/daoan-pg-backup.sh
ls -lh /var/backups/daoan-pg/

# 恢复指定备份（先停服务避免写入冲突）
sudo systemctl stop daoan-api.service
sudo su - postgres -c "pg_restore --clean --if-exists -d daoan /var/backups/daoan-pg/daoan-YYYYMMDD-HHMMSS.dump"
sudo systemctl start daoan-api.service
```

### 后续平滑迁移至阿里云 OSS
修改 `/etc/daoan-api.env` 中的 `STORAGE_BACKEND=oss` 并补充 `ALIYUN_OSS_ENDPOINT` / `ALIYUN_OSS_BUCKET` / `ALIYUN_OSS_PREFIX`（在 `backend/storage.py` 中补齐 `AliyunOssStorage` 的 `oss2` 调用实现即可，无需改动上层路由或数据库表结构）。

---

## 5. 本地开发与联调启动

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
