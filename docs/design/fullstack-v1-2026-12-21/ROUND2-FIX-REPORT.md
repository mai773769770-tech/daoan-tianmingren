# 道安天命人第一阶段全栈 · 二轮盲审 7 项 P0 + P1 收口报告

- **分支**：`mai773769770-tech/feat-phase1-fe-be`
- **基线提交**：`92ec348`
- **代码修复提交 SHA**：`e2561ff`
- **本地常驻验证服务**：`http://127.0.0.1:8910`（运行于 `--keep-open` 独立 Orca 终端 `daoan-api-8910`，不随 worker 退出掉线；未触碰 8903/8905/8906；未执行 `git push`）

---

## 一、7 项二轮残留 P0 逐条修复与自验结果

| 编号 | 盲审缺口 | 精确修改位置 | 自验方式与实测结果 | 状态 |
| --- | --- | --- | --- | --- |
| **P0-1** | 卷三清缓存重登附件预览与下载恢复（原 `normalizeFileRecord` 丢失 `serverId`/`downloadUrl`/`sha256`/`mimeType`）；卷五云端图证缺下载原件钮 | `platform-v2/ch3-zhixing/play.js`、`platform-v2/ch3-zhixing/index.html`、`platform-v2/ch3-zhixing.js`、`platform-v2/ch5-jianwang/excel.js`、`platform-v2/ch5-jianwang/index.html`、`platform-v2/submission-store.js` | ① `pytest`：`test_r2_p0_1_ch3_normalize_preserves_cloud_metadata` **PASS**；② **Orca 真实 Chromium 端到端实测**：学生 `2026990603` 过卷三门槛 → 上传 1 张真实 64×64 PNG（4,927 B）+ 1 份真实 PDF（211 B）→ 落印呈卷 → **清空 `localStorage`/`sessionStorage`/`IndexedDB` 并登出整页重载重登** → 回顾长卷（`scene-end`）展示 2 份文件，PNG 图片通过 `DaoanApi.fetchBlob` 渲染为 `blob:` ObjectURL（`hasLocalDataUrl=false`、`complete=true`、`naturalWidth=64 > 0`），放大灯箱 `naturalWidth=64` 且含「下载原件」，2 份文件「下载原件」按钮均可见可点击，鉴权下载字节数与 SHA-256（PNG `b9f55d6c...`、PDF `ade4ac09...`）与原件 **100% 一致**；卷五 `excel.js` 已补显式 `data-act="excelDownload"`「下载原件」按钮；控制台 **0 JS 报错**。 | **PASS** |
| **P0-2** | 卷四阅读计时高频刷分（原 `+2s` 容差）& 缺阅读记录被合成 `serverVerified: true, 0s` 误判 0 分 | `backend/models.py`、`backend/database.py`、`backend/routers/progress.py`、`backend/routers/submissions.py`、`backend/routers/ai.py`、`backend/assessment_engine.py`、`platform-v2/ch4-bamai.js` | ① `ReadingRecord` 新增 `recent_heartbeat_ids`（保留最近 100 条去重），移除固定 `+2s` 累加容差，强制单次增量 `<= min(delta, floor(now - last_heartbeat_at), 30)` 且累计总时长严格受 `floor(now - started_at)` 上限约束；② `_serialize_reading(None)` 标记 `recorded: false, serverVerified: false`；`submissions.py` 在无 `reading_records` 行时显式封存 `readStandard: None`；`ai.py` 与 `assessment_engine.py` 对 `None` 及历史无权威快照均返回 `score: None`（待评），有记录且 `<300s` 或未确认返回 `0`，确认且 `>=300s` 返回 `2`；③ `ch4-bamai.js` 修正页面提示区分「未满5分钟不计该项2分 / 无阅读记录时保持待评」；④ `pytest`：`test_r2_p0_2_ch4_reading_spam_defense_and_missing_record_is_null`（15 次连续快速心跳防刷 + 历史 `heartbeat_id` 去重 + 缺记录 `c4-07=None`）**PASS**；真实浏览器卷四页面渲染核对 **PASS**。 | **PASS** |
| **P0-3** | 部署脚本裸 `exit 1` 不触发 `ERR` trap 导致不回滚 & 原地先重启影响现网流量 | `deploy/aliyun/deploy-fullstack.sh`、`deploy/aliyun/daoan-api.service`、`tests/test_deploy_rollback.sh` | ① 移除 trap 后所有裸 `exit 1`，统一收口至 `fail_and_rollback "<reason>"` 并绑定 `ERR` trap；② 新后端发布至独立 `/opt/daoan-api/releases/<ts>`，切流前先采集原站 `socrates` 的 `/`（状态码与内容哈希）与 `/api/` 基线，再于独立临时候选端口 `127.0.0.1:18898` 跑通 `/api/health` + `/daoan/api/health`（检查 `db`/`storage`/`rubric` 全 `ok`），通过后再停候选进程、原子切换后端/前端 `current` 软链并重启 `daoan-api.service` 与 reload Nginx，切流后自动核验双站，异常立即完整回滚并复验服务恢复；③ `bash -n` 与独立模拟测试 `bash tests/test_deploy_rollback.sh`（Case 1 候选探针失败不触碰现网 + Case 2 切流后原站 502 自动恢复前后端软链/Nginx/systemd 并复验健康）**100% PASS**。 | **PASS** |
| **P0-4** | 备份缺少同批次目录与 manifest 校验 & 恢复命令存在 `600` 权限读取问题 | `deploy/aliyun/setup-pg-and-swap.sh`、`docs/fullstack-deployment.md` | ① `/usr/local/bin/daoan-backup.sh`（`umask 077`）在 `/var/backups/daoan/.tmp-<ts>/` 同批生成 `daoan.dump`、`uploads.tar.gz`、`SHA256SUMS`、`manifest.json`（含批次时间、字节数与 sha256），`sha256sum -c` 通过后原子 `mv` 至 `/var/backups/daoan/<ts>`，任一步失败清理临时目录并返回非零，按批次目录保留 14 天；② `docs/fullstack-deployment.md` 改为由 `root` shell 校验 `SHA256SUMS` 并打开 `600` 权限的 `daoan.dump` 管道喂给 `su -s /bin/sh postgres -c 'pg_restore -d daoan --clean --if-exists'`，配套同批 `uploads.tar.gz` 恢复与一致性核验命令；③ `bash -n` 与 `tests/test_deploy_rollback.sh` Case 3 **PASS**。 | **PASS** |
| **P0-5** | 通用 `PUT /progress` 未彻底剥离打坐字段、`/meditation/complete` 缺前置校验、呈卷可被客户端覆盖门槛证据 | `backend/routers/progress.py`、`backend/routers/submissions.py`、`backend/routers/ai.py` | ① `PUT /progress/{chapter_id}` 彻底剥离/忽略客户端写入的静思与门槛权威字段（`meditationActive`/`noAiActive`/`sitDone`/`started`/`sealed`/`gatePassed`/`serverVerified` 等）；② `/meditation/complete` 强校验 `meditation_active == True` 并使用原子条件 `UPDATE`（否则返回 `409 MEDITATION_NOT_ACTIVE`）；③ `submissions.py` 呈卷封存门槛证据严格取自服务端 `chapter_progress` 权威列，未过服务端核验时直接剥离客户端伪造的 `qualification`/`gate`；④ `pytest`：`test_r2_p0_5_meditation_and_gate_strict_state_machine` **PASS**。 | **PASS** |
| **P0-6** | DeepSeek 环境兜底 Key 未与默认地址强绑定 & 换址/密钥轮换解密失败边界 | `backend/config.py`、`backend/security.py`、`backend/ai_service.py`、`backend/routers/ai_settings.py`、`backend/routers/ai.py`、`platform-v2/teacher.html` | ① 环境兜底 Key 严格绑定 `DEEPSEEK_ENV_BASE_URL`（默认 `https://api.deepseek.com`），数据库切换至其他白名单地址但未配库内 Key 时返回 `keyStatus: "env_key_url_mismatch"` 并拒绝发送环境 Key；② `PUT /settings/ai` 换址时若未提供新 Key 或同时 `clear_api_key=true`，一律 `400 KEY_REQUIRED_FOR_NEW_URL` 强制成对更新；③ 库内旧密文因密钥轮换解密失败时返回 `keyStatus: "decrypt_failed_reenter_required"` 并在教师端明确告警，绝不静默回退环境 Key；④ `pytest`：`test_r2_p0_6_deepseek_url_credential_binding_and_decrypt_failure` **PASS**。 | **PASS** |
| **P0-7** | 已存在 `/etc/daoan-api.env` 未强制加固 `APP_ENV=production`；生产学生初始密码可预测；`token_version` 非 SQL 原子递增 | `deploy/aliyun/setup-pg-and-swap.sh`、`backend/security.py`、`backend/routers/students_admin.py`、`backend/routers/auth.py` | ① `setup-pg-and-swap.sh` 对已存在的 `/etc/daoan-api.env` 显式检查并强制补齐 `APP_ENV=production`、`DEMO_MODE=false`、`AUTO_SEED=false`、`COOKIE_PATH=/daoan` 与 >=32 位强随机 `APP_JWT_SECRET`/`AI_SETTINGS_ENCRYPTION_KEY`；② `APP_ENV=production` 下新增/批量导入/重置学生未指定密码时生成 10 位安全随机一次性口令（含大小写字母与数字）并在回执中一次性返回（开发/demo 模式保持便捷规则）；③ 改密、重置密码、停用账号全部改为 SQL 原子 `UPDATE users SET ..., token_version = token_version + 1`；④ `pytest`：`test_r2_p0_7_and_p1_prod_random_pwd_atomic_tv_idempotency_cookie_path_and_ip` **PASS**。 | **PASS** |

---

## 二、关键 P1 / P2 收口项自验

1. **AI 上游与文件写盘不阻塞事件循环 + 上游响应上限 + 超时 + 排队上限 + DB 失败清孤立文件**：
   - `backend/ai_service.py`：`validate_upstream_base_url_async` 经 `asyncio.to_thread` 执行 DNS 校验；上游请求采用流式读取并限 `MAX_UPSTREAM_RESPONSE_BYTES = 1 MiB`、外层 `asyncio.wait_for` 总截止超时与有界并发排队上限（满队快速返回 `503 AI_BUSY`）。
   - `backend/storage.py` & `backend/routers/files.py`：`LocalDiskStorage.put_stream` 磁盘写盘/重命名放入 `asyncio.to_thread`；DB `commit()` 失败时自动删除已落盘孤立文件（`pytest` 实测零残留）。
2. **草稿串行 + 呈卷幂等键 + 附件条件绑定**：
   - `platform-v2/submission-store.js`：按章节使用串行写链 `chapterWriteChains` 与单调序号 `chapterWriteSeq`，仅在已确认序号匹配最新队列时清理 `pendingPayloads`；正式呈卷附带持久化 `idempotency_key`。
   - `backend/models.py`、`backend/database.py`、`backend/routers/submissions.py`、`backend/routers/files.py`：支持 `(user_id, chapter_id, idempotency_key)` 幂等重放；附件绑定与删除采用条件 SQL `WHERE submission_id IS NULL` 防并发竞态（`pytest` 实测 PASS）。
3. **Cookie 作用域 + 登录限速可信代理 + 独立迁移入口**：
   - `backend/config.py` & `backend/deps.py` & `deploy/aliyun/daoan-api.env.example`：支持 `COOKIE_PATH`（阿里云 `/daoan/` 模板设为 `/daoan` 避免与 `socrates` 互串）。
   - `backend/routers/auth.py`：登录限速优先读直连 `request.client.host`，仅当直连来自 `127.0.0.1`/`::1` 时才采信 `X-Real-IP`（`pytest` 验证伪造头无法绕过限速）。
   - `backend/database.py` & `backend/main.py` & `deploy/aliyun/daoan-api.service`：抽离 `run_migrations()` 与 `python -m backend.database --migrate` 供部署脚本单进程先跑完，正式多 worker 启用 `SKIP_STARTUP_MIGRATIONS=true`。
4. **P2 文案统一**：`platform-v2/ch1-guanlan/play.js`（第 3746、4262 行）石印无障碍标签与导出标题统一为「呈卷反思」。

---

## 三、全量自动化测试与在线验证汇总

- `backend/.venv/bin/python -m pytest -v backend/tests/test_backend.py`：**16 passed, 0 failed**
- `bash tests/test_deploy_rollback.sh`：**Case 1 / Case 2 / Case 3 全部 PASS**
- `python3 tests/assessment-proxy.py`：**6 passed, 0 failed**
- `python3 tests/deepseek-proxy.py`：**7 ran, OK (1 live-key skipped)**
- `curl -fsS http://127.0.0.1:8910/api/health`：**HTTP 200**（`{"ok":true,"checks":{"db":"ok","storage":"ok","rubric":"ok"}}`）
- Orca 真实 Chromium 卷三清缓存重登实测：**图片 `naturalWidth=64 > 0` + 2 份原件下载 SHA-256 100% 匹配 + 0 JS 报错 + 0 密钥泄漏**
