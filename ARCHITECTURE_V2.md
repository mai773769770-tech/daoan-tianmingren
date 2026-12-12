# 《道安天命人》真实课堂版架构总纲（V2.1 · 权威单一事实来源）

> **文档地位与替代声明**：本文档（`ARCHITECTURE_V2.md`）依据 2026-12-11 产品规则定案（item 25 /《道安天命人-章节与评价规则确认》与《卷一五洲观澜-制作交接》）及 2026-12-12 独立课程账号定案编撰，**正式取代 2026-12-09 旧版 [`TECH_ARCHITECTURE.md`](./TECH_ARCHITECTURE.md)**，作为后续 React 18 工程化重构与真实课堂版后端开发的**唯一权威架构总纲**。视觉规范、Design Tokens 与美术资产工艺详见 [`DESIGN_AND_FRAMEWORK.md`](./DESIGN_AND_FRAMEWORK.md)。


> **2026-12-12 个人项目修订**　六关均从领任务到交卷全程个人完成。班级负责账号、授课、配置与汇总。取消固定分组、同伴交换、等待队友和缺席补发。打坐按实际配置逐点计算，AI 由活动节点授权，共用一套模型服务。此修订优先于旧交接和客户原稿中的协作流程。下文教学包分发和技术结构是落地设计，原型仍需对齐。

---

## 一、核心定位与新旧架构差异总表

### 1.1 交付定位
- **最终目标**：**真实课堂版**高校项目式教学平台（服务真实学生、任课教师、行业双师专家与平台管理员），完整承载独立账号、班级与个人数据隔离、六关异构互动探究、单一 DeepSeek「老猴子」AI 边界网关、草稿与过程留痕、附件上传、异步三主体评价与摘箍自动认证。
- **阶段边界**：当前 `platform-v2/` 为零构建静态高保真原型（本地状态模拟 + 显式标注的卷一演示数据），用于视觉与交互体验定版；真实课堂版必须按本文档落盘后端鉴权、服务端计时/AI 封禁裁决、持久化存储与客户正式评分量表。

### 1.2 已废止旧设计 vs. 新定案对照总表

以下 8 项核心规则变更（含 2 项流程边界补充）彻底取代旧版 `TECH_ARCHITECTURE.md` 及历史讨论稿：

| 序号 | 维度 | 旧版设计（已废止） | 新定案权威规则（V2.1 生效） | 对工程与数据层的影响 |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **生生互评** | 设 10% 生生互评，包含异组盲审派卷、极端分剔除与超时重归一化 | **整体取消生生互评**；不设互评派发、互评任务或互评分项 | 删除 `peer_review_tasks` 表与互评调度任务；评价引擎与前后端 UI 彻底移除同伴互评项 |
| **2** | **四层问题链** | 全六卷统一采用固定 6 子页签与「现象/本质/方法/价值」四层必填工作单 | **整体取消四层问题链工作单**（不保留必填/强制映射/提示版）；保留各关本来的专属产出（报告、矩阵、导图、诊断、分析、裁决） | 废除固定 6 页签模板，改为 **「统一关卡壳层 + 六关异构插件」** 与 JSONB 按关表单/操作记录 |
| **3** | **多主体评价权重** | `自评 20% + 互评 10% + 双师 60% + AI 10%`（或曾讨论的 `20/70/10` 过渡方案） | **三主体 `20 / 60 / 20`**：`自评 20% + 双师 60% + AI 20%`；采用客户已有六关量表（待提供），缺项保持「待评价」绝不计 `0` 分 | 评价表仅存 `SELF` / `DUAL_TEACHER` / `AI` 三主体；量表未配置或有缺项时 `total_score = NULL`，严禁伪造总分 |
| **4** | **AI 评分生效机制** | AI 仅作 10% 辅助初评，允许教师手改、逐份确认或设分歧复核门槛 | **AI 评分（20%）自动计入总成绩**；不提供教师手动修正 AI 分值，不设逐份确认或异常分歧复核门槛 | 后端禁止 `PATCH` 修改 `AI` 评分值；模型调用失败/超时走工程重试与审计留痕，**绝不将技术故障折算为 0 分** |
| **5** | **通关解锁与不达标处理** | 教师可退回修改（作废旧评 `STALE`）、关键章需 `EVALUATED` 才解锁下一章、小游戏答错阻塞提交 | **提交即通下一章、不退回锁关**：完成本章必做环节与规定无 AI 节点并提交个人完整成果即可解锁下一章（不等评分）；小游戏答错只影响评分不阻塞交卷；不达标由教师按原成果评分并记录问题，不强制补交与锁关 | 取消 `RETURNED` 退回作废与进度锁死状态机；解锁条件绑定 `submission.status = 'SUBMITTED'` 而非评价通过 |
| **6** | **摘箍结课认证** | 叠加六卷达标、综合成绩门槛、禁字诀达标与教师人工审核签核 | **摘箍自动达标**：**全部六卷关卡完成 + 所有规定打坐点完成**即自动满足条件，不再叠加总成绩达标线或教师人工审批门槛 | `certification_records` 由服务端事件自动计算触发，移除教师人工签核审批流与「重训卡控」 |
| **7** | **身份认证与账号体系** | 对接高校校内统一身份认证（CAS / OAuth2） | **独立课程账号发放**：不强制对接校内 CAS/OAuth2，由教师/管理员在后台配置课程、班级和学生名单并批量生成发放学生账号与初始口令 | 新增轻量 `course_accounts` 认证与口令重置/班级隔离体系，降低高校部署与跨班双师协同门槛 |
| **8** | **法器目录与知识图谱** | 学生端并列多 AI 外跳工具（秘塔/豆包/IMA/Cursor 等）并规划独立知识图谱模块 | **单一 DeepSeek 法器 + 移除知识图谱**：学生端 AI 入口统一收口为单一 DeepSeek「老猴子」代理网关；移出知识图谱模块 | 后端 `AIGW` 专注 DeepSeek 单通道强边界治理；灵光点转为过程成长激励指标（详见第五章） |
| **补-1** | **项目组织** | 小组抽签、跨组交换、教师补位 | 个人领题、个人取证、独立提交。拼图保留为整理证据的交互 | 班级名单 + 个人任务 + 版本化教学包。无需组号或其他学生在线 |
| **补-2** | **节点与权限** | 全章统一开关、固定打坐数 | 按节点配置允许的 AI 动作及条件，指定节点前测，预设无 AI 活动由学生点击开始 | 同一模型网关按节点裁决。每卷可配置零个至多个必做打坐点 |

---

## 二、身份认证与独立课程账号体系

### 2.1 设计原则
为摆脱对高校信息中心 CAS / OAuth2 审批周期的强依赖，并天然支持**校外行业双师专家**、**多学期多班级并行开课**与**试点班快速交付**，平台采用**完全自包含的独立课程账号体系**：

1. **账号发放闭环**：
   - 平台管理员或任课教师创建「学期 → 课程 → 班级 → 学生」层级结构。
   - 支持**批量导入班级花名册（CSV/Excel）**或逐条新增，系统自动生成唯一登录账号（如 `学号` 或 `课程前缀+序号`）与一次性随机初始口令，导出凭证分发单供教师下发。
   - 支持**单人/批量重置密码**、**停用/启用账号**与**班级名单维护**。
2. **认证与会话安全**：
   - 口令采用 `Argon2id`（或 `bcrypt` cost >= 12）加盐哈希存储，**严禁明文落库**；首次登录建议引导修改初始口令（可配置是否强制）。
   - 会话采用短效 `Access JWT`（15–30 分钟）+ `HttpOnly; SameSite=Lax; Secure` `Refresh Token`（7 天，Redis 维护撤销名单），防止 XSS 窃取。
3. **四类角色与 RBAC 权限矩阵**：

| 角色枚举 | 核心职责 | 数据可见范围 | 明确禁止事项 |
| :--- | :--- | :--- | :--- |
| `STUDENT` | 完成六关探究、打坐/禁字诀、提交个人成果、自评、查看个人评价与摘箍状态 | 仅本人记录及当前活动已授权的课程材料 | 严禁读取他人未共享草稿、跨班数据或修改任何评分 |
| `TEACHER_LEAD` | 班级与账号管理、六关参数配置、个人任务与教学包管理、双师评阅（主讲席）、学情循证诊断 | 仅本人所授课程与班级（严格 `class_id` 隔离） | **严禁修改 AI 评分值**；不设退回锁关或人工拦阻摘箍 |
| `TEACHER_INDUSTRY` | 行业双师专家评阅（双师席）、查看授权班级提交成果与过程留痕 | 仅被授权关联的班级与关卡提交 | 同上，且无权删除班级账号或修改全局系统配置 |
| `ADMIN` | 全局课程创建、教师/双师账号签发、DeepSeek 网关密钥与配额治理、国标与案例资源库维护、异步任务重试 | 全局治理范围（审计留痕） | 严禁篡改学生过程证据与已归档评分快照 |

4. **班级与个人数据隔离**：
   - 所有业务表均冗余或强关联 `course_id` 与 `class_id`；服务端在 Guard/Middleware 层强制校验 `req.user.allowedClassIds` 包含目标 `class_id`，杜绝越权横向访问。
   - 学生读写须匹配本人有效选课记录。身份取自服务端会话，所有草稿、材料、附件、提交、评价与认证同时核验班级和学生归属。相同题目可供多人使用，互不可见各自笔记、答案或进度。

---

## 三、前端工程化演进蓝图（单文件原型 → React 18 + TS + Vite）

### 3.1 总体工程技术栈
保持 `platform-v2/` 已定版的视觉规范（暗漆金墨学生端 × 宣纸素雅教师端、「方案 D · 松烟浓墨藏朱锋」选中态、五级字阶、Web Audio「音色包 A · 玄石微叩」）**100% 资产与视觉复用**，工程层迁移至：

| 层级 | 技术选型 | 说明 |
| :--- | :--- | :--- |
| **应用框架** | **React 18 + TypeScript 5 + Vite 6** | 强类型保障关卡插件契约、权限状态机与 API DTO 一致性 |
| **状态管理** | **Zustand + TanStack Query v5** | 拆分 `authStore` / `navStore` / `stageShellStore` / `permStore` / `growthStore`；Query 负责服务端数据缓存、防抖草稿与异步评价轮询 |
| **样式与设计体系** | **CSS Tokens + CSS Modules / Tailwind CSS** | 完整继承 `DESIGN_AND_FRAMEWORK.md` 的暗漆/宣纸令牌、SVG 笔触纹理与低动效开关（`body.reduced-ink-motion`） |
| **可视化与交互** | **SVG / Canvas 2D + ECharts + Web Audio (`sfx.ts`)** | 卷一散云海图/古天平/燃香环、四维能力星盘雷达、六根曼陀罗保留高定 SVG/Canvas；卷五数据分析可按需引入浏览器 Pyodide WASM 或服务端只读聚合 |
| **路由架构** | **React Router v6** | 双入口隔离：`/student/*`（6 大固定顶栏 + 主页地图 + `/student/chapter/:chapterId` 关卡壳层）与 `/academy/*`（教师/双师/管理员工作台） |

### 3.2 核心架构：「统一关卡壳层（Stage Shell）+ 六关异构画布插件（Chapter 1–6 Plugins）」

彻底废除旧版「全六卷硬套 6 个固定子页签（含四层工作单）」的僵化设计，抽象为**壳层托管共性基础设施 + 插件自治教学玩法**：

```mermaid
flowchart LR
    subgraph Shell["统一关卡壳层 StageShell (React)"]
        Header["顶栏章回印信 / 进度条 / 上香存档 / 返回主页"]
        PermGuard["权限与无AI状态守卫<br>打坐（即禁字诀）倒计时 / 常驻无AI丝带 / AI 准入态"]
        DraftBus["防抖草稿同步 + 附件上传器 + 自评弹窗"]
        Footer["步骤事件上报 + 个人提交校验 + 章末回顾画卷"]
    end

    subgraph Plugins["六关异构画布插件 (Lazy Loaded)"]
        P1["Ch1Plugin · 五洲观澜<br>译云→归一→300s打坐→散云拼图"]
        P2["Ch2Plugin · 守望归途<br>兼听拼图→独立判断→矩阵→对策"]
        P3["Ch3Plugin · 智行合一<br>ADAS门槛→宣传辨析→追问→导图"]
        P4["Ch4Plugin · 把脉通衢<br>规范前测→交叉口四诊→整改"]
        P5["Ch5Plugin · 鉴往知来<br>独立预判→21表核验→制图分析"]
        P6["Ch6Plugin · 审患护安<br>审计令→四色取证→听证→30s肃穆→裁决"]
    end

    Shell -->|"Props: chapterConfig / personalAssignment / permissionState / draftState"| Plugins
    Plugins -->|"Actions: recordStepEvent / saveDraft / uploadAttachment / submitChapter"| Shell
```

#### 插件标准契约（TypeScript 接口定义）

```ts
// 1. 壳层注入插件的只读上下文（输入契约）
export interface ChapterPluginProps<TDraft = Record<string, unknown>> {
  chapterConfig: {
    chapterId: 1 | 2 | 3 | 4 | 5 | 6;
    version: string;
    steps: Array<{
      key: string; label: string; required: boolean;
      kind: 'normal' | 'pre_quiz' | 'meditation' | 'independent' | 'evidence' | 'submit' | 'scroll'; // 打坐即禁字诀，所有打坐环节均属无 AI 环节
      durationSec?: number;
      aiActions: Array<{ intent: string; requiresStepKeys: string[]; quizKey?: string }>;
    }>;
    requireSolemnMoment: boolean;         // 仅卷六为 true（30 秒肃穆时刻）
    rubricConfigured: boolean;            // 客户正式量表是否已配置
    teachingDataStatus: 'DEMO' | 'READY'; // 显式隔离演示数据与真实教学数据
  };
  personalAssignment: null | { // 只读预览时为空
    classId: string;
    assignmentId: string;
    packageVersion: string;
    assignedResource: Record<string, unknown>;
    availableMaterials: Array<{ key: string; source: string; resourceRef: string }>;
  };
  permissionState: {
    activeStepKey: string;
    allowedIntents: string[];
    effectiveMode: 'MEDITATION_LOCK' | 'NODE_LOCK' | 'PRE_QUIZ_LOCK' | 'NORMAL'; // 打坐即禁字诀，统一走 MEDITATION_LOCK 无 AI 封禁
    aiAllowed: boolean;                   // 服务端实时裁决结果（前端仅据此呈现，后端二次硬拦截）
    activeNoAiNodeKey: string | null;
    noAiServerEndAt: string | null;       // 服务端截止时间戳，切页/刷新不可绕过
    passedQuizKeys: string[];
    aiQuotaRemaining: number;
  };
  draftState: {
    draftVersion: number;
    data: TDraft;
    attachments: Array<{ attachmentId: string; fileName: string; mimeType: string; sizeBytes: number; uploadedAt: string }>;
    completedStepKeys: string[];
    completedMeditationKeys: string[];
    submittedAt: string | null;
    syncStatus: 'SYNCED' | 'SAVING' | 'OFFLINE_PENDING';
  };
  actions: ChapterPluginActions<TDraft>;
}

// 2. 插件回调壳层的受控动作（输出契约）
export interface ChapterPluginActions<TDraft = Record<string, unknown>> {
  recordStepEvent: (event: {
    stepKey: string;
    eventType: string;
    payload: Record<string, unknown>;     // 忠实记录学生原答、操作与尝试；不触发即时纠错或泄露参考答案
  }) => Promise<void>;
  saveDraft: (patch: Partial<TDraft>, options?: { immediate?: boolean }) => Promise<void>;
  uploadAttachment: (file: File, category: string) => Promise<{ attachmentId: string; url: string }>;
  claim: () => Promise<{ assignmentId: string }>;
  submitQuiz: (quizKey: string, answers: unknown) => Promise<{ passed: boolean }>;
  startNoAiNode: (nodeKey: string) => Promise<{ serverStartAt: string; serverEndAt: string }>;
  submitNoAiNode: (nodeKey: string, answerPayload: Record<string, unknown>) => Promise<void>;
  invokeOldMonkeyAI: (promptPayload: { intent: string; contextRef?: string; userMessage: string }) => Promise<ReadableStream>;
  submitChapter: (submission: {
    formPayload: Record<string, unknown>;
    attachmentIds: string[];
    selfEvaluation: { rubricItems?: Record<string, number>; reflectionText: string; totalScore?: number | null };
  }) => Promise<{ submissionId: string; nextChapterUnlocked: boolean }>;
}

export interface ChapterPlugin<TDraft = Record<string, unknown>> {
  chapterId: 1 | 2 | 3 | 4 | 5 | 6;
  slug: string;
  renderCanvas: React.FC<ChapterPluginProps<TDraft>>;
}
```

#### 工程目录演进建议
```text
frontend/
├── src/
│   ├── tokens/            # 暗漆/宣纸 CSS Tokens、方案 D 笔触 SVG 令牌、字体栈
│   ├── audio/             # 迁移 platform-v2/sfx.js（音色包 A · 玄石微叩 v3.0-stone-a）
│   ├── stores/            # authStore / navStore / permStore / stageShellStore / growthStore
│   ├── shell/             # Topbar(固定6项) / StageShell / NoAiRibbon / HelpDrawer / ReviewScroll
│   ├── modules/           # HomeMap / Xiuyang(6子页) / Faqi(单一DeepSeek) / Zhuangbei / Cailiao / Yingshentu / Shezhi
│   ├── plugins/           # ch1-wuzhou/ ~ ch6-shenhuan/（六关异构插件，按需懒加载）
│   └── academy/           # 教师端、双师专家席、管理员治理台（宣纸素雅主题）
```

### 3.3 六关差异化需求基线与可配置流程表

> **核对原则**：以下基线源自客户六关 V1.0 说明书与 2026-12-12 最新定案。凡与定案冲突的旧条文（如小游戏答错阻塞交卷、生生互评、四层问题链、成绩达标才摘箍）均已按定案修正；因原说明书全局留白表与分关步骤存在差异，各关精确开关统一由 `chapter_configs` 表驱动，绝不硬编码一刀切。

| 卷次 | 关卡主题与核心流程基线 | AI 前置小测（按关配置） | 预设无 AI 环节（打坐即禁字诀） | 个人材料与取证方式 | 卷六 30 秒肃穆时刻 | 个人成果提交方式（表单/记录 + 附件） |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **卷一** | **五洲观澜 · 散云图鉴**<br>入章任务书 → 译云（AI协作）→ 归一（口径换算）→ 打坐 5 分钟 → 个人散云拼图与补中国数据 → 个人提交 → 回顾画卷 | **否**（直接按流程开放 DeepSeek 译云） | **是：300 秒打坐点**（打坐即禁字诀，学生点击开始，写国家趋势/成因与最高国预判；不再另设重复禁字诀页签） | 个人抽一国，打坐交答后对照教学包中的其他国家资料，独立完成拼图 | **否** | 平台内译云核对/归一/打坐/拼图记录 + 个人专业性分析报告附件 + 自评 |
| **卷二** | **守望归途 · 兼听拼图**<br>多方线索兼听拼图 → 独立判断 → 分析矩阵 → 对策 PPT 与讲解 → 个人提交 → 回顾画卷 | 按分关配置（默认关闭，细化确认后调整） | **是**：涉及打坐（禁字诀）的独立判断环节按无 AI 封禁；是否设必做打坐点及时长按章节配置 | 本人查阅四类线索，拼出五方视角并标注依据 | **否** | 平台内线索整理/独立判断/分析矩阵记录 + 对策 PPT/讲解附件 + 自评 |
| **卷三** | **智行合一 · 照妖辨伪**<br>ADAS 门槛 → 宣传辨析 → 依据/边界/来源追问 → 思维导图 → 个人提交 → 回顾画卷 | **是（ADAS 前置门槛小测）**（未通过时本关 AI 锁定） | **是**：按章节配置无 AI 打坐（禁字诀）辨析节点 | 个人核验宣传样本和实测材料 | **否** | 平台内宣传辨析与追问记录 + 思维导图附件 + 自评 |
| **卷四** | **把脉通衢 · 交叉口四诊**<br>规范前测 → 交叉口四诊台 → 隐患/知识点/条款关联 → 整改建议 → 个人提交 → 回顾画卷 | **是（规范前测）**（未通过时本关 AI 锁定） | **是**：按章节配置无 AI 打坐（禁字诀）节点 | 按个人领取交叉口图纸并独立四诊 | **否** | 平台内四诊台诊断与隐患-条款关联记录 + 整改建议方案附件 + 自评 |
| **卷五** | **鉴往知来 · 数据侦探**<br>独立预判 → 21 表口径核验 → 制图 → 跨表及同比分析 → 个人提交 → 回顾画卷 | 按分关配置（默认关闭，先独立预判） | **是**：独立预判为预设无 AI 环节（若配置为必做打坐点则纳入摘箍统计；提交预判后按下一节点授权） | 个人核对原表、制图与解释 | **否** | 平台内独立预判/口径核验/图表记录 + 跨表与同比分析报告附件 + 自评 |
| **卷六** | **审患护安 · 华村立交审计**<br>独立审计令 → 首判 → 独立四色取证 → 查条款 → 听证 → 30 秒肃穆时刻 → 四档裁决 → 独立结语 → 个人提交 → 回顾画卷 | 按分关配置（以独立审计令/首判先导） | **是**：独立审计令、首判与独立结语均为无 AI 环节（其中配置为打坐点的纳入摘箍统计） | 首判后本人依次查验四色材料，记录引用依据，再查规范进入听证 | **是（仅卷六独有）**（华村立交专属机制，与结语衔接在卷六细化定稿） | 平台内首判/取证/条款/听证/四档裁决与独立结语记录 + 终局审计报告附件 + 自评 |

> **通用不卡关边界**：所有关卡中，小游戏或探究操作完成并产出即满足交卷前提，答错只记录留痕并影响异步评分，**绝不因答错或等分阻断提交与进入下一章**；但必做操作、规定打坐/无 AI 节点与必要个人材料不可空白跳过。

### 3.4 全六章统一教学反馈红线（2026-12-12 主人拍板）

- **探究与作答过程中严禁即时纠错**：卷一至卷六所有章节及其前测、小游戏、表单、拼图与 AI 交互均不得弹窗判对错、以文案或视觉状态暗示答错、中途打断或暗示学生重改；必须忠实记录学生原答，不得用参考答案自动覆盖原答。
- **正式呈卷后统一闭环**：仅在每章正式呈卷成功（`submission.status = 'SUBMITTED'`）后的终幕总结 / 回顾画卷环节，按题目或探究节点并列给出 **「学生原答 vs 参考答案与解析」**，以提交快照保留原答，完成认知闭环；进入局部下一步、提交前测、提交打坐答案或保存草稿均不等于正式呈卷。
- **呈卷前严禁泄露参考答案**：任何章节插件、壳层提示、AI 回复或材料入口均不得提前展示该章题目的参考答案、解析或原答与标准结论的对照。前测权限裁决与过程留痕不得变成即时纠错或诱导重答机制；各关异构玩法与可配置流程均须遵守本红线，旧版过程诊断、预判即时对照等描述与此冲突时以本条为准。

---

## 四、后端轻量化业务模型与数据库核心表设计

### 4.1 后端总体架构（NestJS/FastAPI + PostgreSQL 16 + Redis + OSS）

```mermaid
flowchart TB
    Client["学生端 / 教师与双师端 / 管理端 (React 18 + TS)"] --> Gateway["API 接入层 (Nginx + 独立课程账号 JWT + RBAC + 班级隔离 Guard)"]

    subgraph Core["轻量化核心业务服务 (NestJS 或 FastAPI)"]
        Acct["1. 账号与班级服务<br>课程/班级/学生名单/批量开号与重置"]
        StageSvc["2. 关卡配置与过程服务<br>chapter_configs / 草稿 / 步骤事件 / 个人材料解锁"]
        PermSvc["3. 权限实时裁决服务<br>无 AI 锁 > 节点授权与前测 > 配额"]
        AIGW["4. 单一 DeepSeek 老猴子网关<br>受限态 403 硬拦截 + 契约 System Prompt + 流式 SSE + 留痕"]
        EvalSvc["5. 异步三主体评价引擎<br>自评20% + 双师60% + AI20%(自动计入/不可手改/缺项待评)"]
        CertSvc["6. 摘箍自动认证与学情服务<br>全部关卡完成 + 规定打坐完成 → 自动达标"]
    end

    Gateway --> Acct & StageSvc & PermSvc & AIGW & EvalSvc & CertSvc
    AIGW --> PermSvc
    AIGW -->|"合规流式转发"| DS["DeepSeek API (唯一官方模型通道)"]
    EvalSvc -->|"异步队列 + 失败重试"| DS

    Core --> PG[("PostgreSQL 16<br>强一致业务表 + JSONB 异构记录")]
    Core --> Redis[("Redis<br>防抖草稿 / 打坐计时校验 / AI 限流 / 异步队列")]
    Core --> OSS[("MinIO / 阿里云 OSS<br>原始教学包 / 附件上传 / 白描与长卷资产")]
```

### 4.2 数据库核心表设计（PostgreSQL 16）

#### 1) 独立课程账号与班级名单
```sql
CREATE TABLE course_accounts (
  id                  UUID PRIMARY KEY,
  username            VARCHAR(64) UNIQUE NOT NULL,     -- 独立课程登录账号（学号或后台生成号）
  password_hash       TEXT NOT NULL,                   -- Argon2id/bcrypt 哈希
  display_name        VARCHAR(64) NOT NULL,
  student_no          VARCHAR(64),
  role                VARCHAR(24) NOT NULL CHECK (role IN ('STUDENT','TEACHER_LEAD','TEACHER_INDUSTRY','ADMIN')),
  must_change_pwd     BOOLEAN NOT NULL DEFAULT TRUE,
  status              VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','DISABLED')),
  issued_by           UUID REFERENCES course_accounts(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE classes (
  id                  UUID PRIMARY KEY,
  course_code         VARCHAR(48) NOT NULL,
  course_name         VARCHAR(128) NOT NULL,
  term                VARCHAR(32) NOT NULL,            -- 如 '2026-AUT'
  class_name          VARCHAR(64) NOT NULL,
  lead_teacher_id     UUID NOT NULL REFERENCES course_accounts(id),
  industry_teacher_id UUID REFERENCES course_accounts(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE class_enrollments (
  class_id UUID NOT NULL REFERENCES classes(id),
  student_id UUID NOT NULL REFERENCES course_accounts(id),
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (class_id, student_id)
);
```

#### 2) 按关异构配置：`chapter_configs`
```sql
CREATE TABLE chapter_configs (
  id                     UUID PRIMARY KEY,
  class_id               UUID NOT NULL REFERENCES classes(id),
  chapter_id             SMALLINT NOT NULL CHECK (chapter_id BETWEEN 1 AND 6),
  config_version         VARCHAR(32) NOT NULL DEFAULT 'v2.1',
  steps_schema JSONB NOT NULL, -- 节点唯一键、类型、必做、时长、前置条件、题库、AI 动作和可见材料
  package_version TEXT NOT NULL, -- 可追溯的教学资源版本
  require_solemn_moment  BOOLEAN NOT NULL DEFAULT FALSE,     -- 仅卷六为 true
  ai_quota_limit         INT NOT NULL DEFAULT 15,
  rubric_version_id      UUID,                         -- 绑定客户正式量表版本（NULL 表示待配置）
  is_published           BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, chapter_id, config_version),
  UNIQUE (class_id, chapter_id, id)
);
CREATE UNIQUE INDEX one_current_chapter_config ON chapter_configs(class_id, chapter_id) WHERE is_published;
```

发布前校验每个活动的依赖可达、题库及必需材料齐备。冻结已发布的节点和教学包版本，调整时新增版本。为每班每卷指定一个当前发布版本，已有任务沿用原版本。提交解锁下一章，评分不参与。无可用数据时显示配置缺口，禁止编造对照数据或静默放行。

#### 3) 个人任务与活动记录
```sql
CREATE TABLE personal_assignments (
  class_id UUID NOT NULL,
  student_id UUID NOT NULL,
  chapter_id SMALLINT NOT NULL,
  id UUID UNIQUE NOT NULL,
  config_id UUID NOT NULL,
  resource_key TEXT NOT NULL,
  PRIMARY KEY (class_id, student_id, chapter_id),
  FOREIGN KEY (class_id, student_id) REFERENCES class_enrollments (class_id, student_id),
  FOREIGN KEY (class_id, chapter_id, config_id) REFERENCES chapter_configs (class_id, chapter_id, id)
);

CREATE TABLE activity_records (
  assignment_id UUID NOT NULL REFERENCES personal_assignments(id),
  node_key TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  result JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (assignment_id, node_key)
);
```

- 预览只读。确认领取时按班级、学生和章节一次分配，重复领取或刷新返回同一题。允许不同学生抽到同一国家或图纸，避免题池小于班级人数时无法开课。
- 学生按活动取用课程包内已开放的原始材料。记录本人选取、核验、关联的证据和来源。禁止直接下发后续答案，禁止把系统给出的材料算作个人已完成的操作。
- 所有节点由服务端判定完成。前测记录尝试与通过结果。打坐、禁字诀和其他独立节点分别记时，满足配置时长并交答后完成。恢复时按原始开始时间计算，不重复发奖。

#### 4) 个人提交、过程留痕与附件：`submissions` & `submission_attachments`（节点进度见 `activity_records`）
> **硬规则约束**：每人各自提交完整成果；不设退回作废/锁关状态；提交成功即解锁下一章（异步进入评价）。

```sql
CREATE TABLE submissions (
  id                  UUID PRIMARY KEY,
  class_id            UUID NOT NULL REFERENCES classes(id),
  student_id          UUID NOT NULL REFERENCES course_accounts(id),
  chapter_id          SMALLINT NOT NULL CHECK (chapter_id BETWEEN 1 AND 6),
  status              VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED')),
  form_payload        JSONB NOT NULL DEFAULT '{}'::jsonb,    -- 平台内必要表单与操作结果（异构按关）
  step_events_summary JSONB NOT NULL DEFAULT '[]'::jsonb,    -- 关键步骤操作事件、错误提示与核对留痕
  draft_version       INT NOT NULL DEFAULT 1,
  submitted_at        TIMESTAMPTZ,                           -- 非空即代表本章已完成提交并放行下一章
  teacher_issue_notes TEXT,                                  -- 事后不达标时教师记录的问题（不锁后续进度）
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, student_id, chapter_id),
  FOREIGN KEY (class_id, student_id, chapter_id) REFERENCES personal_assignments (class_id, student_id, chapter_id)
);

CREATE TABLE submission_attachments (
  id                  UUID PRIMARY KEY,
  submission_id       UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  class_id            UUID NOT NULL REFERENCES classes(id),
  student_id          UUID NOT NULL REFERENCES course_accounts(id),
  category            VARCHAR(48) NOT NULL,                  -- 如 'report_pdf' / 'ppt' / 'mindmap'
  file_name           VARCHAR(255) NOT NULL,
  mime_type           VARCHAR(128) NOT NULL,
  size_bytes          BIGINT NOT NULL,
  sha256              CHAR(64) NOT NULL,
  oss_key             TEXT NOT NULL,
  uploaded_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

```

正式提交时冻结个人记录、材料及附件版本，校验必做节点与成果齐全。重复提交返回同一结果，拒绝迟到的草稿覆盖正式版。仅服务端确认提交后开放通关画卷与下一卷。

#### 5) 三主体异步评价：`evaluations`（与 `rubric_templates` / `ai_eval_jobs`）
> **硬规则约束**：
> - 固定三主体权重：**`SELF` 20% + `DUAL_TEACHER` 60% + `AI` 20%**；彻底取消 `PEER`。
> - **双师 60% 取双席均值（2026-12-12 确认）**：任课教师与行业双师各自独立评分，原始评分与评语按席位落入 `dual_teacher_evaluations`；两席均评分后自动取算术均值 `(teacher_lead + teacher_industry) / 2` 合成 `DUAL_TEACHER` 60% 成绩（等效各占总评 30%），缺任一席位保持 `PENDING` 待评，禁止互相覆盖。
> - **自评 20% 交卷即锁定、试跑班不补算总分（2026-12-12 确认）**：学生正式提交成果时自评记录同步置为 `is_locked = TRUE`，后续不可修改（防看分后回改）；未配置正式量表的试跑班仅保留自评反思文本与 `RUBRIC_UNCONFIGURED` 状态，不补算正式总分。
> - **AI 评分自动计入、不可手改**：数据库层与服务层拒绝任何教师对 `subject = 'AI'` 记录的改分请求，不设人工逐份确认或分歧复核门槛。
> - **缺项保持待评价、绝不计 0 分**：三主体未全齐或客户量表尚未配置时，综合成绩保持 `NULL`（前端显示「成绩待评」）；AI 模型调用失败由 `ai_eval_jobs` 指数退避重试并告警运维，绝不写入 `0` 分。

```sql
CREATE TABLE evaluations (
  id                  UUID PRIMARY KEY,
  submission_id       UUID NOT NULL REFERENCES submissions(id),
  class_id            UUID NOT NULL REFERENCES classes(id),
  student_id          UUID NOT NULL REFERENCES course_accounts(id),
  chapter_id          SMALLINT NOT NULL CHECK (chapter_id BETWEEN 1 AND 6),
  subject             VARCHAR(20) NOT NULL CHECK (subject IN ('SELF','DUAL_TEACHER','AI')),
  weight_pct          SMALLINT NOT NULL CHECK (
                        (subject = 'SELF' AND weight_pct = 20) OR
                        (subject = 'DUAL_TEACHER' AND weight_pct = 60) OR
                        (subject = 'AI' AND weight_pct = 20)
                      ),
  evaluator_id        UUID REFERENCES course_accounts(id),   -- AI 或双师合成行可为 NULL（原始席位见 dual_teacher_evaluations）
  rubric_version_id   UUID,                                  -- 关联客户正式六关量表版本
  model_version       VARCHAR(64),                           -- AI 评分模型与提示词版本留痕
  item_scores         JSONB,                                 -- 量表细项分值
  score               NUMERIC(5,2) CHECK (score >= 0 AND score <= 100), -- NULL 表示待评价（非0分）
  comment             TEXT,
  is_locked           BOOLEAN NOT NULL DEFAULT FALSE,        -- SELF 随正式提交即置 TRUE；AI 落盘即置 TRUE，禁止覆盖
  status              VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                      CHECK (status IN ('PENDING','SCORED','RUBRIC_UNCONFIGURED','AI_RETRYING')),
  scored_at           TIMESTAMPTZ,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (submission_id, subject)
);

CREATE TABLE dual_teacher_evaluations (
  id                  UUID PRIMARY KEY,
  submission_id       UUID NOT NULL REFERENCES submissions(id),
  class_id            UUID NOT NULL REFERENCES classes(id),
  student_id          UUID NOT NULL REFERENCES course_accounts(id),
  chapter_id          SMALLINT NOT NULL CHECK (chapter_id BETWEEN 1 AND 6),
  seat                VARCHAR(24) NOT NULL CHECK (seat IN ('TEACHER_LEAD','TEACHER_INDUSTRY')),
  evaluator_id        UUID NOT NULL REFERENCES course_accounts(id),
  rubric_version_id   UUID,
  item_scores         JSONB,
  score               NUMERIC(5,2) NOT NULL CHECK (score >= 0 AND score <= 100),
  comment             TEXT,
  scored_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (submission_id, seat)
);
```

**双师原始评价与均值合成规则（2026-12-12 确认）**

`dual_teacher_evaluations` 按 `(submission_id, seat)` 分别保存任课教师（`TEACHER_LEAD`）与行业双师（`TEACHER_INDUSTRY`）的原始评价，评分人由登录身份确定，杜绝后保存覆盖前一位教师。两席均落盘后，服务端自动计算算术均值 `(teacher_lead + teacher_industry) / 2` 写入 `evaluations` 的 `DUAL_TEACHER` 汇总行；任一席位尚未评分时保持 `PENDING` 待评状态。正式开课班须配齐双师席位。
 
**个人项目四维能力星盘画像（2026-12-12 确认：仅替换「团队协作」）**

学生端「四维能力星盘」与教师端学情分析统一采用该命名（与游戏化的「三项修为：研学/思辨/心力」明确区分），保留原有的**专业知识、创新思维、职业素养**三项，仅将失去小组依据的「团队协作」替换为**工程决策**。以下举例说明可观察的个人表现，具体评分项、分档、权重和跨卷汇总规则待客户量表核对。

| 维度 | 关注的能力 | 示例证据 |
| --- | --- | --- |
| 专业知识 | 理解并正确使用概念、指标与规范 | 卷一解释分母选择，卷四引用适用条文 |
| 创新思维 | 独立辨析风险、多角度推演并提出改进思路 | 卷二辨别矛盾证词，卷三查证宣传边界，卷四多方案比较 |
| 职业素养 | 关注生命安全、工程伦理与 AI 使用诚信 | 卷六说明方案对行人等交通参与者的影响，并披露证据局限 |
| 工程决策 | 将分析转化为可行方案，说明取舍与审计裁决理由 | 卷四权衡整改措施可行性，卷六用证据支持四档裁决 |

从已有量表评分项生成画像，保留来源与量表版本。无需教师再打四次分，画像不重复计入总成绩，也不增加解锁或摘箍条件。自评 20%、双师 60%、AI 20% 是评价主体权重。四维各自的权重不预设。缺少映射显示待配置，缺少评价显示待评。旧版「团队协作」分值不直接改名继承为「工程决策」。打坐时长、求助次数或完成标记不能单独代表职业素养。

**异步评价状态机（彻底移除退回与锁关分支）**：
```text
DRAFT（草稿自动保存）
  │ 学生完成本章必做操作、规定打坐/无 AI 节点并提交个人成果 + 自评
  ▼
SUBMITTED（已提交） ──► 立即解锁下一章（不等评分！）
  │
  ├──► [SELF 20%]          随交卷同步落盘并置 is_locked=TRUE（未配量表的试跑班仅留反思文本、状态 RUBRIC_UNCONFIGURED，不补算总分）
  ├──► [AI 20% 异步队列]    自动调用 DeepSeek + 客户正式量表评分 → 自动计入且 is_locked=TRUE（失败仅重试，不计 0 分）
  └──► [DUAL_TEACHER 60%]  任课教师 / 行业双师分别在书院台评阅落盘 dual_teacher_evaluations → 双席齐备后取均值写入 DUAL_TEACHER（不退回、不锁关）
  │
  ▼ 三主体均 status = 'SCORED' 且非空
PUBLISHED（总评合成：SELF*0.20 + DUAL_TEACHER*0.60 + AI*0.20）
```

#### 6) 单一 DeepSeek 老猴子边界网关留痕：`ai_gateway_logs`
- 学生共用一个模型入口。服务端依据当前任务和有效活动判断权限。**打坐即禁字诀，只要涉及打坐环节均属无 AI 环节**；打坐或其他独立作答期间，跨页、跨端阻断全部站内学生 AI 调用并停止原有输出。交答后重新核验当前节点。
- 每次调用校验动作白名单、前置活动、指定前测通过记录、材料范围及配额。未配置的动作默认关闭。角色和提示由服务端选择，法器页沿用相同限制。卷一译云可翻译，卷三通过前测才开放车企对话，卷六以条文原文查证记录开放听证角色。不得代写结论。
- 评分单独由服务端队列触发，可复用模型，隔离聊天记录和学生配额。按提交及量表版本去重。未配量表时保留待评，绝不凭空评分。

```sql
CREATE TABLE ai_gateway_logs (
  id                  UUID PRIMARY KEY,
  class_id            UUID NOT NULL REFERENCES classes(id),
  student_id          UUID NOT NULL REFERENCES course_accounts(id),
  chapter_id          SMALLINT NOT NULL CHECK (chapter_id BETWEEN 1 AND 6),
  assignment_id       UUID NOT NULL REFERENCES personal_assignments(id),
  node_key            TEXT NOT NULL,
  decision            VARCHAR(24) NOT NULL CHECK (decision IN ('ALLOWED','BLOCKED_MEDITATION','BLOCKED_JINZIFA','BLOCKED_PRE_QUIZ','BLOCKED_NODE','BLOCKED_QUOTA')),
  http_status         SMALLINT NOT NULL,                     -- 200 或 403 / 429
  intent              VARCHAR(48),                           -- 如 'translate' / 'term_explain' / 'scaffold'
  model_name          VARCHAR(64) NOT NULL DEFAULT 'deepseek-chat',
  prompt_tokens       INT,
  completion_tokens   INT,
  request_excerpt     TEXT,
  response_excerpt    TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_ai_gw_student_ch ON ai_gateway_logs (class_id, student_id, chapter_id, created_at DESC);
```

#### 7) 摘箍自动达标认证：`certification_records`

**打坐即禁字诀，只要涉及打坐环节均属无 AI 环节。**摘箍认证直接检查两项事实：① 全部六卷关卡均已提交完成；② 个人六卷绑定配置中所有规定的打坐点（`required=true` 且 `kind=meditation`）均已足时完成并交答。按卷号和节点键逐一比对，单卷可配置为 0，全程为 0 时显示「无必做打坐」、六卷提交齐全即可认证。重复完成、非打坐节点与卷六 30 秒肃穆时刻均不增加打坐计数；计数仅用于展示。

> **硬规则约束**：摘箍认证仅检查两项客观完成事实——**① 全部六卷关卡均已 `SUBMITTED`** + **② 全部预设必做打坐点均已 `COMPLETED`（服务端校验足时且提交思考）**。两项全齐即由服务端自动置为 `CERTIFIED`，**绝不叠加总成绩达标线或教师人工审批签核门槛**。

```sql
CREATE TABLE certification_records (
  basis JSONB NOT NULL, -- 六卷配置版本、提交标识、必做打坐节点键与完成依据
  id                        UUID PRIMARY KEY,
  class_id                  UUID NOT NULL REFERENCES classes(id),
  student_id                UUID NOT NULL REFERENCES course_accounts(id),
  completed_chapters_count  SMALLINT NOT NULL DEFAULT 0,     -- 目标 6/6
  completed_meditations     SMALLINT NOT NULL DEFAULT 0,     -- 目标等于本班全部必做打坐点数
  required_meditations      SMALLINT NOT NULL,
  status                    VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('IN_PROGRESS','CERTIFIED')),
  certified_at              TIMESTAMPTZ,                     -- 两项条件满足时由服务端事件自动写入
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, student_id)
);
```

### 4.3 核心 REST / SSE 接口速览

| 模块 | 接口示例 | 职责与核心约束 |
| :--- | :--- | :--- |
| **账号认证** | `POST /api/auth/login`、`POST /api/auth/change-password`、`POST /api/academy/classes/:cid/accounts/batch` | 独立课程账号登录、修改口令、教师批量开号与重置口令 |
| **关卡配置** | `GET /api/chapters/:chId/context`、`PUT /api/academy/classes/:cid/chapters/:chId/config` | 拉取 `chapterConfig + personalAssignment + permissionState + draftState` |
| **草稿与提交** | `PUT /api/chapters/:chId/draft`、`POST /api/chapters/:chId/attachments`、`POST /api/chapters/:chId/submit` | 3 秒防抖草稿、附件直传 OSS、提交即解锁下一章，已配置量表时触发异步 AI 评分 |
| **无 AI 节点** | `POST /api/chapters/:chId/no-ai/:nodeKey/start`、`POST /api/chapters/:chId/no-ai/:nodeKey/submit` | 服务端签发起止时间戳并落 Redis 锁，足时交答后按后续活动重新裁决并重算摘箍进度 |
| **个人领题** | `POST /api/chapters/:chId/claim` | 绑定个人与当前配置、材料版本。预览不调用 |
| **活动与前测** | `POST /api/chapters/:chId/steps/:nodeKey/submit` | 核验个人证据或前测作答，更新开放条件并返回可读材料 |
| **老猴子网关** | `POST /api/ai/deepseek/chat` (SSE) | 按 `无 AI 锁 > 节点授权与前测 > 配额` 实时裁决，受限态 403 硬拦截 |
| **三主体评价** | `PUT /api/academy/submissions/:sid/dual-teacher-eval`、`GET /api/student/evaluations` | 写入双师 60% 评价；严禁修改 AI 20% 评分；缺项返回 `null / 待评价` |
| **摘箍认证** | `GET /api/student/certification` | 返回客观完成进度与自动达标状态（无成绩/人工审批字段） |

---

## 五、待客户补齐素材、外部依赖与两阶段落地路线

### 5.1 待客户补齐的素材与外部依赖清单

以下 4 类外部依赖尚未由客户正式交付；在补齐前，原型与开发阶段严禁编造虚假教学数据或虚构正式评分档位，须以显式「待配置 / 演示数据」诚实占位：

| 序号 | 外部依赖类别 | 具体缺口清单 | 当前工程处理策略 |
| :--- | :--- | :--- | :--- |
| **1** | **六关正式 Rubric 评分量表与分档** | 客户已有六关各自量表维度、指标权重、评分档位及四维能力映射规则（待提供） | 后端预留 `rubric_templates` JSONB 结构；未配置前评价状态固定呈现「评分量表待客户配置 · 成绩待评」，绝不编造替代分档或默认满分 |
| **2** | **六关原始教学数据包** | 卷一真实国家池/年份/多国事故统计报告/人口分母与中国对比资料；卷二多方线索卡与音轨；卷三车企宣传样本与 ODD 实测包；卷四交叉口图纸/规范前测题库；卷五 21 张统计原表；卷六华村立交四色取证包、图纸与条款库 | 卷一原型显式标注「演示数据 · 非真实官方统计」，数据结构按真实字段预留；卷二～卷六待数据包到位后逐关接入插件 |
| **3** | **成长值与三项修为计算口径** | 成长值（四阶职级 `吗喽/猴子猴孙/天命人/大圣` 进阶阈值）及「研学值 / 思辨值 / 心力值」的具体加分公式与上限规则 | 当前保持展示态与「具体增长公式待定」说明，不将其绑定为通关或摘箍硬门槛；待定稿后由事件聚合器统一计算 |
| **4** | **灵光点（移除知识图谱后）定位说明** | 原知识图谱模块已移除；灵光点原计划关联图谱/技能点亮，现需明确其在新体系中的定位 | 现阶段定位为**独立思考与过程修行正向激励点**（如完成规定打坐点、土地庙上香复盘时发放，带防重复领取幂等键），不作扣分项、不作通关或摘箍门槛；后续若客户需挂接荣誉徽章或影神图解锁可平滑扩展 |

### 5.2 两阶段落地路线（静态原型定版 → 真实课堂工程化 MVP）

#### 阶段一：静态原型定版（当前阶段 · `platform-v2/`）
1. **规则全面拉平**：完成权威架构总纲 `ARCHITECTURE_V2.md`、学生端非卷一区域与 `DESIGN_AND_FRAMEWORK.md` 冲突清零、教师端（并行工作树）按 20/60/20 + 独立账号 + 个人任务 + 自动摘箍拉平。
2. **卷一视觉定版与六关插件原型化**：待主人复核确认卷一「五洲观澜」视觉与器物交互后，按同一东方器物美学与 `StageShell` 契约逐关落地卷二～卷六交互原型。
3. **教学素材与量表冻结**：收齐客户六关正式量表与原始教学数据包，完成字段级 Schema 冻结。

#### 阶段二：真实课堂工程化 MVP（React 18 + NestJS/FastAPI + PG16 + Redis + OSS）
1. **Sprint 1 · 底座与独立账号**：搭建前后端仓库与 PG16/Redis/OSS 基础设施；完成独立课程账号登录、班级和学生名单管理、批量开号与权限隔离 Guard。
2. **Sprint 2 · 关卡壳层 + DeepSeek 边界网关 + 卷一真实跑通**：实现 `StageShell` 契约、服务端打坐/禁字诀计时与 403 硬拦截、老猴子 SSE 代理、个人任务分配与材料解锁、草稿与附件上传，率先在真实数据下全链路跑通卷一。
3. **Sprint 3 · 三主体评价 + 摘箍自动达标 + 卷二至卷六上线**：接入客户正式六关 Rubric 量表与 AI 20% 自动评分队列（含重试与模型版本留痕）、双师 60% 书院评阅台、摘箍自动达标事件引擎，分批上线卷二～卷六异构插件并开展全班并发压测（40–60 人同堂）。
