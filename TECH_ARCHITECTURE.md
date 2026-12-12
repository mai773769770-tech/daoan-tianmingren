> ⚠️ **文档已过时（Deprecated · 2026-12-09 历史草案）**
>
> 本文档已被 2026-12-11 / 2026-12-12 新定案全面取代。其中关于**生生互评 10%、四层问题链工作单、20/10/60/10 四主体权重、教师退回作废/锁关、校内 CAS/OAuth2 强制对接、多工具并列目录及摘箍人工签核**的设计均已废止。
>
> **请以权威单一架构总纲 [`ARCHITECTURE_V2.md`](./ARCHITECTURE_V2.md) 为唯一实施依据。**

---

# 《道安天命人》全栈技术选型与后端架构实现方案（旧版存档）

> 本文档面向“道安天命人”游戏化项目式教学智能体的工程落地，覆盖**前后端技术栈选型、四维正交权限与AI边界网关、各教学环节后端配置与存储、校内双师/生生互评异步评价引擎、以及 M5 循证闭环**。

---

## 一、 总体技术栈选型（高校教学平台敏捷落地方案）

考虑到项目既包含《黑神话：悟空》国风高保真 UI 与 3D/Canvas 交互，又需要严格的后端权限控制、异步评价流和 Python/仿真实验集成，建议采用**前后端分离 + AI 网关 + 轻量实验沙箱**的架构：

| 层次 | 推荐选型 | 选型理由 |
| :--- | :--- | :--- |
| **前端框架** | **React 18 + TypeScript + Vite** | 强类型适合维护四维正交状态与复杂的异构关卡插件（`M3` 引擎）。 |
| **前端状态管理** | **Zustand + TanStack Query** | 用 4 个独立 Store（`navStore` / `flowStore` / `permStore` / `growthStore`）天然对应四维解耦；Query 负责草稿自动保存与异步评价状态同步。 |
| **视觉与交互** | **Tailwind CSS + CSS Tokens** | 承载暗褐漆器、宣纸、朱砂印章等统一设计语言；实训时按规则收敛 HUD。 |
| **专业仿真/视效** | **Canvas 2D + Three.js + ECharts + Web Audio API** | 卷一散云/卷四线形与 SUMO 轨迹用 Canvas/Three.js；四维雷达图与 M5 盲区图表用 ECharts；音效沿用原生 Web Audio（`sfx.js`）。 |
| **后端主服务** | **Node.js (NestJS + TypeScript)** 或 **Python (FastAPI)** | 推荐 **NestJS**：与前端共享 TS 类型、工作单 Schema 和权限枚举；并发 I/O（SSE 流式 AI、WebSocket 听证会）天然友好。 |
| **数据实验沙箱** | **Pyodide (浏览器 WASM)** 或 **Python FastAPI 微服务** | 卷五事故数据 Python 分析优先用 **Pyodide** 在客户端本地跑 Pandas，免去高并发课堂的服务器沙箱资源爆炸风险；重型 SUMO 仿真走异步队列。 |
| **主数据库** | **PostgreSQL 16 (JSONB)** | 关系型表保证评价权重、权限日志、版本控制强一致；`JSONB` 灵活存储六卷异构工作单内容与差异化参数。 |
| **缓存与状态** | **Redis** | 草稿高频防抖缓存、AI 额度滑动窗口计数、打坐倒计时校验、听证会房间状态。 |
| **对象存储** | **MinIO（校内私有化）或阿里云 OSS** | 存储华村立交/大连湾图纸 PDF、卷二多方音轨 MP3、影神图白描图、学生上传附件。 |
| **实时通信** | **WebSocket (Socket.io) + SSE** | SSE 用于老猴子/AI 流式输出；WebSocket 用于卷六听证席实时质证亮分与教师退回通知。 |

---

## 二、 后端总体架构设计

```mermaid
flowchart TB
    Client["学生端 / 校内双师端（React + Zustand）"] --> GW["统一接入网关（Nginx + 校内 CAS/OAuth2 + JWT）"]

    subgraph Core["核心业务后端（NestJS / FastAPI）"]
        Auth["1. 契约与权限裁决引擎（M7）<br>打坐 > 禁字诀 > 一人一难 > 门槛 > 常规"]
        Course["2. 关卡配置与调度服务（M2）<br>关序配置 / 一人一难参数池 / 留白规则"]
        Stage["3. 项目探究与版本服务（M3）<br>草稿自动保存 / 不可篡改版本 / Jigsaw 锁"]
        Eval["4. 多主体异步评价引擎（M4）<br>自评20% + 互评10% + 校内双师60% + AI10%"]
        AIGW["5. 老猴子 AI 边界网关（M6）<br>强制鉴权 / 禁区403拦截 / 提示词注入 / 审计留痕"]
        M5["6. 循证诊断与证据聚合服务（M5）<br>带口径盲区统计 / 跨模块证据详情聚合"]
    end

    GW --> Auth
    Auth --> Course
    Auth --> Stage
    Auth --> Eval
    Auth --> AIGW
    Auth --> M5

    AIGW -->|"合规请求流式转发"| LLM["大模型集群（DeepSeek / 秘塔 / 国标RAG）"]
    Stage -->|"重型仿真/分析"| Sandbox["SUMO 预计算库 / Python 服务"]

    Core --> PG[("PostgreSQL 16<br>核心业务与JSONB证据")]
    Core --> Redis[("Redis<br>草稿缓冲 / AI计数 / 房间")]
    Core --> OSS[("MinIO / OSS<br>图纸 / 音轨 / 影神图")]
```

### 关键安全设计：为什么 AI 调用必须走后端边界网关（AIGW）？
前端按钮置灰只是**视觉提示**，绝不能作为权限防线。所有 AI 能力（包括**法器对话、老猴子求助、材料袋“AI 智能总结”、智能检索**）在前端都只发送业务请求至 `/api/ai/invoke`：
1. **服务端实时裁决**：网关根据 `user_id + chapter_id` 读取当前权限状态（按 `打坐 > 禁字诀 > 一人一难 > 门槛核验 > 常规` 顺序判定）。
2. **越界硬拦截**：只要处于前 4 种受限态（含“一人一难”未提交阶段），服务端直接返回 `403 FORBIDDEN`，并将本次尝试写入 `ai_boundary_events` 表，回显到教师端“证据详情页”。
3. **老猴子契约注入**：合规调用由后端拼接不可见的 System Prompt（强制要求只给规范索引和思路脚手架，禁止直接输出审计结论与改造答案），并记录消耗字数与工具名到 `ai_audit_logs`。

---

## 三、 每个教学环节的后端设置与数据结构

### 1. 教师可配置的课程与留白规则（M2 + M7）
表 `chapter_configs`（每卷一条配置记录，支持教师端实时修改）：
- `unlock_mode`：`SEQUENTIAL`（顺序解锁） / `TEACHER_ASSIGNED`（教师指定顺序） / `FREE`（全开放体验）。
- `gate_quiz_id`：门槛资质小测题库 ID（如《JTG B05》规范指标判定题）；`gate_pass_required` 布尔开关。
- `meditation_config`：`{ duration_sec: 45, prompt: "...", enabled: true }`（打坐点倒计时长由服务端校验起始时间戳，防止前端改本地时间跳过）。
- `solo_task_pool`（JSONB）：卷二存储 4 个角色身份包；卷四存储多组差异化线形参数基线 `(R, i, V85)`。
- `ai_threshold`：单卷 AI 调用提醒阈值（如 15 次 / 卷）。
- `require_solemn_moment`：布尔值，**仅卷六为 `true`**，其余卷为 `false`。

### 2. 项目草稿、版本留存与“一人一难 → Jigsaw”时序锁（M3）
- **草稿自动保存**：学生在工作单输入时，前端每 3 秒防抖调用 `PUT /api/submissions/draft`，先落 Redis 再异步刷盘 PostgreSQL，确保用“缩地青符”或返回地图后草稿零丢失。
- **过程性防伪（版本快照）**：每次正式提交或退回后重交，写入 `submission_versions`（`v1, v2, v3...`），保留完整的修订时间戳与内容 diff，教师可在证据详情页追溯修改过程，比前端“禁复制粘贴”更可靠。
- **卷二/卷四“先独后合”服务端锁**：
  1. 进入关卡时，后端根据 `hash(group_id, user_id)` 确定性分配并锁定该生的个人专属参数/视角（存入 `solo_assignments`）。
  2. 在 `solo_assignments.status != 'SUBMITTED'` 之前，后端 `GET /api/chapters/2/jigsaw-pool` 直接返回锁定状态，**不返回同组其他同学的分析碎片**，从接口层杜绝直接抄袭。

### 3. 土地庙上香存档与枯枝开梅
- 表 `shrine_checkpoints`：记录学生在土地庙的阶段复盘快照、同步的材料 ID、`incense_count`（上香次数）。每次上香通过数据库事务更新心力值与地图梅花绽放数。

### 4. 卷四 SUMO 与卷五 Python 实验的轻量实现
- **卷四 SUMO 路网**：为避免 40 名学生同时在网页点击引发服务器跑 SUMO 卡死，采用**“参数空间预计算轨迹库 + 前端 Canvas 实时插值渲染”**方案——教师后台提前用 SUMO 跑通典型 `(R, 坡度, 车速)` 网格的冲突点轨迹 JSON 存入 OSS，学生滑块调节时前端毫秒级响应。
- **卷五 Python 数据侦探**：推荐使用 **Pyodide** 在浏览器 WebAssembly 沙箱中直接运行学生编写的 `pandas` 切片脚本，或提供预置参数化查询接口（`POST /api/lab/v5/query`）由 FastAPI 只读执行聚合统计，零安全风险。

---

## 四、 老师评价、学生互评与多主体结算实现（M4）

### 1. 完整异步评价状态机
为了兼容“学生不同步提交、互评与校内双师评价不同步完成”的真实教学场景，每份项目提交维护如下状态机：

```text
DRAFT（草稿中）
  │  学生完成“自评20%”并点击提交
  ▼
SUBMITTED（已提交 · 待评价）  ──► [异步队列自动触发 AI 评分 10% + 分配生生互评]
  │
  ├──► 校内教师打回 ──► RETURNED（退回修改，携带批注回流学生端） ──► 重新提交(生成v2)
  │
  ├──► 双师分歧 > 15分 ──► DISPUTE_REVIEW（标红置顶，双师复核）
  │
  ▼  满足评价完成条件
EVALUATED（评价完成 · 合成四维雷达与总分） ──► 复盘画卷 ──► 解锁下一卷
```

**核心规则工程化落地**：
- **修改是否作废已有评价？** 是。一旦从 `SUBMITTED` 退回至 `RETURNED` 并重新提交新版本 `v2`，旧版评价记录标记 `is_stale = true` 保留作对照，等待教师针对 `v2` 确认或微调。
- **下一卷何时解锁？** 通过 `chapter_configs.unlock_on` 可配：常规平时作业可设为 `SUBMITTED`（提交即解锁下一卷先行探索，先显示“暂定分”）；关键节点（如卷四、卷六）设为 `EVALUATED`（双师评价通过后才正式解锁与点亮金光）。

### 2. 校内双师评价（60% = 主讲教师 30% + 实训教师 30%）
- 表 `evaluations` 结构：
  ```sql
  id, submission_id, version_no,
  evaluator_role ('SELF' | 'PEER' | 'TEACHER_LEAD' | 'TEACHER_PRACTICE' | 'AI'),
  evaluator_id,
  score_knowledge, score_innovation, score_ethics, score_teamwork, -- 四维细项分
  total_score, comment, status ('VALID' | 'STALE'), created_at
  ```
- **分歧自动检测**：当 `TEACHER_LEAD` 与 `TEACHER_PRACTICE` 均打分完毕，后端自动校验 `ABS(lead.total - practice.total) > 15`。若超阈值则自动写入预警并推送两位老师复核；若在阈值内则按 `(lead * 0.30 + practice * 0.30)` 合成双师分。

### 3. 学生生生互评（10%）防刷分与异步兜底
1. **盲审交叉分配**：学生提交进入 `SUBMITTED` 后，后端任务调度器按**同组回避 / 异组随机盲审**策略（隐藏姓名与学号）向已完成提交的同学派发 2 份互评任务（存入 `peer_review_tasks`）。
2. **量规约束**：互评界面强制按四维量规（而非单一总分）打分，并要求填写至少 15 字具体建议；系统自动剔除明显极端异常分（如全满分秒点）。
3. **超时兜底策略**：若互评截止时间到仍有 1 位同伴未评，定时任务自动以**已收到有效互评的均值**（若 0 份则取同班本卷互评中位数/暂缓计入权重重归一化）完成结算，确保**绝不因个别学生拖延而卡死其他人的通关与成绩合成**。

### 4. 学生自评（20%）与 AI 评分（10%）
- **自评（20%）**：作为提交表单的最后一步（“提交自评并交卷”），四维分与工作单在同一数据库事务内写入。
- **AI 评分（10%）**：提交成功后由异步 Worker 调用大模型，输入“本卷 Rubric 量规 + 学生四层工作单 + 规范命中情况 + 过程版本数”，生成**结构化 10% 初评分与诊断建议**。该分数仅占 10%，且明确标示为“AI 辅助初评”，供校内双师在证据详情页参考。

### 5. 卷六“终局听证会”实时协作实现
- 使用 **Socket.io 房间机制**（`room = hearing:{class_id}:{group_id}`）：
  - 席位角色：答辩审计师（学生）、质疑方（预设脚本或教师/同学扮演）、校内双师评委席。
  - 每次学生点击“出示证据（如《华村立交纵断面图》）”或提交质证陈述，服务端广播到同房间所有评委屏幕并持久化为 `hearing_transcripts`；校内双师在听证结束时直接在线亮出卷六 60% 评分。

---

## 五、 教师端 M5 循证中枢与“证据详情页”实现

### 1. 伴随式数据采集（轻量事件流）
建立统一埋点接口 `POST /api/events/track` 及业务事件表 `learning_events`，记录关键行为：`GATE_QUIZ_FAIL`、`MEDITATION_COMPLETE`、`AI_BOUNDARY_HIT`、`WORKSHEET_SAVE`、`JIGSAW_EXCHANGE`。

### 2. 共性盲区诊断（严格统计口径）
教师端指标（如 `38% 混淆运行速度与设计速度`）必须由后端统计接口明确返回统计口径元数据，前端强制展示口径说明：
```json
{
  "metric_name": "本质层·速度概念混淆率",
  "rate": 0.38,
  "hit_count": 16,
  "sample_size": 42,
  "scope_desc": "统计近7天内已提交卷二/卷四工作单的42名校内学生（不含未提交草稿及未评样本）"
}
```

### 3. 跨模块“学生/小组证据详情页”聚合接口
教师从盲区榜、AI 预警榜或待评价队列的任意一条点击进入时，调用单聚合接口 `GET /api/teacher/evidence-detail?studentId=xxx&chapterId=xxx`，一次性拉取 5 类原始证据：
1. **工作单过程版本（`submission_versions`）**：可对比 `v1` 与 `v2` 的自主修订痕迹；
2. **门槛核验与错题记录（`gate_quiz_attempts`）**；
3. **人机协同四维审计（`ai_audit_logs + ai_boundary_events`）**：使用额度、越界拦截次数、协同质量标记、无 AI 任务实际表现；
4. **独立任务产出（`solo_assignments`）** 与 **Jigsaw 交换记录**；
5. **多主体评价与批注历史（`evaluations`）**。

教师在该页可直接发起 4 种教学干预：**退回修改**、**下发针对性补练任务**、**标记现场口头质证**、**最终核定摘箍/重训资格**，所有干预结果通过状态机实时回流学生端。

---

## 六、 建议分阶段开发路线（MVP → 完整版）

1. **Phase 1（教学闭环 MVP）**：搭建 NestJS + PostgreSQL + Redis 底座；跑通**四维状态管理、契约与权限网关、草稿保存、卷二“先独后合”、异步评价（自评+校内双师+退回修改）**与**教师证据详情页**。
2. **Phase 2（六卷异构画布与 AI 网关）**：接入 DeepSeek/国标 RAG 到后端 AIGW；完成六卷专属画布（含卷一至卷六交互与卷六听证 WebSocket）、卷六 30 秒肃穆时刻与摘箍仪式。
3. **Phase 3（仿真实验与全量 M5 诊断）**：接入 Pyodide（卷五）、SUMO 预计算轨迹库（卷四）、生生盲审自动调度与盲区自动聚类诊断。
