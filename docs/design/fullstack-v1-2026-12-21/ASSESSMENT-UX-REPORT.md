# 四项体验与功能修复验收报告（Fake-IP / 自动 AI 评分 / 三层评分工作台 / 全六章自评提醒）

> 验收日期：2026-12-22
> 测试隔离端口：`127.0.0.1:8911`（独立临时 SQLite，测毕已关闭并清理；未干扰 `8903/8905/8906/8910`）
> 分支：`mai773769770-tech/feat-phase1-fe-be`

---

## 一、四项修复摘要

### 1. 本机代理 Fake-IP（`198.18.0.0/15`）精准放行，不削弱生产 SSRF 防线
- **改动文件**：`backend/config.py`、`backend/ai_service.py`、`backend/routers/ai_settings.py`、`backend/routers/ai.py`、`backend/tests/test_backend.py`
- **安全边界**：
  - 维持强制 `https://`、禁止 userinfo、禁止原始 IP 直连、严格命中白名单主机（默认 `api.deepseek.com` / `AI_ALLOWED_HOSTS`）、禁止 HTTP 重定向；
  - 始终硬拦截真实危险私网/环回/链路本地/云元数据/CGNAT/IPv6 ULA 网段（`127.0.0.0/8`、`10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`、`169.254.0.0/16`、`0.0.0.0/8`、`100.64.0.0/10`、`::1`、`fc00::/7`、`fe80::/10`）；
  - 仅在非生产环境（`APP_ENV != "production"`）或显式配置 `ALLOW_PROXY_FAKE_IP=true` 且目标域名在受信白名单内时，放行 RFC 2544 代理虚拟网段 `198.18.0.0/15`；生产环境默认仍拒绝 `198.18.0.0/15`；
  - `httpx.AsyncClient` 在非生产模式默认 `trust_env=True`（生产默认 `trust_env=False`，除非显式配置代理或 `AI_TRUST_ENV=true`）。
- **本机实测**：本机 DNS 解析 `api.deepseek.com` 返回 `198.18.0.211`；教师端「DeepSeek 配置」点击「保存配置并热刷新」返回 `200 OK`（「DeepSeek 配置已加密保存并即时生效。」），无误报 SSRF。

### 2. 呈卷自动触发后台 AI 循证评价 + 清晰状态引导
- **改动文件**：`backend/models.py`、`backend/database.py`、`backend/routers/submissions.py`、`backend/routers/ai.py`、`backend/routers/assessments.py`、`platform-v2/assessment-store.js`、`platform-v2/assessment-ui.js`
- **实现机制**：
  - 学生调用 `POST /api/submissions` 成功落库后，若 DeepSeek 已配置且启用，立即通过 FastAPI `BackgroundTasks` 后台执行权威循证评价（复用服务端同一套 `assessment_engine.py` + `ai_service.py`，门槛题与卷四规范阅读仍由服务端权威重算），成功后写入 `assessments` 表 `ai` 席位并实时更新总评与四维画像；
  - 若 DeepSeek 未配置、被暂停或上游失败，绝不阻塞学生呈卷，也不写入任何假分，仅在 `submissions.ai_eval_status` / `ai_eval_message` 记录清晰状态（`unconfigured` / `disabled` / `failed` / `queued` / `running` / `completed`）；
  - 教师端「待评与评分 → AI 评分」页签顶部显著展示状态引导：未配置 Key 时显示「尚未配置 DeepSeek API Key，因此 AI 评分暂为待评」+ 校内教师直达按钮「前往 DeepSeek 配置 →」（行业导师仅见说明）；已配置但尚未出分时展示高亮主按钮「立即执行 AI 循证评价」（支持展开补充文字摘录后重评）。

### 3. 共享四方评分工作台三层视觉层级重构
- **改动文件**：`platform-v2/assessment-ui.js`、`platform-v2/assessment.css`、`platform-v2/student.html`、`platform-v2/teacher.html`
- **三层结构（学生端暗漆金墨 + 教师/行业端宣纸素雅全局统一）**：
  1. **第一层 · 顶部聚焦导航栏**：移除重复大标题与冗余权重条，合并学生/成果版本选择与刷新/量表下载于一行紧凑工具条，下方六卷切换卡一眼呈现权重与「已评·待他方 / 草稿中 / 待评 / 未呈卷」状态；
  2. **第二层 · 本卷总评与四方进度总览卡**：左侧大号等宽数字展示本卷总评或「待评 · X/4 方已评」，右侧并排 `自评 15%` / `教师评分 30%` / `行业评分 15%` / `AI 评分 40%` 四张席位切换卡，清晰区分「当前可评」「已完成」「草稿中」「只读」「未配置」（零圆形红点）；
  3. **第三层 · 当前席位逐项评分工作区**：以清晰两栏卡片行替代拥挤四列窄表，左栏指标/维度/评分标准/取证要点分层排布，右栏可编辑态提供醒目分数输入盒与依据框、只读态渲染清爽高对比得分与评语卡片，底部吸底操作栏实时显示完成项数。

### 4. 全六章结案/呈卷后统一增加「15% 自评提醒」与一键直达
- **改动文件**：`platform-v2/student.html`、`platform-v2/assessment-ui.js`、`platform-v2/ch1-guanlan/play.js`、`platform-v2/ch1-guanlan/embedded.css`、`platform-v2/ch1-guanlan/index.html`、`platform-v2/ch1-wuzhou.js`、`platform-v2/ch2-shouwang.js`、`platform-v2/ch3-zhixing/play.js`、`platform-v2/ch3-zhixing/style.css`、`platform-v2/ch3-zhixing/index.html`、`platform-v2/ch3-zhixing.js`、`platform-v2/ch4-bamai.js`、`platform-v2/ch5-jianwang/five-views.js`、`platform-v2/ch5-jianwang/five-play.js`、`platform-v2/ch5-jianwang/five.css`、`platform-v2/ch5-jianwang/index.html`、`platform-v2/ch5-jianwang.js`、`platform-v2/ch6-shenhuan.js`
- **联动机制**：
  - `student.html` 暴露 `window.DaoanOpenSelfEval(chapterId, submissionId)` 并监听同源 `postMessage({ type: 'daoan:openSelfEval', chapterId, submissionId })`；点击提醒按钮后干净退出关内遮罩，切至「修养 → 四方评价与画像」，自动选中对应卷次与「自评 15%」席位并平滑滚动至打分区；
  - 全部六章（卷一/三/五 iframe + 卷二/四/六宿主页）均已接入统一提醒卡片：未锁定自评时醒目提示「本卷已呈卷！还差一步：请完成本卷自评（占总评 15%）」+「立即前往完成本卷自评 →」（保留下一卷入口不阻塞）；已提交锁定时温和切换为「本卷 15% 自评已完成并锁定」+「查看四方评价与画像 →」。
  - 同步更新全部受影响 HTML/JS/CSS 缓存版本号（`?v=20261222-ux3` / `v=18&build=20261222-ux3`）。

---

## 二、自动化测试结果

| 测试套件 | 命令 | 结果 |
|---|---|---|
| 后端完整单测（含 Fake-IP 放行/拦截 + 呈卷自动 AI 评价） | `PYTHONPATH=. backend/.venv/bin/pytest backend/tests/test_backend.py -q` | **22 passed** |
| 量表核心契约 JS 单测 | `node tests/assessment.mjs` | **PASS** |
| 评估规则 Python 单测 | `python3 tests/assessment-proxy.py` | **6 passed (OK)** |
| DeepSeek 代理契约单测 | `python3 tests/deepseek-proxy.py` | **7 ran, OK (1 Windows-only skipped)** |

---

## 三、浏览器实测与多视口实拍验收

实测过程中通过逐张截图目视审查与真机交互验证，额外发现并即时修复 3 处真实细节问题：
1. `.as-ai-callout:not(.is-ready)` 继承父级 `flex-direction: column` 导致高度拉伸过长 → 修正为 `flex-direction: row`（高度由 ~360px 降至 101px）；
2. `student.html` 在关内调用 `openView('xiuyang')` 时被 `chapterPack` 劫持重置 `xiuyangTab='roots'`，以及卷五 `five-play.js` 第 906 行 `if (s.submission) return;` 提前拦截了结案后按钮 → 增加 `openView('xiuyang', { leaveProject: true })` 并将 `openSelfEval` / `nextChapter` 置于结案拦截前；
3. `ch6-shenhuan.js` `receipt()` 在最小快照下读取 `original.meditation.notes` 缺少空安全 → 已补齐可选链防御。

### 多视口溢出与 JS 报错检查（Chromium 实测）

| 页面 | 视口 | `scrollWidth / clientWidth` | 横向溢出 | JS 报错 |
|---|---|---|---|---|
| 教师端 · 待评与评分 | `1500×863` | `1500 / 1500` | 无 | 0 |
| 教师端 · 待评与评分 | `1305×863` | `1305 / 1305` | 无 | 0 |
| 教师端 · 待评与评分 | `390×844` | `390 / 390` | 无 | 0 |
| 学生端 · 四方评价与画像 | `1500×863` | `1500 / 1500` | 无 | 0 |
| 学生端 · 四方评价与画像 | `1305×863` | `1305 / 1305` | 无 | 0 |
| 学生端 · 四方评价与画像 | `390×844` | `390 / 390` | 无 | 0 |

### 实拍截图索引（`screenshots-ux/`）
- `01-teacher-deepseek-fakeip-ok.png`：本机 Fake-IP（`198.18.0.211`）环境下保存 `https://api.deepseek.com` 成功提示
- `teacher-eval-1500x863.png` / `teacher-eval-1305x863.png` / `teacher-eval-390x844.png`：教师端重构后三层结构多视口实拍
- `teacher-eval-ai-1500x863.png` / `03-teacher-eval-ai-guidance.png`：教师端 AI 评分席位未配置 Key 醒目引导与「前往 DeepSeek 配置 →」直达按钮
- `student-eval-1500x863.png` / `student-eval-1305x863.png` / `student-eval-390x844.png`：学生端暗漆金墨三层结构多视口实拍
- `05-student-eval-readonly-teacher.png`：学生端查看教师已评席位清爽只读卡片视图
- `06-ch2-receipt-reminder.png` / `07-ch1-end-reminder.png` / `08-ch3-end-reminder.png` / `09-ch5-end-reminder.png`：卷一/卷二/卷三/卷五结案页 15% 自评提醒条实拍（并已实测卷一/二/三/四/五/六全部渲染及跨 iframe `postMessage` 一键跳转至对应卷次自评席位）
