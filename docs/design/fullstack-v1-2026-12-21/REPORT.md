# 第一阶段全栈前后端打通验收报告（2026-12-21）

## 1. 基线与交付概览

- **唯一基线对齐**：已将本子工作树快进合并至 `Bot-Joy/1` `feat/bot-joy-dev`（基线 commit `b876fb9`、`f51a6ac` 完整保留），未执行任何 `git push`，未触碰线上服务器与本机 8903/8905/8906 旧预览端口。
- **后端架构（`backend/`，Python FastAPI + SQLAlchemy 2.x）**：
  - 同时挂载 `/api/*` 与 `/daoan/api/*`（`API_PREFIXES=/api,/daoan/api`），本地根路径与阿里云 `/daoan/` 子路径零改造无缝工作，绝不触碰原站 `/` 与 `/api/`。
  - PostgreSQL 原生 JSONB 模型（8 张表：`users`、`chapter_progress`、`submissions`、`submission_files`、`reading_records`、`assessments`、`ai_settings`、`ai_audit_logs`），本地无 PostgreSQL 时可自动以 SQLite 兜底单测与开发预览。
  - 可插拔文件存储抽象 `StorageBackend`：默认 `LocalDiskStorage`（生产 `/var/data/daoan-uploads/`，UUID 安全隔离路径，单文件上限 50MB、扩展名校验、SHA256 记录、角色鉴权下载），并预留 `AliyunOssStorage` 骨架。
  - 完整收编 DeepSeek 代理（`/api/ai/status`、`/api/ai/invoke`、`/api/ai/evaluate`）：保留请求标记与服务端 `chapter_progress` 双重打坐/门槛 403 硬拦截、审计日志留痕、固定量表与门槛/卷四阅读权威重算，失败绝不写入模拟分。
  - 严格无班级权限隔离：教师与行业导师均查看全体选课学生；教师仅评「教师评价（30%）」且拥有学生管理与 DeepSeek 配置权限；行业导师仅评「行业评价（15%）」且访问学生管理/DeepSeek 配置严格返回 403；学生自评（15%）提交即锁定。
- **前端全面打通（`platform-v2/`）**：
  - 新增统一轻量客户端 `platform-v2/api-client.js`（自动识别 `/daoan/api` 与 `/api`）。
  - `student-login.html` 升级为「学号 + 姓名 + 密码」三项一致登录 + 首次登录改密面板；`student.html`「设置 → 身份信息」新增随时修改密码与云端座右铭同步。
  - 六关进度、卷四 `JTG B05—2015` 规范防倒退阅读计时、附件真实上传/下载、四方评价工作台与四维个人画像全部对接真实后端 API。
  - `teacher-login.html` & `teacher.html` & `teacher-submissions.js` 去掉一切班级隔离，新增校内教师专属「学生账号管理」（单条添加、CSV/文本批量导入、自动初始密码规则、一键重置密码）与宣纸素雅风格「DeepSeek 配置」页（加密落盘、脱敏打码、留空不覆盖、测试连通、热刷新与环境变量兜底）。
- **成都 2核2G Ubuntu 24.04 生产部署包（`deploy/aliyun/` + `docs/fullstack-deployment.md`）**：
  - `nginx-subpath.conf`、`daoan-api.service`、`daoan-api.env.example`、`setup-pg-and-swap.sh`（自动复用或低内存安装 PG + 2G swap + 每日 `pg_dump` 14 天留存 cron）、`deploy-fullstack.sh`。

---

## 2. 自动化测试结果

| 测试套件 | 命令 | 结果 |
| --- | --- | --- |
| 新量表与本地存储契约 | `node tests/assessment.mjs` | **PASS**（全部断言通过） |
| 评估规则与门槛/卷四重算 | `python3 tests/assessment-proxy.py` | **PASS**（6/6） |
| 原 DeepSeek 代理契约 | `python3 tests/deepseek-proxy.py` | **PASS**（6 passed, 1 Windows-only skipped） |
| 第一阶段全栈后端测试 | `backend/.venv/bin/python -m pytest -v backend/tests/test_backend.py` | **PASS**（7/7 全覆盖：三角色鉴权与 403、HTTP/HTTPS Cookie 自适应、批量导入与重置密码、无班级过滤、六关进度与卷四防倒退阅读、文件上传与鉴权下载、40/30/15/15 算例一致性、DeepSeek 加密存储/脱敏/热刷新/兜底、AI 门锁与打坐 403 硬拦截） |

---

## 3. Orca 内置浏览器真机 E2E 闭环验收（`http://127.0.0.1:8910`）

1. **学生端闭环**：
   - `student-login.html` 使用「学号 `2023080412` + 姓名 `陆青川` + 密码 `080412`」成功登录，进入六境主页（[01](screenshots/01-student-login-desktop.png)、[02](screenshots/02-student-home-desktop.png)）。
   - 进入卷四《把脉通衢》，通过 5 题门槛资质测试，填写路口选点、国家标准、隐患与机理分析、整改处方，上传真实 PDF 文件 `daoan-ch4-report.pdf` 并正式呈卷（[03](screenshots/03-student-ch4-submitted.png)）。
   - 进入「修养 → 四方评价与画像」，完成 5 项作品自评与反思并提交锁定（自评 100.0 · 5/5项，[04](screenshots/04-student-self-eval-locked.png)）。
   - **跨端持久化验证**：彻底清空浏览器 `localStorage` 并删除 IndexedDB `daoan-coursework-v1` 后重新登录，卷四呈卷记录与已锁定自评 100% 从后端数据库恢复。
2. **校内教师端闭环**：
   - `teacher-login.html` 使用 `T202601`（陈明远）登录，工作台展示全部选课学生无班级隔离，卷四实时呈卷进度 1/6 人（[05](screenshots/05-teacher-login-desktop.png)、[06](screenshots/06-teacher-overview-desktop.png)）。
   - 「学生账号管理」批量导入新学生 `2026099901,林清禾`，自动生成初始密码 `099901`，名册实时增至 7 人（[07](screenshots/07-teacher-students-import.png)）。
   - 「学生成果」查看到陆青川卷四呈卷及附件 `daoan-ch4-report.pdf`（含 SHA256 与鉴权下载入口，[08](screenshots/08-teacher-submissions-detail.png)）。
   - 「待评与评分」提交教师席位 5 项评分（教师评分 90.0 · 5/5项，[09](screenshots/09-teacher-eval-ch4.png)）。
   - 「DeepSeek 配置」保存临时测试密钥后前端仅展示脱敏打码 `sk-****7981` 与「数据库加密存储（生效中）」，无明文回传；验收后已清空临时测试密钥（[10](screenshots/10-teacher-deepseek-settings.png)）。
3. **新导入学生首次登录改密闭环**：
   - 使用新导入学生 `2026099901 / 林清禾 / 099901` 登录，自动弹出首次改密面板（[11](screenshots/11-student-first-login-pwd.png)），成功修改为新密码并进入学生端主页。
4. **行业导师端与多方画像同步闭环**：
   - 使用 `E202608`（周正衡）登录，左侧侧栏自动隐藏「系统管理（学生账号管理 / DeepSeek 配置）」，直接请求 `/api/settings/ai` 后端严格返回 HTTP 403；学生下拉框可见全部 7 名学生（含新导入的林清禾）。
   - 在卷四提交行业席位 5 项评分（行业评分 80.0 · 5/5项），验证教师评分 `90.0` 与学生自评 `100.0` 完全保留互不覆盖（[12](screenshots/12-industry-eval-ch4.png)、[13](screenshots/13-industry-student-portrait.png)）。
   - 切回学生端 `陆青川` 查看「四方评价与画像」，页面即时同步服务端最新计算结果：教师 90.0、行业 80.0、自评 100.0、AI 待评（[14](screenshots/14-student-synced-portrait.png)）。

---

## 4. 三视口响应式、控制台与密钥安全检查

- **三视口零横向溢出**：在 `1440×900`、`1024×768`、`390×844`（mobile）下检查 `student-login.html`、`student.html`、`teacher-login.html`、`teacher.html` 共 12 组页面视口组合，全部满足 `scrollWidth <= innerWidth`（`overflow: false`），移动端截图见 [15](screenshots/15-mobile-student-eval.png)、[16](screenshots/16-mobile-teacher-ai.png)。
- **控制台错误**：Orca 内置浏览器 `console` 捕获 **0 JS 报错**。
- **全仓密钥扫描**：全仓库扫描真实 `sk-` 密钥 **0 命中**（仅测试代码/占位提示中存在非真实占位符）。
- **目视复核微调**：复核截图时发现两处文案/显隐细节（`student-login.html` 首次改密态隐藏旧已登录条、`assessment-ui.js` 学生端下拉标签改为「个人成果版本」、`student-login.html` 末尾残留 `\r\n` 文本），均已即时修复并复测通过。

---

## 5. 本地试玩说明（端口 `127.0.0.1:8910`）

- 导航总入口：`http://127.0.0.1:8910/platform-v2/index.html`
- 学生登录：`http://127.0.0.1:8910/platform-v2/student-login.html`（测试账号：`2023080412` / `陆青川` / `080412`）
- 教师与行业导师登录：`http://127.0.0.1:8910/platform-v2/teacher-login.html`（校内教师 `T202601` / `shuyuan2026`；行业导师 `E202608` / `shuyuan2026`）
