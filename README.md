# 道安天命人 · 交通安全审计师成长计划


## 当前整合版本

最新整合代码位于 [Bot-Joy/1 的 feat/bot-joy-dev 分支](https://github.com/Bot-Joy/1/tree/feat/bot-joy-dev)。该分支包含本地修改、同事卷一／三／五代码的合并，以及后续界面检阅修改；可[下载本分支完整 ZIP](https://github.com/Bot-Joy/1/archive/refs/heads/feat/bot-joy-dev.zip)。

**在线入口： [学生端六关演示](https://demo.773769.xyz/) · [教师工作台登录](https://demo.773769.xyz/platform-v2/teacher-login.html)。** 两端共用 GitHub Pages 演示站，AI 使用离线回复。若自定义域名尚未解析或 HTTPS 未生效，需先完成 DNS CNAME（`demo` → `bot-joy.github.io`）；GitHub 默认地址也会跳转到该域名。

GitHub 分支地址是代码入口。此前列出的 `mai773769770-tech.github.io/daoan-tianmingren` 是另一个仓库的旧预览站，不会随本分支推送更新，请使用上方演示链接验收。

本轮已整合：

- 已按客户新体系接入六关四方评价：AI40%、教师30%、行业15%、自评15%，取消同伴互评；学生自评、真人独立席位、过程AI证据评分及四维画像见[实现说明](docs/assessment.md)。历史成果需显式启用新版本，不补算旧成绩。

- 老猴子支持DeepSeek服务端代理，补齐卷五Excel教官与卷六方法答疑；密钥只存服务端环境文件，不进入网页或仓库。配置、线上部署与验证见[DeepSeek接入说明](docs/deepseek-setup.md)。
- 影神图已按需求替换为卷五21张真实交警报表：首页和行囊共用分类目录、四项指标及原始 Excel 下载，保留正式学习的预判与表13开放限制，见[影神图说明](docs/yingshentu.md)。

- 六关门槛均需完成五题，至少答对三题即可唤醒老猴子；卷一至四复用对话抽屉，卷二、四使用对应章节文案。
- 卷二通用古卷、独立首判、上传组件与取证界面调整；学生成果上传供教师查看。
- 卷四按最新检阅精简：删除打坐、七方面指引、地图图钉和“望闻问切”切换；保留位置、标准、综合隐患与事故诱发机理分析、处方和图文报告。
- 卷六华村立交材料、个人取证与听证裁决，以及最后30秒肃穆；修复资质通过后的继续按钮。
- 本地 `?review=1` 可自由切换全部关卡与任务，试填不写入正式学生记录。

### 检阅最新分支

```bash
git clone --branch feat/bot-joy-dev --single-branch git@github.com:Bot-Joy/1.git
cd 1
python scripts/dev-server.py --port 8898
```

打开 `http://127.0.0.1:8898/platform-v2/student.html?review=1`，使用右下角菜单检阅。不要打开根目录的旧 `index.html`。该本地地址仅在启动服务的电脑可用；跨设备分享需要另行部署或临时公网转发。老猴子是否使用实时服务取决于本地代理配置，未配置时显示离线模式。

面向高校交通安全工程项目式教学的「一案双境」双端实训平台原型（**V2.1 个人独立探究基线**）：

- **学生端（暗漆金墨沉浸修行）**：融合国风视觉美学与六卷异构交通安全审计实训，学生只填写姓名和学号即可进入课程，支持个人独立领题、过程留痕、单一 DeepSeek「老猴子」边界协同、打坐（禁字诀）无 AI 静思、四方异步评价与摘箍自动达标；卷四含国标规范完整阅读任务。
- **教师工作台（任课教师与行业导师）**：教学总览、学生成果、按本人席位评价、查看单个学生的四维个人画像；工作台不含平台管理功能。评价权重为 `AI 40% + 教师 30% + 行业导师 15% + 自评 15%`。

---

## 一、权威文档入口

章节协作制作请从 [设计与章节制作索引](docs/design/README.md) 进入：包含卷一代码取证基准、统一组件/桥接/资产规范、第三章分幕与状态说明。第三章本地验收结果及独立预览见 [REPORT.md](REPORT.md)，正式车企资料和评分量表仍待补齐。

新加入协作者请优先通读以下两份现行权威规范：

| 文档 | 版本与定位 | 内容概览 |
| :--- | :--- | :--- |
| [`ARCHITECTURE_V2.md`](./ARCHITECTURE_V2.md) | **V2.1 · 架构与历史方案归档** | 早期架构方案；当前教师工作台范围与四方评价以本文及 `docs/assessment.md` 为准 |
| [`DESIGN_AND_FRAMEWORK.md`](./DESIGN_AND_FRAMEWORK.md) | **v2.1 · 视觉与前端设计规范** | 一案双境美学法则、Design Tokens、全站唯一选中态「方案 D」、玄石微叩音效规范、美术资产流水线与双端页面母版 |

六关游戏设计原始需求文档：[《道安天命人教学智能体需求说明书（六个闯关小游戏）》](./docs/requirements/道安天命人教学智能体需求说明书（六个闯关小游戏）.docx)，原样归档于 `docs/requirements/`，供关卡玩法与需求查阅。

卷二最新实现与提交规则见 [卷二兼听拼图实现说明](./docs/chapter-2.md)：个人独立取证，成果仅上传供教师查看，不执行自评或 AI 评分；此项以最新确认优先于早期通用评分约定。

卷四最新流程见 [卷四把脉通衢实现说明](./docs/chapter-4.md)：信号交叉口选点、标准清单、综合安全隐患与事故诱发机理分析、处方及图文报告提交。已取消卷四打坐与地图图钉，真实调查资料和规范原文待补充。

卷六个人审计流程见 [卷六听证裁决实现说明](./docs/chapter-6.md)：复用卷一打坐代码，个人完成四色取证、查规、三方听证、四档裁决，最后在“铸安魂”内完成30秒肃穆与独立结语。登录后可通过 `platform-v2/student.html?chapter=6` 检阅；已载入华村立交背景PPT及四层问题链工作单，14题随取证、查规、听证、裁决与铸安魂分步出现；审计报告、设计说明、原始台账仍待补，见[资料缺项清单](./docs/chapter-6-materials.md)。听证角色为标明的教学脚本。

> **历史归档说明**：根目录下的 [`TECH_ARCHITECTURE.md`](./TECH_ARCHITECTURE.md) 与 [`SPEC_REFACTOR_ISSUES.md`](./SPEC_REFACTOR_ISSUES.md) 均为 2026-12-09 早期重构档案（已标注废止/归档头），涉及旧版四层工作单、生生互评、退回锁关、缩地青符等规则均已由 `ARCHITECTURE_V2.md` V2.1 取代，仅作历史参考，请勿作为新开发依据。

---

## 二、在线预览与本地启动

### 旧仓库在线预览

旧站位于另一个仓库，**不是当前分支的部署结果**。本分支学生端与教师端由 [GitHub Pages](https://bot-joy.github.io/1/) 提供；推送前端或静态构建脚本后由 Actions 自动更新。

### 本地一键预览

长期客户演示部署流程与 `demo.773769.xyz` 的 DNS 配置见 [GitHub Pages 部署说明](docs/customer-demo-deployment.md)。以下地址仅用于开发者本机启动，不是公网分享地址。

当前 `platform-v2/` 为零构建纯静态前端原型，在仓库根目录直接启动静态 HTTP 服务即可：

```bash
python scripts/dev-server.py --port 8898
```

启动后在浏览器打开：

- 学生端独立登录：`http://127.0.0.1:8898/platform-v2/student-login.html`
- 教师工作台登录：`http://127.0.0.1:8898/platform-v2/teacher-login.html`
- 内部演示导航索引：`http://127.0.0.1:8898/platform-v2/index.html`

### 原型演示账号速查（登录页均内置快捷填入）

| 端侧 | 角色 / 身份 | 演示账号 | 演示口令 | 登录后默认入口 |
| :--- | :--- | :--- | :--- | :--- |
| **学生端** | 陆青川（交通工程 2023 级 01 班） | `2023080412` | `daoan2026` | `student.html` |
| **学生端** | 沈知微（交通工程 2023 级 01 班） | `2023080403` | `daoan2026` | `student.html` |
| **学生端** | 陈思远（交通工程 2026 试跑班） | `2026090101` | `daoan2026` | `student.html` |
| **教师工作台** | 任课教师 · 吴佩洁 | `T202601` | `shuyuan2026` | `teacher.html#classes` |
| **教师工作台** | 行业导师 · 周正衡 | `E202608` | `shuyuan2026` | `teacher.html#eval` |

---

## 三、仓库核心目录与文件说明

```text
daoan-tianmingren/
├── README.md                      # 协作者指南与快速入口（本文件）
├── ARCHITECTURE_V2.md             # ★ 权威单一架构总纲（V2.1）
├── DESIGN_AND_FRAMEWORK.md        # ★ 视觉设计规范与前端框架（v2.1）
├── TECH_ARCHITECTURE.md           # [已过时] 早期架构草案归档
├── SPEC_REFACTOR_ISSUES.md        # [已归档] 早期需求边界梳理记录
├── platform-v2/                   # ★ 当前主交付平台（V2.1 双端独立登录原型）
│   ├── index.html                 # 内部演示导航索引页（双独立入口对照，不绕过登录）
│   ├── student-login.html         # 学生端独立登录页（暗漆金墨标题门 · 独立课程账号登录）
│   ├── teacher-login.html         # 任课教师 / 行业导师登录页（道安书院宣纸风）
│   ├── student.html               # 学生端 SPA（受登录守卫保护，端内与教师端绝对隔离）
│   ├── teacher.html               # 任课教师 / 行业导师工作台（成果评价与个人画像）
│   ├── ch1-wuzhou.js              # 卷一《五洲观澜 · 散云图鉴》独立七幕交互状态机与古海图组件
│   ├── data.js                    # 双端共享静态数据层（课程、六卷、法器、国标、材料、影神图）
│   ├── sfx.js                     # 零依赖 Web Audio 交互音效引擎（音色包 A · 玄石微叩）
│   ├── active-state-lab.html      # 导航选中态国风方案独立对比实验台
│   ├── sfx-lab.html               # 交互音效独立试听实验台
│   ├── graph-lab.html             # 知识与能力图谱视觉样式实验台
│   └── assets/                    # 定制 3K 地图、透明 PNG 六根图腾/书法、四阶立绘与白描卷轴
└── wukong-ui-refs/                # 界面视觉参考图库与离线画廊 gallery.html
```

> 注：仓库根目录早期文件（如 `index.html`、`daoan-hifi.html`、`prototype-ia*.html`、`game3d.js`、`stages.js`、`sfx.js` 等）属于 v0.1 前期探索原型，新功能迭代请统一基于 `platform-v2/` 与 `ARCHITECTURE_V2.md` 开展。

---

## 四、团队协作规范

1. **分支保护与 PR 合并流程**
   - **严禁直接向 `main` 分支强推或未评审直推**。
   - 每次开始新任务前先同步主干并切出独立功能/修复分支：
     ```bash
     git checkout main
     git pull origin main
     git checkout -b feat/ch2-shouwang
     ```
   - 分支命名建议遵循 `feat/<模块>`、`fix/<问题>`、`docs/<主题>`，完成后提交 Pull Request 经评审后合并至 `main`。
2. **模块化分工，减少单文件冲突**
   - `platform-v2/student.html` 与 `platform-v2/teacher.html` 当前为较大单文件页面，多人同时编辑极易产生合并冲突。
   - **请尽量按独立章节脚本或独立模块分工开发**：参照 [`platform-v2/ch1-wuzhou.js`](./platform-v2/ch1-wuzhou.js) 模式，将卷二～卷六的专属玩法、数据与渲染逻辑封装为独立 JS 文件（如 `ch2-*.js`～`ch6-*.js`），仅在主壳层保留最小挂载点。
3. **公开仓库（Public Repo）安全与卫生红线**
   - 本仓库目前为 **GitHub 公开仓库**，提交前务必执行 `git status` 与 `git diff` 自查：
     - **严禁提交任何真实 API Key、Secret、Token、私钥或 `.env` 文件**（如 DeepSeek Key 等须通过服务端环境变量注入）；
     - **严禁提交客户机密原件、未脱敏真实学生个人信息或未经授权的内部统计原档**；
     - **严禁写入含个人用户名的本机绝对路径**（如 `/Users/<name>/...`、`C:\Users\...`），文档与代码引用一律使用仓库相对路径；
     - 保持 `.gitignore` 生效，避免将 `.DS_Store`、临时日志、压缩包或备份文件纳入版本控制。
