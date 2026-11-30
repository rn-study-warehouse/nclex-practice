# NCLEX-RN 学习平台

给护理学生和 3 位学习伙伴用的私人学习平台：加密题库、护理手册、知识点总结、学习资料、视频课程、错题本、收藏夹、学习记录与全站检索。网站是纯静态文件，可以放在 GitHub Pages 上，不用服务器、不用数据库。

> 重要：这里的 5 道 MCQ/SATA 题与 65 道 NGN 题全部是**虚构的示例题**，不是任何真实题库的题目。不要把真实题库的题目放进来。

## 本站模块（登录后左侧导航）

| 模块 | 说明 |
|---|---|
| 题库与模拟考试 | 原有刷题功能：Tutor / Timed、分类筛选、判分、成绩统计、错题列表。 |
| NGN 专项训练 | 65 道自写 NGN 示例题：蝴蝶题、趋势题、矩阵、下拉填空、拖拽、高亮、选 N 项、排序、Unfolding Case Study（2 个病例）。只训练题型格式，不是 CAT 自适应模拟。 |
| 护理知识手册 | 自写基础护理文章（目前 2 篇：ABCDE 评估法、ADPIE 护理程序）。 |
| 知识点分类与总结 | 按题库类别整理的要点；Fundamentals、Pharmacology、Medical-Surgical 已有要点，其余类别建设中。 |
| 学习资料 | PDF / Word 资料清单（目前为示例条目，文件待上传）。 |
| 视频与课程 | 课程视频列表，原生播放器（目前为示例条目，视频待上传）。 |
| 错题本与收藏夹 | 错题来自做题记录；收藏只存题号。 |
| 学习记录与进度统计 | 总览：已做题数、正确率、各分类掌握度、学习天数、连续学习、最近 7 天。 |
| 全站检索 | 顶栏搜索框：查题目、手册、知识点、资料、视频，全部本地完成。 |

电脑端优先：桌面版为左右分栏布局（左侧模块导航 + 顶部工具栏）；手机版保持可用（导航变横条），本轮未做手机端优化。

---

## 文件清单（每个文件是做什么的）

| 文件 | 作用 |
|---|---|
| `index.html` | 学习平台页面：登录 + 应用外壳（顶栏、工具栏、左侧模块导航、各模块视图）。只引用本地文件。 |
| `owner.html` | Owner Tool（出题人工具）：在你自己的电脑上把 CSV 题目变成加密题库文件。只在本地运行，不联网。 |
| `css/app.css` | 刷题区样式：浅色 / 深色、手机排版、水印、打印隐藏。没有外部字体和图片。 |
| `css/layout.css` | 平台外壳样式：顶栏、工具栏、左侧导航、内容区、模块通用件（卡片、列表、统计条）。 |
| `js/crypto.js` | 加密层（浏览器和 Node 都能用）：AES-256-GCM、PBKDF2、生成用户 slot、解密题库。**v5 未改动。** |
| `js/data-loader.js` | 数据加载层：先读 `bank/manifest.json`（不缓存），再读它指明的最新题库文件。以后想换后端，只改这个文件，不用重做界面。 |
| `js/layout.js` | 布局层：顶栏 / 工具栏 / 左侧导航 / 内容区外壳、模块注册表、视图切换、全局搜索接线。不碰加密与题库。 |
| `js/modules/common.js` | 模块共用小工具：读本地 JSON / 文本、空状态提示。 |
| `js/modules/handbook.js` | 护理知识手册模块：读 `content/handbook/index.json`，打开文章。 |
| `js/modules/topics.js` | 知识点模块：读 `content/topics.json`，按分类显示要点。 |
| `js/modules/materials.js` | 学习资料模块：读 `content/materials/index.json`，按格式 / 分类筛选。 |
| `js/modules/videos.js` | 视频课程模块：读 `content/videos/index.json`，原生 `<video>` 播放。 |
| `js/modules/review.js` | 错题本与收藏夹模块：读本地进度与收藏（只存题号）。 |
| `js/modules/dashboard.js` | 学习总览模块：由本地进度算出统计数字。 |
| `js/modules/search.js` | 全站检索模块：查静态索引 + 内存里的已解密题目（只在内存里比对）。 |
| `js/app.js` | 刷题逻辑：登录、水印、计时、标记、收藏、Tutor / Timed 模式、判分、成绩统计、错题；另向其他模块提供只读桥 `window.NCLEXApp`（见“v5 改动说明”）。 |
| `js/ngn.js` | NGN 题型引擎（浏览器和 Node 都能用）：14 种题型定义、校验、按点计分、渲染。与 `js/crypto.js` 写法一致，不碰加密与数据加载。 |
| `js/modules/ngn.js` | NGN 专项训练模块：首页（病例 + 按题型练）、做题、交卷、成绩；NGN 错题进错题本，“重做”可跳回 NGN 做题。 |
| `js/owner.js` | Owner Tool 的逻辑：解析 CSV、检查口令长度、UPDATE / REVOKE、生成加密文件和 manifest。 |
| `tests/merge-bank.test.cjs` | 验证合并题库：4 位示例用户都能解锁，5 道 MCQ/SATA + 65 道 NGN（口令只从环境变量读，不在文件里）。 |
| `tests/ngn-v5.test.cjs` | jsdom 端到端冒烟测试：登录、NGN 首页、病例流程、14 种题型、错题本（需先装 jsdom，见文件头说明）。 |
| `private/merge-ngn-bank.cjs` | 一次性合并工具：把同步版的 65 道 NGN 题并进线上题库（UPDATE 语义，口令只从环境变量读；`private/` 不进仓库）。 |
| `content/handbook/index.json` | 手册目录（文章标题、分类、文件名、关键词）。 |
| `content/handbook/abcde.html`、`content/handbook/adpie.html` | 手册示例文章（自写）。 |
| `content/topics.json` | 知识点：按类别分的要点列表（自写）。 |
| `content/materials/index.json` | 学习资料清单（标题、格式、分类、文件名；文件为空时显示“待上传”）。 |
| `content/videos/index.json` | 视频课程清单（标题、分类、时长、文件名；文件为空时显示“待上传”）。 |
| `content/search-index.json` | 全站检索的静态索引（手册、知识点、资料、视频的标题与关键词；**不含任何题目原文**）。 |
| `manifest.webmanifest` | PWA 清单：应用名、独立显示、主题色、图标。只用相对路径。 |
| `sw.js` | Service Worker：只缓存应用外壳（`index.html`、`css/`、`js/`、`content/`）；题库文件（`bank/`）永远走网络、不缓存。当前 VERSION = '3'。 |
| `icons/icon-192.png`、`icons/icon-512.png` | PWA 图标（本地生成，无外部图片）。 |
| `bank/manifest.json` | 告诉网站“最新的题库文件是哪一个”。每次更新题库都要一起换掉它，避免浏览器用旧缓存。 |
| `bank/bank-45fcdc330f6c.json` | 加密后的题库文件（示例：5 道 MCQ/SATA + 65 道 NGN）。文件名里的 `45fcdc330f6c` 是内容 hash 的前 12 位，内容一变文件名就变。 |
| `.gitignore` | 告诉 Git 不要提交 `private/` 文件夹和任何明文输出。 |
| `private/sample-bank.csv` | 示例题目 CSV（明文，仅本地用，**不要提交**）。 |
| `private/users.json` | 示例用户和口令（明文，仅本地用，**不要提交**）。 |
| `private/README.txt` | 警告：不要提交 `private/` 文件夹。 |

公开仓库里只能有：代码（`index.html`、`owner.html`、`css/`、`js/`）、学习内容（`content/`）、加密题库（`bank/`）、`.gitignore`、`README.md`。`private/` 里的东西永远不要放进仓库。

### v5 改动说明（2026-11-30）

- 新增统一布局 `layout.js` + `layout.css` 与模块注册表；各模块独立文件，互不依赖。
- `js/app.js` 只做三处与数据流相关的改动（其余逻辑未动）：
  1. 新增 `window.NCLEXApp` 只读桥，供错题本、收藏夹、总览、搜索读取内存里的题目与本地进度；不经过网络，不改变存储格式。
  2. 新增两个与进度同模式的本地 key，只存题号数组：`nclex-favorites-<显示名SHA-256>`（收藏）、`nclex-mastered-<显示名SHA-256>`（已掌握，用于从错题本隐藏）。
  3. 防复制范围缩小到刷题区与登录页：题目与解析仍受保护；手册、知识点等自写学习内容改为允许选中与复制（便于查词、做笔记）。
- `js/crypto.js` 一个字未改；解密流程、UPDATE / REVOKE、进度格式均未动。
- 搜索不写任何明文题干进文件：题目搜索在内存里比对已解密的题目；`content/search-index.json` 里只有手册、知识点、资料、视频的标题与关键词。

---

## NGN 专项训练（2026-11-30 新增）

左导航“NGN 专项训练”：65 道自写虚构示例题（SAMPLE），覆盖 14 种 NGN 题型——Bow-Tie（蝴蝶题）5、Trend（趋势题）5、Matrix 单选 6 / 多选 6、Drop-Down Cloze（下拉填空）6 / Rationale（下拉推理）5 / Table（表格下拉）4、Drag-and-Drop in Table（拖拽表格）4 / Cloze（拖拽填空）4 / Rationale（拖拽推理）2、Highlight in Text（文本高亮）4 / Table（表格高亮）4、Multiple Response Select N（选 N 项）6、Ordering（排序题）4，另有 2 个 Unfolding Case Study（病例 A：心衰加重 ×6 题；病例 B：COPD 急性加重 ×6 题）。

- **题型是学的，题目是自写的。** 题型结构、格式与评分逻辑参考了一本 NGN 辅导书（Silvestri 等《Strategies for Student Success on the Next Generation NCLEX (NGN) Test Items》）的题型说明；书里的示例题一道都没抄，65 道题的病例、题干、选项、解析全部是新写的虚构内容。书只私下学习，不上站。
- **计分：** 多数题型按点给分（答对的点得分，答错不得分，不扣分）；下拉推理与拖拽推理无部分分，须整题全对才得分；矩阵每行独立计分；蝴蝶题按条件、行动、监测参数分别计分。每题标注六项临床判断技能之一（Recognize Cues 等）。
- **诚实说明：本站只训练 NGN 题型格式，不是 CAT 自适应模拟。** 本站没有自适应算法与校准题库，不能预测 NCLEX 考试结果。成绩页与模块首页都写明了这一点。
- **进度：** NGN 与 MCQ 共用同一套本地进度（只存题号 + 对错 + 日期）：满分算答对，其余算答错；按点得分本身只显示在反馈里，不存。NGN 错题进错题本，“重做”可跳回 NGN 做题。
- **加 NGN 题：** Owner Tool（`owner.html`）第 1b 栏粘贴 NGN JSON 数组（格式见 `js/ngn.js` 文件头），工具会校验；UPDATE 模式留空即保留旧题库里的 NGN 题，REVOKE 模式留空则新库不含 NGN 题。NGN 题与 MCQ/SATA 题放在同一个加密题库文件（`bank.ngn` 数组），同一把数据密钥、一次登录解锁。

---

## 使用方法（给非程序员的分步指南）

### 第 0 步：你需要什么

- 一台电脑，一个浏览器（Chrome / Edge / Firefox 都可以）。
- 一个 GitHub 账号（用来放网站）。
- 题目 CSV 文件，和 4 个人的姓名、口令（口令至少 12 个字符：用 5 个或更多随机不相关的词，或 16 个以上随机字符；不要用姓名、生日、电话号码或名言句子）。

### 第 1 步：准备题目（CSV）

1. 用 Excel 或记事本做一个 CSV 文件，列的顺序固定是：
   `id,type,category,stem,options,correct,rationale`
   - `id`：题号，例如 `Q001`，不能重复。
   - `type`：`MCQ`（单选）或 `SATA`（多选）。
   - `category`：类别，例如 `Fundamentals`、`Pharmacology`、`Medical-Surgical`。
   - `stem`：题干。
   - `options`：选项，用 `|` 分隔，例如 `选项A|选项B|选项C|选项D`。最多 5 个（A 到 E）。
   - `correct`：正确答案的字母，例如 `B`，多选例如 `A|C|E`。
   - `rationale`：解析。
2. 如果题干或解析里有英文逗号，要用英文双引号把整段括起来，例如 `"..., ..."`。
3. 把这个 CSV 文件保存在你电脑的一个文件夹里，**不要**放进要上传到 GitHub 的文件夹。示例见 `private/sample-bank.csv`（只在本地看）。

### 第 2 步：用 Owner Tool 生成加密题库（本地双击打开）

1. 在电脑上找到这个项目文件夹，双击打开 `owner.html`（它会在浏览器里打开，**不联网**）。
2. 第 1 栏“题目 CSV”：点“选择文件”选你的 CSV，也可以直接把 CSV 内容粘贴进文本框。
3. 第 2 栏“用户列表”：每行一位用户，格式是 `姓名,口令`，例如 `Ethan,（你的口令）`。口令少于 12 个字符会被拒绝。
4. 第 3 栏选模式：
   - **第一次建库**，或者**要撤销某个人**时，选 **REVOKE**：会生成一把全新的数据密钥，只给上面列出的人建 slot，没列出的人旧口令就失效了。
   - **只是加题 / 改题**，想让大家的口令继续有效时，选 **UPDATE**：先选择现有的题库文件（`bank/bank-*.json`），再输入一位现有用户的口令来解锁旧密钥；用户列表里只写**新增**的人（没有新人就留空），旧用户会自动保留。
5. 点“生成加密题库”。页面下方会出现两个下载按钮：下载题库文件（名字像 `bank-xxxxxxxxxxxx.json`）和 `manifest.json`。
6. 把这两个文件放进项目文件夹里的 `bank/` 文件夹，替换掉旧的题库文件（旧的 `bank-*.json` 可以删除），`manifest.json` 直接覆盖。

### 第 3 步：上传到 GitHub Pages（只描述步骤，不会自动做）

1. 在 GitHub 上新建一个**公开**仓库（Public），名字例如 `nclex-practice`。
2. 把项目文件夹里的文件上传到这个仓库：`index.html`、`owner.html`、`css/`、`js/`、`content/`、`bank/`、`.gitignore`、`README.md`。
   - **不要上传 `private/` 文件夹**，也不要上传任何 CSV 或写有口令的文件。上传前检查一遍：仓库里应该只有代码、学习内容和加密的 `bank-*.json`。
3. 在仓库的 Settings → Pages 里，把发布来源（Source）选为 `Deploy from a branch`，分支选 `main`，文件夹选 `/ (root)`，保存。
4. 等一两分钟，GitHub 会给一个网址。把这个网址发给 3 位学习伙伴，他们各自用自己的口令登录。
5. 以后每次更新题目：重复第 2 步生成新文件，上传替换 `bank/` 里的两个文件即可；大家的口令在 UPDATE 模式下不用变。

### 第 4 步：平时怎么用

- 打开网站，输入自己的口令，勾选使用须知（仅供个人学习，不复制、不转发），选 Tutor 或 Timed 模式，开始刷题。
- Tutor 模式：每题提交后马上看到解析。Timed 模式：全部答完、交卷后才看到解析和成绩。
- 刷题时：右侧是题目导航，可以跳题、标记；工具栏有计时器、标记、收藏、类别筛选；键盘 ← → 换题，F 标记本题。
- 左侧导航切换模块：手册、知识点、资料、视频、错题本与收藏夹、学习总览；顶栏搜索框可全站检索。
- 做完后能看到总分、每个类别的正确率和错题列表；学习总览页有各分类掌握度、学习天数、连续学习与最近 7 天记录。
- 退出点右上角“退出”，页面会刷新，内存里的题目和密钥就清掉了。
- 手机也可以用，按钮都够大；右上角可以切换浅色 / 深色。

### 如何添加新内容（不用改代码，只加文件 + 改清单）

- **新手册文章**：把写好的 HTML 片段放进 `content/handbook/`，再在 `content/handbook/index.json` 里加一行（id、标题、分类、文件名、关键词）。
- **新知识点**：直接改 `content/topics.json`，在对应分类的 `points` 里加要点；新分类加一个对象即可。
- **新学习资料**：把 PDF / Word 文件放进 `content/materials/`，在 `content/materials/index.json` 里加一行（标题、格式、分类、文件名、大小）。
- **新视频课程**：把 mp4 文件放进 `content/videos/`，在 `content/videos/index.json` 里加一行（标题、分类、时长、文件名）。
- **新模块**：新建 `js/modules/<名字>.js`，在文件里调 `NCLEXLayout.register({ id, title, group, icon, render })`，再在 `index.html` 里加一行 `<script src="js/modules/<名字>.js">`，并在 `index.html` 里加一个 `<section id="view-<id>" class="module-view hidden"></section>`；最后把新文件加进 `sw.js` 的 `APP_SHELL`（content/ 下的新文件不用加，Service Worker 会自动按 network-first 处理）。
- **搜索索引**：新内容加进 `content/search-index.json`（标题 + 关键词），题目不用加——题目搜索在登录后的内存里进行。

### 添加到手机主屏幕（PWA）

这个网站可以像 App 一样装到手机主屏幕上，之后点图标就能打开，不用每次输网址。题库始终需要联网才能读取，所以离线时只能看到登录页。

- **iPhone（Safari）：** 用 Safari 打开网站 → 点底部的“分享”按钮（方框加向上箭头）→ 往下划点“添加到主屏幕” → 点右上角“添加”。
- **Android（Chrome）：** 用 Chrome 打开网站 → 点右上角三个点菜单 → 点“添加到主屏幕”或“安装应用” → 按提示确认。
- **注意：** 微信内置浏览器可能不支持“添加到主屏幕”或安装 PWA，请用系统自带的 Safari（iPhone）或 Chrome（Android）打开再添加。

---

## 安全说明（请认真读）

- **口令就是钥匙。** 忘记口令 = 打不开题库，没有“找回口令”。请每个人把自己的口令记在安全的地方，不要发在群里。
- **水印和防复制只是“防君子”。** 刷题区会显示你的名字水印、禁止选中 / 复制 / 右键 / 打印，但截图是拦不住的。请大家自觉遵守“仅供个人学习，不外传”。手册、知识点等自写学习内容可以正常选中复制（便于查词、做笔记）。
- **不要把真实题库放进来。** 本站只适合放自己写的、或有合法来源的练习题。
- **不要把 `private/` 和口令传到网上。** 一旦传上去，等于把钥匙公开了，要立刻用 REVOKE 模式重建题库、换掉所有口令。
- **SATA（多选）判分规则：** 必须选对全部正确项、且不多选，才算答对，不给部分分。

---

## 自查（对照原要求逐条检查）

| 要求 | 是否做到 | 说明 |
|---|---|---|
| 纯静态文件，可放 GitHub Pages | ✅ 做到 | 只有 HTML / CSS / JS / JSON，没有后端。 |
| 不用外部脚本、字体、CDN、统计、API 调用；中国大陆零第三方请求 | ✅ 做到 | 所有 `src` / `href` 都是本地相对路径；已用 grep 检查 `index.html` / `owner.html` / `css/` / `js/` 里没有 `http` 链接、CDN、字体和分析代码。 |
| 只用虚构示例数据（5 道 MCQ/SATA + 65 道 NGN） | ✅ 做到 | 70 道题均为原创虚构题；NGN 题只学了辅导书的题型格式，书中示例题一道都没抄。 |
| 不在输出文件里放任何 API 密钥 | ✅ 做到 | 全仓库没有放任何密钥；已 grep 检查。 |
| 明文题目、口令列表、明文输出放在 gitignored 的 `private/` 里；提供 `.gitignore`；公开仓库只有代码 + 加密题库 | ✅ 做到 | `.gitignore` 忽略 `private/`、`*.key`、`*.csv` 等；已在临时 Git 仓库里验证 `private/sample-bank.csv` 和 `private/users.json` 会被忽略。 |
| 不部署、不推送、不发布 | ✅ 做到 | 本次只在本地建文件和做测试，没有执行任何部署 / push / 发布操作。 |
| Web Crypto only；AES-256-GCM，每次加密用新的随机 12 字节 IV，绝不重复使用 | ✅ 做到 | `js/crypto.js` 每次加密都调用 `getRandomValues(12)` 生成新 IV；测试确认三次加密的 IV 各不相同。 |
| 一把随机数据密钥加密题库；每人一个 slot：数据密钥 + 显示名加密在 slot 里，密钥由用户口令经 PBKDF2-SHA256 派生，随机 16 字节 salt，600,000 次迭代（OWASP 建议） | ✅ 做到 | `createSlot` 用 PBKDF2-HMAC-SHA256、600,000 次、16 字节随机 salt；slot 里加密的是 `{name, dataKey}`。 |
| 登录时对每个 slot 逐个尝试；失败只显示一条通用错误，并延迟约 800ms；不透露哪一步失败 | ✅ 做到 | `tryUnlock` 逐个试 slot，失败返回 `null`；界面在 800ms 后只显示“口令不正确，请重试。” |
| 解密后的题目和密钥只放内存；不写 localStorage、IndexedDB、Cookie 或日志；进度只按题号 + 结果保存 | ✅ 做到 | 题目和密钥只存在 `app.js` 的 `state`（内存）里，退出时刷新页面即清除；localStorage 只存 `nclex-progress-<hash>`（题号 + 对错 + 日期）、`nclex-favorites-<hash>` 与 `nclex-mastered-<hash>`（只存题号）和主题偏好。 |
| Owner Tool 是独立本地页面，零网络请求 | ✅ 做到 | `owner.html` 只引用本地 `js/crypto.js`、`js/data-loader.js`、`js/owner.js` 和 `css/app.css`。 |
| 口令少于 12 个字符要拒绝 | ✅ 做到 | `createSlot` 和 Owner Tool 的用户解析都会拒绝；Node 测试确认短口令被拒绝。 |
| UPDATE：保留旧数据密钥和 slot，只用新 IV 重新加密题库，用户口令不变；也可以加新人 | ✅ 做到 | UPDATE 模式用一位现有用户口令解锁旧密钥，复制旧 slots，只重新加密题库；用户列表里写新人即可。已在 Node 测试：UPDATE 后 4 位旧用户都能正常登录。 |
| REVOKE：生成新数据密钥，只给留下的人重建 slot | ✅ 做到 | REVOKE 模式生成新密钥，只为列表里的人建 slot；Node 测试：被去掉的用户旧口令失效，其余人正常。 |
| 输出文件名带内容 hash 或版本号；网站通过 manifest 加载最新文件，避免旧缓存 | ✅ 做到 | 文件名 `bank-<sha256前12位>.json`；`manifest.json` 指明最新文件；`data-loader.js` 用 `cache: 'no-store'` 读 manifest 和题库。 |
| CSV 结构：id,type,category,stem,options,correct,rationale | ✅ 做到 | Owner Tool 按此结构解析；示例 CSV 符合该结构。 |
| 登录后全屏平铺半透明名字水印，不可点穿，删掉后自动恢复 | ✅ 做到 | 水印 `pointer-events: none`，名字平铺 90 次；`MutationObserver` 发现水印被删改就重建。 |
| 登录时必须确认使用须知：仅供个人学习，不复制、不转发 | ✅ 做到 | 登录页有复选框，不勾选不能进入。 |
| 禁止选中、复制、剪切、右键、拖拽；打印时隐藏全部内容 | ✅ 做到（v5 有调整） | 刷题区与登录页仍拦截 copy / cut / contextmenu / dragstart，打印 CSS 隐藏全部内容；手册、知识点等自写学习内容改为允许选中复制（便于查词、做笔记），这是有意为之，不是漏洞。已注明：这只是威慑，拦不住截图。 |
| 顶栏（第 n / N 题、计时、标记）、左侧题号导航、中间题干选项、底部 提交 / 下一题 / 上一题 | ✅ 做到 | v5 改为：工具栏放第 n / N 题、计时、标记、收藏、类别筛选；题号导航移到刷题区右侧；底部仍有 提交 / 下一题 / 上一题；另有“交卷”按钮。键盘 ← → 换题，F 标记。 |
| Tutor（每题后看解析）和 Timed Test（做完后看解析）两种模式；按类别筛选；总分、每类正确率、错题列表 | ✅ 做到 | 均已实现。 |
| MCQ 和 SATA 判分；手机适配，点按目标 44px 以上；浅色 / 深色模式 | ✅ 做到 | 按钮最小 44px；小屏幕时导航变成横条；主题可切换并记住偏好。 |
| 数据加载层和界面分离，以后换后端不用重做界面 | ✅ 做到 | `js/data-loader.js` 是唯一知道题库从哪来的文件；`app.js` 只调用 `loadBankFile()`。 |

### 未能做到的地方

- **没有。** 上表所有要求都已实现并通过了 Node 测试（见下）。但有两点要提醒：
  1. Owner Tool 的 UPDATE 模式不能列出旧用户名单（因为名字是加密存在 slot 里的），所以加新人时请不要重复输入旧用户；如果不小心重复输入了同名用户，会多出一个重复 slot（登录仍能正常工作，只是多余）。
  2. 网站没有在真实浏览器里做过端到端点击测试（本次只做了 Node 加密测试、语法检查、文件内容 grep 检查和本地 HTTP 加载检查）。上传到 GitHub Pages 之前，请你自己在浏览器里打开 `index.html`（需要用本地服务器或上传后访问，见“已知限制”）试登一次。

### 已知限制

- 本地双击打开 `index.html` 时，浏览器可能因文件协议限制而读不到 `bank/manifest.json`（`fetch` 在 `file://` 下常被拦截）。这是静态网站的常见情况，不是 bug：用本地服务器打开（例如在文件夹里运行 Python 的简易服务器）或上传到 GitHub Pages 后即可正常使用。Owner Tool（`owner.html`）双击打开可以直接用，因为它不读任何文件，只等你选择文件。
- 水印、防复制、防打印都只是威慑手段，懂技术的人仍然可以绕过；真正的保护靠四个人自觉遵守使用须知。

---

## 测试结果（2026-11-29，Node）

- 银行文件结构校验通过。
- 4 位示例用户各自用自己的口令都能解锁，名字正确，5 道题完整恢复。
- 错误口令返回通用失败（`null`），不透露原因。
- 短口令（少于 12 字符）被拒绝。
- UPDATE：用新 IV 重新加密后，4 位旧用户口令全部继续有效。
- REVOKE：新密钥下，留下的 3 人正常登录，被去掉的人旧口令失效。
- 三次加密的 IV 各不相同。
- 全部 JS 文件语法检查通过。
- Grep 检查：公开文件（`private/` 之外）里没有示例口令、没有明文题干、没有外部 URL。
- `.gitignore` 已在临时 Git 仓库里验证：`private/sample-bank.csv` 和 `private/users.json` 会被忽略。
- 本地 HTTP 加载检查：`index.html` 和 `bank/manifest.json` 均返回 200，页面只引用本地文件。

## 测试结果（2026-11-30，v5 平台升级）

- 全部 JS 文件 `node --check` 通过（15 个文件：`js/crypto.js`、`js/data-loader.js`、`js/layout.js`、`js/app.js`、`js/owner.js`、`js/modules/*.js` 共 8 个、`sw.js`）。
- `js/crypto.js` MD5 与 v4 一致（`c187667ad969c753785a2740e0375adf`），一个字未改；`js/data-loader.js` MD5 也不变。
- jsdom 端到端测试（本地 `python http.server`，注入 Node WebCrypto，示例口令登录）：**52 项检查全部通过**，包括：
  - 登录页加载、示例口令登录成功、用户名与水印显示、8 个模块导航；
  - 5 道示例题完整、Tutor 判分（答对/答错均显示解析）、收藏切换、标记、分类筛选（Pharmacology 2 题）、键盘 ← → 换题；
  - 进度只存题号 + 对错 + 日期，收藏只存题号；
  - 手册 2 篇文章可打开、知识点分类与要点、资料 2 条（文件待上传）、视频 2 条（待上传）、错题本显示错题、收藏夹显示已收藏题、“重做”可跳回题库对应题目、总览统计（已做 2 题、正确率 50%）；
  - 搜索“ABCDE”找到手册条目，搜索“hand hygiene”找到题目 Q001，点击结果跳回题库；
  - 防复制：刷题区拦截 copy，手册区允许 copy；深色主题切换并记住偏好；
  - Timed 模式：提交按钮隐藏，5 题答完交卷显示成绩与错题列表；错误口令显示通用错误“口令不正确，请重试。”。
- Grep 检查：公开文件（`private/` 之外）里没有示例口令、没有明文题干、没有任何外部 URL（含 README）。
- `sw.js` 的 APP_SHELL 共 22 项，文件全部存在；全部 JSON（`content/*`、manifest、webmanifest）解析通过。
- 未在真实手机浏览器里验证：手机端只保留了原有排版与 ≤720px 媒体查询，未做本轮优化；上线前仍需三位同学真机实测（见任务书）。

## 测试结果（2026-11-30，NGN 移植）

- 全部 JS 文件 `node --check` 通过（`js/crypto.js`、`js/data-loader.js`、`js/ngn.js`、`js/layout.js`、`js/app.js`、`js/owner.js`、`js/modules/*.js` 共 9 个、`sw.js`、`tests/*.cjs`）。
- `js/crypto.js` MD5 仍为 `c187667ad969c753785a2740e0375adf`，`js/data-loader.js` 仍为 `ba4de97fe4499a9af8d608e965c1914c`，一个字未改；`js/ngn.js` 与同步版逐字节相同。
- 题库合并（UPDATE 语义：同一把数据密钥、同一组 4 个 slot、新 IV）：新文件 `bank/bank-45fcdc330f6c.json`（版本 2），4 位示例用户各自用自己的口令都能解锁，5 道 MCQ/SATA（题号不变）+ 65 道 NGN，NGN 校验 0 错误。
- jsdom 端到端冒烟测试（`tests/ngn-v5.test.cjs`，示例口令登录）：NGN 首页列出 2 个病例与 14 种题型；病例 A 6 道题全部满分并交卷；14 种单项题型各 1 道题全部满分；答错 1 道 NGN 题后错题本里出现该题，“重做”可跳回 NGN 做题。
- Grep 检查：公开文件（`private/` 之外）里没有示例口令、没有明文题干、没有任何外部 URL；题库文件里无明文题目。
- 未在真实手机浏览器里验证：上线前请 Ethan 在手机上实测登录一次，确认 NGN 模块能打开。
