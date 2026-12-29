# 学生端体验清晰度与 200MB 扩容本地预览验收报告（2026-12-29）

- **分支**：`mai773769770-tech/feat-student-ux-clarity`（仅本地提交，未 `git push`，未合入 `main`，未触碰成都服务器及 `8903/8905/8906/8910` 端口）
- **本地持久化预览地址**：`http://127.0.0.1:8915/platform-v2/student-login.html`（隔离目录 `/tmp/daoan-ux-preview-8915/`）
  - 演示学生账号：`2023080412` / `陆青川`（密码 `080412`，已通过教师端接口开启单人全关卡开放方便直达六卷试玩）
  - 演示教师账号：`T202601` / `吴佩洁`（密码 `shuyuan2026`）

---

## 一、四类学生实测痛点逐项治本清单

### 1. 上传扩容 50MB → 200MB + 2c2g 内存防线 + 上传进度条
- **后端**：`backend/config.py` 默认 `MAX_UPLOAD_MB` 由 `50` 升级至 **`200`**；`backend/routers/files.py` 与 `backend/storage.py` 维持 `128 KiB` 流式分块落盘与实时字节数截断（超限立即中断、删除 `.tmp` 临时文件并返回 `413 FILE_TOO_LARGE`）。
- **2核2G 防 OOM 守卫**：`backend/file_extractor.py` 在 `extract_submission_files()` 打开磁盘文件前新增 `size_bytes > MAX_READ_BYTES (20MB)` 快速跳过，确保 180MB 大 PPTX/PDF/MP3 只保留元数据，绝不读入内存。
- **Nginx & 部署脚本**：`deploy/aliyun/nginx-subpath.conf` 升级 `client_max_body_size 210m;`、`proxy_request_buffering off;`、`proxy_read_timeout 300s;`、`proxy_send_timeout 300s;`；同步更新 `deploy/aliyun/daoan-api.env.example` 与 `deploy/aliyun/setup-pg-and-swap.sh`。
- **前端 & 进度条**：全局清零 `50MB` / `20MB` 残留限制，卷一/卷二/卷三/卷四全部同步至 **200 MB**；`platform-v2/api-client.js` 新增基于 `XMLHttpRequest.upload.onprogress` 的 `onProgress(percent, loaded, total)` 回调（保留 `withCredentials = true` 与同构错误处理），`platform-v2/submission-store.js` 支持多文件聚合进度，卷一/卷二/卷三/卷四均展示实时进度条（百分比 + 已传 MB / 总 MB + “大文件上传中，请勿关闭或刷新页面……”）。

### 2. 主线清晰度 + 未完成项一键定位 + 按键直白解释 + 4 步首次新手引导
- **首页「当前主线任务卡」**（`platform-v2/student-ux-clarity.js` / `student-ux-clarity.css`）：在桌面端左上与移动端顶部清晰呈现当前主线卷次、本卷完成进度（如 `0/4 项 · 总 0/6 卷`）、可点击待办清单徽章与唯一最高权重主按钮（若六卷全呈卷但缺自评，自动切换为「去补全第 X 卷自评 →」）。
- **全六卷关内清晰步骤与缺项定位**：
  - 卷二、卷四、卷六新增顶部「本卷流程一览」状态条（`✓ 已完成` / `● 当前步` / `○ 待完成`）、1 行「本步做什么」提示、长说明轻折叠（`details.ux-step-guide`）；
  - 卷一、卷二、卷三、卷四、卷五、卷六均支持**未完成项具体清单 + 点击直达对应步骤/表单并闪烁高亮**（`.ux-missing-panel` + `.ux-locate-flash`）。
- **古风按键直白解释 + 首次 4 步轻气泡引导**：
  - 顶栏六大模块增加极简直白副标与悬停/聚焦说明气泡（`修养·成长自评`、`法器·AI助手`、`装备·国标规范`、`材料·文献资料`、`影神图·数据图鉴`、`设置·主题账号`）；
  - `chapter-pack.js` 随身行囊与 `monkey-dialog.js` 悬浮老猴子全面补充直白功能说明；
  - 首次进入 `student.html` 自动弹出 4 步聚焦引导（① 主线任务卡 ② 六卷地图 ③ 顶栏与行囊/素纸模式 ④ 老猴子 AI），按账号存入 `localStorage` 只弹一次，顶栏新增 `? 新手指引` 随时重看。

### 3. 双主题切换（提亮玄墨沉浸 ⇄ 素纸阅读）全六卷实时穿透
- **`platform-v2/theme-paper.css`**：
  - 默认「玄墨沉浸」系统提亮背景、卡片、正文与次要文字对比度（WCAG AA+）；
  - 新增「素纸阅读（浅色模式）」沿用教师端暖宣纸美学（`#f5f0e5` / `#fbf8f1` + 深墨 `#1f1a16` + 青黛 `#2d5c4e` + 朱砂 `#a83226`），在首页顶栏、关内行囊顶栏、设置页、学生登录页均可一键切换并持久化；
  - 通过 `data-theme="paper"` 与 `postMessage({ type: 'daoan:theme' })` 实时穿透全部 6 卷（含卷一、卷三、卷五与打坐 iframe 子页面）、随身行囊、老猴子抽屉、古卷轴门槛与四方评价工作台。

---

## 二、自动化测试与三视口实拍审图记录

### 自动化验证结果
- `pytest -q backend/tests/test_backend.py`：**63 passed**（原 62 项 + 新增 200MB 默认上限、流式超限 413 零残留拦截、180MB PPTX/MP3 提取器零磁盘读取 OOM 守卫测试，全程开启 `PRAGMA foreign_keys=ON`）
- `tests/assessment-proxy.py`：**6 passed**
- `tests/deepseek-proxy.py`：**7 passed (1 skipped)**
- JS 语法检查（JavaScriptCore）与内联 `<script>` 校验：**全部通过**
- `git diff --check`：**0 警告**；`student-login.html` 与全部新增模块：**0 内联 `onclick`**
- 浏览器控制台错误（全流程涵盖首页、双主题、卷一/二/三/五 iframe 与三视口）：**0 JS 报错**，**0 横向溢出**

### 三视口实拍截图归档（已逐张肉眼审看）
| 截图 | 视口 | 验证重点 |
| --- | --- | --- |
| `01-home-dark-onboard-1500.png` | `1500×863` | 提亮玄墨首页 + 当前主线任务卡 + 首次 4 步轻气泡引导 + 顶栏直白副标 |
| `02-home-paper-1500.png` | `1500×863` | 素纸阅读（暖宣浅色）首页，主线卡与六卷土地庙零遮挡，对比度清晰 |
| `03-home-dark-1305.png` | `1305×863` | 提亮玄墨中屏适配 + 顶栏按键悬停气泡，0 横向溢出 |
| `04-ch2-submit-dark-1500.png` | `1500×863` | 卷二流程一览条 + 200 MB 上传提示 + 实时上传进度条 + 9 项可点击缺项清单 |
| `04b-ch2-locate-flash-1500.png` | `1500×863` | 点击卷二缺项自动跳转至「一 · 四类取证」并红框闪烁高亮目标线索卡 |
| `05-ch1-paper-pouch-1500.png` | `1500×863` | 卷一 iframe 素纸浅色穿透 + 随身行囊展开（全部工具直白副标） |
| `06-ch3-paper-iframe-1500.png` | `1500×863` | 卷三 iframe 素纸浅色穿透（资质门槛古卷轴清晰可读） |
| `07-ch5-paper-iframe-1500.png` | `1500×863` | 卷五 iframe 素纸浅色穿透（资质门槛古卷轴清晰可读） |
| `08-home-paper-mobile-390.png` | `390×844` | 移动端素纸首页，当前主线卡置顶不遮挡六卷列表，0 横向溢出 |
| `09-ch2-paper-mobile-390.png` | `390×844` | 移动端素纸卷二流程条 + 折叠作业要求 + 200 MB 上传区，0 横向溢出 |
