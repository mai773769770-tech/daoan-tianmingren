# 道安天命人 · 交通安全审计师成长计划

面向高校交通安全工程项目式教学的「一案双境」双端实训平台原型（**V2.1 个人独立探究基线**）：

- **学生端（暗漆金墨沉浸修行）**：融合国风视觉美学与六卷异构交通安全审计实训，支持个人独立领题、过程留痕、单一 DeepSeek「老猴子」边界协同、打坐（禁字诀）无 AI 静思、三主体异步评价与摘箍自动达标。
- **教师 / 双师 / 管理端（道安书院宣纸治理）**：提供课程与独立账号管理、六关配置、个人任务与教学包核查、三主体评阅（`自评 20% + 双师 60% + AI 20%`）、四维能力星盘学情诊断与 DeepSeek 法器配额治理。

---

## 一、权威文档入口

新加入协作者请优先通读以下两份现行权威规范：

| 文档 | 版本与定位 | 内容概览 |
| :--- | :--- | :--- |
| [`ARCHITECTURE_V2.md`](./ARCHITECTURE_V2.md) | **V2.1 · 权威单一架构总纲** | 个人项目主流程、独立课程账号、三主体 `20/60/20` 评价规则、Stage Shell + 六关异构插件契约、数据库与后端演进设计 |
| [`DESIGN_AND_FRAMEWORK.md`](./DESIGN_AND_FRAMEWORK.md) | **v2.1 · 视觉与前端设计规范** | 一案双境美学法则、Design Tokens、全站唯一选中态「方案 D」、玄石微叩音效规范、美术资产流水线与双端页面母版 |

> **历史归档说明**：根目录下的 [`TECH_ARCHITECTURE.md`](./TECH_ARCHITECTURE.md) 与 [`SPEC_REFACTOR_ISSUES.md`](./SPEC_REFACTOR_ISSUES.md) 均为 2026-12-09 早期重构档案（已标注废止/归档头），涉及旧版四层工作单、生生互评、退回锁关、缩地青符等规则均已由 `ARCHITECTURE_V2.md` V2.1 取代，仅作历史参考，请勿作为新开发依据。

---

## 二、在线预览与本地启动

### 在线预览（GitHub Pages）

- **学生端独立登录入口**：https://mai773769770-tech.github.io/daoan-tianmingren/platform-v2/student-login.html
- **教师 / 平台管理端独立登录入口**：https://mai773769770-tech.github.io/daoan-tianmingren/platform-v2/teacher-login.html
- **内部演示导航索引**：https://mai773769770-tech.github.io/daoan-tianmingren/platform-v2/index.html

> 正式部署时学生端与教师端通过各自独立入口访问、互不暴露；未登录直接访问 `student.html` 或 `teacher.html` 将自动拦截跳转至对应登录页。

### 本地一键预览

当前 `platform-v2/` 为零构建纯静态前端原型，在仓库根目录直接启动静态 HTTP 服务即可：

```bash
python3 -m http.server 8899
```

启动后在浏览器打开：

- 学生端独立登录：`http://127.0.0.1:8899/platform-v2/student-login.html`
- 教师 / 管理端独立登录：`http://127.0.0.1:8899/platform-v2/teacher-login.html`
- 内部演示导航索引：`http://127.0.0.1:8899/platform-v2/index.html`

### 原型演示账号速查（登录页均内置快捷填入）

| 端侧 | 角色 / 身份 | 演示账号 | 演示口令 | 登录后默认入口 |
| :--- | :--- | :--- | :--- | :--- |
| **学生端** | 陆青川（交通工程 2023 级 01 班） | `2023080412` | `daoan2026` | `student.html` |
| **学生端** | 沈知微（交通工程 2023 级 01 班） | `2023080403` | `daoan2026` | `student.html` |
| **学生端** | 陈思远（交通工程 2026 试跑班） | `2026090101` | `daoan2026` | `student.html` |
| **教师 / 管理端** | 任课教师 · 陈明远 | `T202601` | `shuyuan2026` | `teacher.html#classes` |
| **教师 / 管理端** | 校外双师 · 周正衡 | `E202608` | `shuyuan2026` | `teacher.html#eval` |
| **教师 / 管理端** | 平台管理员 · 林致远 | `ADMIN01` | `shuyuan2026` | `teacher.html#admin-tools` |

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
│   ├── teacher-login.html         # 教师 / 双师 / 管理端独立登录页（道安书院宣纸风）
│   ├── student.html               # 学生端 SPA（受登录守卫保护，端内与教师端绝对隔离）
│   ├── teacher.html               # 教师 / 行业双师 / 平台管理端工作台（受登录守卫保护，含单向备课预览）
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
