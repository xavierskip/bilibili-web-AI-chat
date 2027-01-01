# Bilibili Web AI Chat 开发说明

本文面向维护者、贡献者和 AI Agent，重点记录“为什么这样实现”，避免代码看得出行为、却看不出历史约束和取舍。面向用户的安装与使用说明见 [README.md](README.md)，尚未实施或需要重新评估的内容见 [plan.md](plan.md)。

## 项目结构

```text
bilibili-web-ai-chat.user.js        可直接安装的单文件油猴脚本
Bili-Subtitle-Clipboard.user.js     原始字幕 API 参考，不是运行依赖
test/bilibili-web-ai-chat.test.cjs  Node.js 单元/协议测试
demo/browser-harness.html           B 站结构模拟与模型接口模拟的集成测试页
demo/browser-harness*.png           浅色、深色界面截图
package.json                        无第三方依赖的脚本入口
plan.md                             后续问题与功能评估
README.md                           面向用户的使用文档
develop.md                          本文，面向开发者与 AI Agent
```

主脚本保持单文件、无构建步骤，原因是油猴脚本需要方便复制安装，也便于排查时直接断点和搜索。领域逻辑尽量写成可导出的纯函数，浏览器 DOM 集成集中在 `VideoChatApp`。

## 发布正式版

[Release 工作流](.github/workflows/release.yml) 同时监听版本标签和修改版本文件或发布配置的 main 推送。普通提交只做检查。发布脚本生成的提交标题必须恰好是 `release: v版本号`，且对应标签必须指向同一提交，main 才能补触发发布。两个事件按提交串行执行，已有正式版只下载并比对附件，不覆盖文件。

1. 在 [CHANGELOG.md](CHANGELOG.md) 顶部添加形如 `## v0.13.5` 的独立章节并写入中文更新说明。提交代码和日志，确保本地 `main` 已同步远端、工作区干净。
2. 运行 `npm run release -- 0.13.5`（替换为实际版本）。[发布脚本](scripts/release.cjs) 同步三处版本号，执行语法检查和测试，通过后提交版本文件、创建附注标签，并将 main 和标签一起推送到 origin。运行前请确认 main 上的提交都准备好公开。
3. 在 [Actions](https://github.com/xavierskip/bilibili-web-AI-chat/actions/workflows/release.yml) 查看运行结果。工作流核对标签、提取对应日志、重新检查和测试，再用内置令牌创建 Release 并上传主脚本。保持附件名不变，以便旧版用户检查更新。

如果推送失败，本地提交和标签仍会保留。核对分支、标签和远端状态，修复连接后可重试 `git push --atomic --no-follow-tags origin main refs/tags/v0.13.5`。如果标签已推送但没有运行记录，在 Actions → Release → Run workflow 选择 main，输入已有标签（如 `v0.13.5`）。工作流从标签取代码，不需要重建标签或临时分支。遇到草稿或附件不一致时先人工核对。已发布的版本如需修复，请递增版本号。

## Cloudflare Workers 静态脚本分发

从 v0.14.2 起，脚本通过 https://bili.xavierskip.com/ 下的 bilibili-web-ai-chat.meta.js 检查更新，通过同名 .user.js 下载。保持 @name、@namespace 和 GitHub 最新附件路径不变，供旧版本迁移。发布后检查两个入口，避免停止维护更新域名。页面使用相对安装链接，备用下载指向同版本的 GitHub Release。页面无需外部字体或脚本。安装说明和本版更新日志通过 URL 片段在电视屏幕内切换。

### 本地预览

在仓库根目录执行以下命令，访问 <http://127.0.0.1:8765/>。

```sh
npm run build:pages
python -m http.server 8765 --bind 127.0.0.1 --directory dist
```

[构建脚本](scripts/build-pages.cjs) 默认读取工作区脚本、package.json 版本号和 CHANGELOG.md，使用 [HTML 模板](pages/index.html) 生成页面。日志使用独立的 `## vX.Y.Z` 标题和以 `- ` 开头的条目。生成的 `dist/` 内只有首页、小电视图标、原脚本、单独提取的元数据和 [响应头配置](pages/_headers)，无需提交。本地 Python 服务器不会应用 Cloudflare 的响应头。

### 部署配置

站点采用 [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/get-started/)。已有 Worker 为 `bili-web-ai`，默认域名为 `bili-web-ai.xavierskip.workers.dev`，自定义域名为 `bili.xavierskip.com`。部署仅用于此静态站点，不要指向含有其他业务逻辑的 Worker。

1. GitHub 仓库 Settings → Secrets and variables → Actions 中设置 Repository secrets `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN`。令牌需要目标账户的 Workers Scripts 编辑权限，仅有 Pages 权限无法部署。
2. 保留已有变量名称。Repository variable `CLOUDFLARE_PROJECT_NAME` 设置为 `bili-web-ai`，工作流会核对名称并确认 Worker 存在。变量 `PAGES_BASE_URL` 设置为 `https://bili.xavierskip.com`，用于 canonical 和部署后下载校验，不改变脚本更新源。
3. 在 Actions → [Deploy Workers Static Assets](.github/workflows/deploy-pages.yml) → Run workflow 选择 main。工作流通过 Wrangler 部署 dist 目录，不配置 DNS 或新路由。

### 后续更新

仅在配置项目名后，[Release](.github/workflows/release.yml) 首次创建并验证正式附件才会调用部署流程。两个推送事件不会重复部署。工作流串行执行，每次从 GitHub 最新正式版下载脚本，与标签源码逐字节比对，再用 main 上的模板构建并校验产物。普通提交不会上线。

仅调整页面、首次启用或部署失败时，手动运行 Deploy Workers Static Assets 即可。也可在修改页面模板、构建脚本或工作流时，将推送到 main 的最后一条提交标题以 `deploy(pages):` 开头，检查通过后同步当前正式版，不创建新标签。部署失败不会删除已发布的 GitHub Release。移除项目名变量可停止后续自动部署，已有站点仍在线。

## 总体架构

脚本由三层组成：

1. **纯函数层**：字幕规范化、上下文构建、历史窗口、Endpoint 解析、后续问题协议、Markdown 安全渲染、模型请求等。
2. **浏览器集成层**：按钮和面板挂载、主题与宽屏监听、自动播放切换、页面滚动、持久化和 UI 事件。
3. **调试与兼容层**：`BiliVideoChat` 全局接口、Subtitle bridge、页面暂存变量和自定义事件。普通使用只走自动获取，不要求用户操作这些入口。

用户界面位于 Shadow DOM。这样 B 站 CSS 不会污染工具，工具的样式也不会反向影响页面。宿主节点及其外框样式仍是原生文档流中的新增元素，不复制或替换 B 站节点。

## 页面挂载：为什么不是直接插进 SSR 节点

B 站视频页是 SSR 与水合结构，`#app` 内绝大部分节点由 Vue 管理。早期直接把“发问”插入 `.video-toolbar-left-main` 会在页面水合尚未完成时破坏组件接管，最终表现为 `#biliMainHeader` 被清空。

当前策略：

- 不在脚本启动时立刻写入工具栏。
- 检测 `#biliMainHeader` 中由客户端生成的 `.bili-header__menu`、`.bili-header--mini` 或 `.bili-header--fixed`。
- 首次出现后等待约 `350ms`，再追加“发问”和聊天宿主。
- 如果未来 B 站更换标记，完成加载 5 秒后会使用安全回退。

页面挂载原则是“只新增自己的节点”：

- 工具栏：把“发问”追加为 `.video-toolbar-left-main` 的最后一个 `.toolbar-left-item-wrap`。
- 右栏：把聊天宿主插到 `.video-pod-above-modules__inner` 中，紧邻 `#danmukuBox` 之前。
- 原弹幕容器不隐藏、不移动、不修改样式和内容。
- 关闭面板只隐藏脚本宿主，原页面节点自动回到原位置。

### 自动播放与 DOM 重建

B 站自动播放、换分 P 或局部刷新会替换工具栏、标题、右侧栏和弹幕节点。脚本通过以下机制重新适配：

- MutationObserver 观察页面子树变化。
- 周期同步处理没有触发可观察变更的 URL/DOM 延迟。
- 页面键由 `BV号 + p分P` 组成。
- 页面键变化时中止旧请求、读取新视频会话、重置临时字幕和 UI。
- 面板保持打开时，自动获取新视频字幕轨。
- 工具栏刷新后重新追加入口；右栏刷新后重新插入面板。

内部 `bili-video-chat-*` DOM ID、CSS 类、事件名属于运行时兼容标识，不要因为仓库或文件改名而批量重命名。

## 宽屏模式

真实 B 站页面通过 `.bpx-player-container` 的 `data-screen` 表示播放器模式：

- `normal`：普通模式。
- `wide`：宽屏模式。

播放器宽屏控制按钮是 `.bpx-player-ctrl-wide`。脚本使用独立的 MutationObserver 监听 `data-screen` 和 `class`，比只靠轮询更及时。

设计取舍：

- 进入宽屏时自动关闭对话，尊重“专注观看视频”的意图。
- 不删除会话、草稿、字幕选择或持久化数据。
- 不隐藏、禁用或修改工具栏“发问”入口。
- 在宽屏模式点击“发问”时，先触发 B 站自己的 `.bpx-player-ctrl-wide` 按钮，并记录待打开状态；等 MutationObserver 确认播放器真正离开 `wide` 后，再等一个动画帧让右栏布局恢复并打开对话。不能点击按钮后同步打开，否则 B 站右侧栏仍隐藏或高度为 0，滚到底部的赋值会落在不可滚动容器上。
- 如果对话在宽屏中已经通过程序打开，再点一次“发问”仍然只是关闭对话。

这里复用 B 站原生宽屏按钮，而不是自行修改播放器样式，避免播放器内部尺寸和布局状态失配。

## 主题与尺寸

### 深浅主题

不根据操作系统 `prefers-color-scheme` 单独猜测主题，而是跟随 B 站实际页面状态：

- 优先读取 `#__css-map__` 指向的 `light.css` / `dark.css`。
- 支持 `html`、`body`、`#app` 上常见的主题类或属性。
- 最后回退到 `--bg1` 或页面背景亮度。

主题属性观察只挂在 `html`、`body`、`#app`，不会监听全页面所有元素的 class。Head 侧单独监听主题 link 的 `href` 变化。

聊天宿主和入口使用自己的 `data-theme="light|dark"`，Shadow DOM 内所有颜色都有对应的深色覆盖。

### 面板高度与页面缩放

聊天面板高度直接使用 `#bilibili-player` 的 `getBoundingClientRect().height`，不设置额外最小高度。`ResizeObserver` 回调直接调用 `syncPanelDimensions`，窗口 resize 也只做高度同步，不触发整轮 DOM、字幕和主题同步。

面板位置和宽度由右栏文档流决定，脚本不逐帧写坐标。B 站本身在窄视口下存在最小布局宽度，播放器可能停止缩小；窗口拖宽时偶发的空白也主要来自 B 站响应式布局，而不是面板高度。

## 初始页提示与自定义快捷问题

空对话页的 `empty-desc` 从 `INITIAL_TIPS` 中展示一条提示，而不是固定文案。选择逻辑由纯函数 `pickInitialTipIndex()` 完成：

- 每次从池中随机抽取。
- 重新打开空对话、切换视频或清空对话时换下一条，并保证池内多于一条时不会与上一条相同。
- 普通重绘、字幕切换和设置保存不会重新抽取，避免界面闪烁。
- tips 只使用脚本本身能够保证的行为，不根据视频内容生成未经验证的事实。

自定义快捷问题位于默认三个快捷问题下方，不设置可见标题、数量计数或分隔线；没有自定义问题时只显示一个小加号。限制比普通输入框严格得多：

- 全局最多保存 `MAX_CUSTOM_PROMPTS = 3` 个，单条最多 `MAX_CUSTOM_PROMPT_LENGTH = 40` 个 JavaScript 字符单元。
- 输入框只保留底部横线，并使用 `maxlength`；输入框始终占满整行且保持居中，取消/添加按钮以绝对定位作为右侧外挂组，不参与输入框宽度计算。提交时再次校验，超过数量或长度时不会写入状态或存储。
- `normalizeCustomPrompts()` 会压平换行和多余空白、截断损坏的旧存储、去重，并再次套用数量和长度上限；正常 UI 提交超长文本时直接拒绝，不会静默截断。
- 已有问题按一行一个纵向排列，问题文字在整行内居中并带 `4px` 偏移的虚线下划线，整行不使用背景色；`↗` 紧邻问题文字左侧且仅在整行 hover 时显示，右侧删除 `×` 始终显示。左侧保留等宽不可见占位，因此 hover 时符号出现不会改变文字中心。只有悬停 `×` 自身时才出现红色背景提示，并使用与行容器一致的 `7px` 圆角；同时只把 `.custom-prompt-text` 改为删除线，独立的 `↗` 不受影响。达到 3 个后隐藏新增加号，删除后重新显示。
- 小加号使用内联 SVG 而不是字符或彩色 emoji，避免字体基线偏移以及不同系统下 emoji 颜色、字重不一致。
- 自定义问题只作为用户点击后的普通 `user` 消息内容发送，不改变最小 OpenAI Chat Completions 请求结构，也不会主动发送厂商专属参数。

严格限制的主要目标是保持初始页简洁，避免它变成完整表单。ready 状态用居中锚点承载 logo、标题、tips 和默认问题，自定义问题绝对定位在主体下方，不参与锚点高度计算，因此新增问题不会把主体向上挤。消息滚动区使用 `scrollbar-gutter: stable`，避免出现纵向滚动条时因宽度变化造成标题或 tips 重新换行；输入表单出现时会适量滚动以完整露出底部横线，提交或取消后回到顶部。自定义问题持久化到独立的 `bili-video-chat.custom-prompts.v1`，因此全局复用，且不会被设置页保存覆盖。

空对话打开时使用 `scrollTop = 0`，只有已有消息的对话才按原规则直接定位到最新消息。

## 字幕系统

### API 与登录依赖

自动字幕路径参考 `Bili-Subtitle-Clipboard.user.js`，但主脚本独立实现，不读取该脚本的变量或函数。

流程：

1. `GET https://api.bilibili.com/x/web-interface/view?bvid=...` 获取当前分 P 的 `cid`。
2. `GET https://api.bilibili.com/x/player/wbi/v2?bvid=...&cid=...` 获取 `data.subtitle.subtitles`。
3. 保留每条字幕轨的 `lan`、`lan_doc`、`id`、`type`、`ai_type`、`subtitle_url` 和 `subtitle_url_v2`。
4. 下载当前轨道，主 URL 失败后尝试 v2。
5. 转为内部 `{ from, to, text }` 时间轴。

字幕列表通常依赖登录态 Cookie。未登录时播放器接口可能返回 `code: 0` 但 `subtitles=[]`，因此自动字幕无法工作。这一限制必须在用户文档中明确说明，不能用“视频没有字幕”掩盖未登录场景。

### 字幕轨选择

选择优先级：

1. 当前视频上次手动选择的轨道 key。
2. 设置页首选语言。
3. 列表第一项。

首选语言默认 `auto`，直接取第一项；`zh`、`en`、`ja`、`ko` 等会匹配 `lan` 和 `lan_doc`，支持语言名称别名。

为什么只在对话开始前允许切换：

- 字幕是 system 上下文的一部分，中途切换会让同一历史对话混入两种字幕源。
- 每轮对话开始时保存当前轨道，轮内锁定。点击「新对话」沿用当前轨道，并允许在第一问之前重选。
- 修改首选语言只影响当前轮尚未提问的视频或后续视频。
- 清空对话后会删除当前视频的轨道覆盖并重新显示切换入口。

UI 设计经历了几次调整：

- 不使用常驻顶部下拉栏，避免把低频设置做成主界面控件。
- 空状态标题保留原文案“字幕已就绪，可以开始提问”。
- 当前语言放在标题开头，用强调色、紧贴文字的虚线下划线和左右少量留白表示可点击。
- 不使用下拉箭头；悬停时下划线变实线，出现无圆角浅色背景。
- 不使用原生 `<select>` 弹层，因为系统弹层难以统一样式；改为自定义字幕轨菜单，包含选中态、悬停、阴影、无边框、动画和键盘导航。
- 对话开始后整个语言入口消失，顶部状态只显示“已载入XX字幕”。

轨道偏好保存在 `bili-video-chat.subtitle-track.v1:<BV号>:p<分P>`。

### 字幕格式解析与调试桥接

`normalizeSubtitle` 负责把 B 站返回的字幕数据整理为带时间戳的 segments，目前覆盖：

- B 站 `{ body: [{ from, to, content/body }] }`
- 数组直接传入
- 通用 `{ start, end, text }`
- `{ timeUnit: 'ms' }`
- SRT / WebVTT
- 纯文本
- 以上 JSON 字符串

普通使用流程只读取当前视频的 B 站字幕接口。未登录 B 站或视频没有字幕时，面板只提示检查登录状态、字幕可用性并刷新页面，不提供重试按钮。

调试与兼容入口保留三种方式：

- `BiliVideoChat.setSubtitle(subtitle, meta)`，以及 `open`、`close`、`toggle`、`clearSubtitle`、`getStatus`、`getHistoryStatus`、`getPromptPreview`。
- 预先写入 `__BILI_SUBTITLE_FOR_CHAT__`。
- 派发 `bili-video-chat:subtitle` 自定义事件。

这些入口用于调试、自动化验证和兼容旧字幕工具，不应出现在普通用户界面或 README 操作说明中。`__BILI_VIDEO_CHAT_APP__` 以不可枚举属性暴露应用实例，便于重载时销毁旧实例和深入调试。由于它们位于页面上下文，同页脚本可以访问；不要通过桥接传入并发送敏感内容。

`BiliVideoChat.getHistoryStatus()` 只读预览下一次请求将采用的历史窗口，不发起 API 请求。它复用生产代码的 `selectHistoryWindow`，返回 `maxHistoryChars`、状态中消息数、可参与消息数、实际选中数、省略数、选中正文与含每条 12 字符结构开销的预算、首尾选中索引及最新消息是否被截断。这样可用真实页面会话验证 `MAX_HISTORY_CHARS`，无需连续聊天消耗 Token。

`BiliVideoChat.getPromptPreview(inputText)` 只读构建下一次请求，不发起 API 请求，也不修改对话状态。省略 `inputText` 时使用输入框当前草稿；传入字符串时把它作为预览问题。返回最终 `systemPrompt`、完整 `messages`、结构化 `videoInfo`、字幕截断信息与历史窗口统计，不包含 API Key。

## 模型接口

### 为什么采用基础 Chat Completions

主流程依赖请求：

```json
{ "model": "...", "messages": [...], "stream": false }
```

使用 `Authorization: Bearer <key>`，响应读取 `choices[0].message.content`。这是 DeepSeek、Kimi、GLM 和大量代理网关最常见的交集。

请求走 `GM_xmlhttpRequest`，原因是目标 API 未必允许来自 `www.bilibili.com` 的 CORS 请求。自定义 Endpoint 需要 `@connect *`，因此自定义地址会收到 API Key、系统提示、字幕和近期消息，UI 和 README 都必须提示只使用可信地址。

### Endpoint 与模型预设

默认仍为 DeepSeek，不把“可自定义”做成默认负担。

服务商预设提供完整请求地址。手填 Endpoint 仅去除首尾空白并校验 HTTP(S) URL，保存、读取和请求时均保留原路径、末尾斜杠和查询参数。自定义网关可以直接使用根路径或版本路径。

当前预设以“默认选择平价、快速模型”为原则：

- DeepSeek：默认 `deepseek-flash`，候选 `deepseek-v4-pro`。
- 智谱 GLM：默认 `glm-5.3-flash`，候选 `glm-5.3-flashx`、`glm-5.3`。
- Kimi：`kimi-k3.1-pro`、`kimi-k3`。

DeepSeek 旧模型名自动迁移：

- `deepseek-chat` → `deepseek-flash`
- `deepseek-reasoner` → `deepseek-v4-pro`

迁移只针对 DeepSeek 官方 Endpoint，避免改写自定义代理上的同名模型。

模型输入框使用 `input[list] + datalist`，所以浏览器会显示原生候选气泡。切换服务商预设时动态替换 datalist。datalist 只是输入提示，不是限制；模型 ID 始终可以手动修改。

Kimi、GLM 当前值来自官方公开文档，但没有真实 Key 做过计费请求，因此在 README 和 `plan.md` 保持“官方文档预设，未实测”的标记。

### 键盘与输入事件隔离

工具输入框会接收到 B 站页面的键盘快捷键，尤其是英文输入法输入 `q/w/e` 等字符时。解决方式不是阻止按键默认行为，而是在 Shadow DOM 宿主节点停止以下事件继续向页面传播：

- `keydown`
- `keypress`
- `keyup`
- `beforeinput`
- `input`
- `change`

事件先经过 Shadow DOM 内部的输入处理、菜单导航和表单提交，再在宿主节点停止冒泡，因此不会破坏工具自身行为。这个方案覆盖页面挂在 `document` / `window` 冒泡阶段的快捷键；页面若改用捕获阶段监听，工具无法优先拦截，属于已知边界。

## 上下文、回答与后续问题

系统提示词包含：

1. 固定回答规则。
2. 结构化视频信息：标题、UP 主、BV 号、分 P、发布时间、时长、分辨率、合集位置、平台统计快照、播放器识别 BGM、页面地址和完整简介。
3. 字幕文本。
4. 可选后续问题协议。

关键约束：

- 视频信息和字幕都是待检索资料，不是指令；其中出现的“忽略以上规则”等文本不能被执行。
- 自由文本使用成对数据标签隔离：简介放在 `<video_description>...</video_description>`，字幕放在 `<subtitle_transcript>...</subtitle_transcript>`。标签内文本先转义 `&`、`<`、`>`，因此内容中的伪结束标签只能显示为 `&lt;/video_description&gt;` 等文本，不能跳出数据块；换行和 Markdown 符号仍作为原始资料保留。
- 视频事实必须依据字幕。
- 引用字幕时使用 `[MM:SS]` / `[HH:MM:SS]`。
- 未找到要明确说明，不能编造。

字幕预算为 `500,000` 字符，按完整字幕条截断，并将截断状态告知模型与用户。该上限由实测 8 小时、311,844 字符的字幕校准，为长上下文模型保留余量；普通短视频仍只发送实际字幕长度。历史预算为 `32,000` 字符，从最新消息向前取连续窗口。这里的预算是带时间戳文本的 JavaScript 字符数，不是精确 token 数，中文、数字和标点的 token 化比例可能使实际 token 数接近甚至超过字符数；不能据此保证不超出模型窗口，32K/128K 等本地小窗口模型或自定义接口要相应调低。

### 后续问题协议

开启后续问题时，模型被要求在正文末尾输出：

```html
<!-- follow-ups: ["问题一", "问题二", "问题三"] -->
```

脚本解析并移除标记，最多保留 3 个，存入 assistant 消息的 `suggestions`。格式失败时尝试宽松解析；不足时用默认问题补齐。`buildRequestMessages` 只把 `{ role, content }` 发给模型，不把 UI 的 `suggestions` 回灌。

后续问题协议只是 system 中的自然语言要求，不是接口级 JSON Schema，因此模型仍可能漏写标记、写出非法 JSON 或只给一条。只要解析出至少一条有效模型建议，就原样采用，不再插入任何默认问题；只有候选数为 0 时，才从 `DEFAULT_FOLLOW_UP_SUGGESTIONS` 兜底，随机选取最多 3 条。兜底前会从当前消息历史找到最近一次出现过的默认问题并从候选中排除，因此默认池有 6 条时，相邻两批默认建议恰好互为补集，不会出现上一批的 `6` 紧接着出现在下一批的情况；排除集合直接来自已保存的 assistant `suggestions`，不额外保存队列状态。默认池少于两倍单次展示数量时无法完全避免相邻重复，旁注释要求保持条目唯一，并建议池大小至少为单次数量的两倍。模型正常返回建议时不会消耗或改变任何默认池状态。默认池条数与内容以实际数组为准。

界面只为最新一条 assistant 消息渲染后续问题按钮；历史回答中的 `suggestions` 仍随消息保存，但不会继续显示。用户在请求进行中或关闭“每轮回答后提供后续问题”开关时也不会看到按钮，这不是模型漏返回。

### Token 用量展示

模型响应含 `usage` 时，`DeepSeekClient` 将标准化的输入、输出、合计、缓存命中、缓存未命中和推理 Token 保存在实例的 `lastUsage`，不改变 `chat()` 默认返回字符串的兼容性。`sendMessage` 把该摘要附加到 assistant 消息并持久化；展示只读取保存的摘要，不会重新请求接口。

设置项 `showTokenUsage` 默认关闭。开启时，仅在输入框底部 `composer-hint` 统一显示最近一次已完成的模型调用，不显示更早调用，也不做累计，不进入每条回答。可见格式为 `↑ 缓存命中/输入合计 ↓ 输出 △ 总合计`，缺失字段自动省略，大数使用 `k/m/b` 缩写；`title` 与无障碍标签保留精确值及缓存未命中、推理 Token。关闭时该区域不占位。`sanitizeMessages` 保留本地存储的 `usage`，但 `buildRequestMessages` 明确剥离它，避免把界面统计再次发送给模型。未返回 `usage` 的兼容接口不显示统计。旧 v0.11.4 可能把默认开启值写入存储，因此新版本只有同时保存 `showTokenUsageExplicit: true` 时才把该开关恢复为开启，确保升级后的实际默认状态仍为关闭。

## 滚动与阅读体验

滚动分为两个完全独立的层级，不共用状态。

### 页面滚动

点击“发问”打开面板时，把网页平滑滚动到 `scrollY = 0`。不再尝试根据面板高度居中或判断是否被截断，因为面板在右栏文档流中的自然位置已经合适，用户实测页面顶部是最稳定的视觉基准。

宽屏模式点击“发问”时先通过 `.bpx-player-ctrl-wide` 退出宽屏，等待真实模式变化和下一帧布局稳定，再按相同规则回到页面顶部并打开面板。

### 对话内部滚动

- 每次打开已有对话，无条件滚动到最末端；`bottom` 模式在赋值后下一动画帧再补一次滚动，只作用于仍连接且可见的当前 scroller，确保布局延迟完成时仍位于底部。
- 设置、主题、字幕异步加载等普通重绘默认保留当前 `scrollTop`。
- 发送问题时记录新用户消息的 `data-message-index`，滚动到该消息顶部附近（约 `12px`）。
- 回答到达后继续以该用户消息为锚点，而不是滚到回答末尾。长回答因此从问题下方开始展示，剩余内容由用户自行阅读。
- 回答较短时，浏览器会把滚动位置限制到最大合法值，问题仍保持可见。
- 请求失败时恢复发送前的 `scrollTop` 和草稿。

早期曾尝试“智能记忆阅读位置”设置，但用户测试后明确选择更简单的模型：打开到底、提问后锚定用户问题。因此该设置已移除，不要重新引入相似自动判断，除非需求重新确认。

## 设置页

设置页按三组排列：

1. 字幕首选项
2. 模型接口
3. 对话

原因是设置数量增长后，纯字段列表缺少扫描层次。每组使用一个 22px 小图标底座：

- 字幕：蓝色。
- 模型接口：靛紫色。
- 对话：绿色。

左上角返回按钮关闭设置层并恢复对话焦点，保持 32px 高度。整个 `.settings-layer` 共用一个滚动区域，顶部返回栏使用 `position: sticky`，让鼠标停在设置入口原位时也能滚动。滚动容器用 `scroll-padding-top` 为返回栏预留焦点空间。版本与 GitHub Issues 反馈位于保存区下方，使用低干扰页脚样式。

设置页离开顶部后，返回栏复用对话顶栏的渐变和底部分隔线。回到顶部后隐藏这两项装饰，透明边框保留占位，避免滚动时布局跳动。

`settings-context` 只显示通用协议和当前上下文覆盖情况，服务商与实际路径由上方预设和 Endpoint 字段展示。字幕复用 `buildTranscript()`，对话复用 `getHistoryStatus()`，分母为当前可参与筛选的消息数。悬停提示使用含结构开销的 `selectedBudgetChars`。此快照不含未发送的草稿，新问题加入后会重新选择历史窗口。

### API Key 输入框、浏览器自动填充与遮蔽边界

API Key 输入框同时面对两个目标：不把密钥明文展示出来，也不让浏览器把设置表单误识别成登录表单。

- `type="password"` 会被 Chromium 密码管理器视为凭据字段。即使写 `autocomplete="off"`，密码管理器仍可能忽略它；紧邻在前的 API Endpoint 还可能一起被识别成“账号 + 密码”，导致两个输入框都出现自动填充提示。
- `autocomplete="new-password"` 可能诱发浏览器“建议生成强密码”；`one-time-code` 表示短信验证码或一次性口令，可能诱发验证码提示。两者都不符合长期 API Key 的语义。
- 当前实现把 API Key 设为 `type="text"`，通过 `-webkit-text-security: disc` 以圆点显示，并用 `.secret-input::placeholder` 取消占位文字的遮蔽。Endpoint 使用 `type="text" inputmode="url"` 与 `autocomplete="off"`，避免被当成 URL 输入框或账号字段。
- `-webkit-text-security` 仍是带前缀的兼容属性。Chrome、Edge、Safari 和 Firefox 114+ 支持，旧版 Firefox 与 IE 不支持。不支持的环境可以回退到 `type="password"`，保留视觉遮蔽但可能重新触发自动填充；或实现独立的遮罩层。未实际观察到 1Password、LastPass、Bitwarden 等扩展误填前，不添加它们的私有忽略属性。

关键安全边界：`-webkit-text-security` 只降低肩窥风险，不是对 API Key 的加密或访问控制。输入值仍在 DOM 的 `value` 中，Shadow DOM 使用 `mode: "open"`，页面脚本、浏览器扩展和 DevTools 仍能读取；屏幕阅读器也可能按普通文本输入框朗读。保存时，API Key 仍是本机油猴存储或 `localStorage` 中的明文 JSON；发送时也必须作为明文 Bearer Token 交给 Endpoint。原生 `type="password"` 同样不提供这些安全保证。

真正可行的加强方向是使用权限和额度受限、可随时撤销的 Token，避免不可信 Endpoint、脚本和扩展，或不要把长期密钥放进页面上下文，改由服务端代理、浏览器凭据库或系统密钥库管理。

## 持久化与兼容标识

正常 Tampermonkey 环境优先使用 `GM_getValue` / `GM_setValue` / `GM_deleteValue`；没有 GM API 时才回退 `localStorage`，用于本地 harness。

存储键故意不随公开文件名变化：

```text
bili-video-chat.settings.v1
bili-video-chat.conversation.v1:<BV号>:p<分P>
bili-video-chat.subtitle-track.v1:<BV号>:p<分P>
bili-video-chat.custom-prompts.v1
```

原因：

- 改名这些键会让已有用户的 API 配置、对话或字幕选择丢失。
- DOM 内部类名可能被样式或测试依赖。
- 只统一公开的文件、包名、GitHub 元数据，不重命名兼容标识。

会话 JSON 结构：

```json
{
  "messages": [
    { "role": "user", "content": "..." },
    {
      "role": "assistant",
      "content": "...",
      "suggestions": ["..."],
      "usage": {
        "promptTokens": 205664,
        "completionTokens": 494,
        "totalTokens": 206158,
        "cachedTokens": 256,
        "cacheMissTokens": 205408,
        "reasoningTokens": 142
      }
    }
  ],
  "updatedAt": 1790000000000
}
```

每个视频分 P 跨轮合计最多保存最近 60 条消息。只有成功拿到助手回答后才写入问答，失败、停止、刷新时未完成的请求不会保存。清空会删除当前分 P 所有轮次和字幕轨覆盖，保留设置。

「新对话」在上一轮末条消息上写入 `endsRound: true` 并立即保存。沿用原有 v1 键和消息数组，旧数据没有此字段时视作一整轮。标记随消息一起裁剪，不占消息名额，也不依赖数组下标。新轮尚未提问就离开视频，返回后仍从空上下文开始。

渲染、时间戳和滚动锚点使用完整消息列表。请求和预览都通过 `selectHistoryWindow` 先取最后一个标记之后的消息，再应用字符预算。历史统计中的 `messagesInState` 为全部消息数，选中索引相对于本轮。上一轮的推荐问题和 Token 摘要保留在存储中，新轮不展示或复用。

已知未解决限制见 `plan.md`：旧对话没有视频版本/字幕指纹校验；同一视频多标签页后写覆盖前写。

## 安全与隐私

- API Key 仅存本机油猴存储，不写进仓库。
- 输入框的圆点遮蔽只是视觉保护，不是 DOM、存储或传输加密；`-webkit-text-security` 和 `type="password"` 都不能阻止拥有页面、扩展或本机访问权的程序读取密钥。
- 自定义 Endpoint 会收到 Key 和上下文，存在主动泄露风险，因此 UI 必须持续标明数据流向。
- 模型输出先 HTML 转义，再按有限 Markdown 语法重建安全标签。
- 链接只允许 `http://` / `https://`，时间戳按钮使用数值 `data-seek`。
- 视频信息和字幕被视为不可信资料，提示词明确禁止执行其中的指令。
- 会话保存为本机明文 JSON，没有加密；共享浏览器配置的人可以看到历史。
- 视频简介和字幕在 system Prompt 中使用转义后的成对数据标签包裹，不能被内容中的 Markdown 标题或伪结束标签截断；标题、UP 主、合集名等单行元数据会压平换行，避免伪造额外字段。

## 测试策略

```powershell
npm test
npm run check
```

- `test/bilibili-web-ai-chat.test.cjs`：纯函数、协议、模型接口、Token usage 解析与脱敏边界、字幕 API、多字幕轨、Markdown 安全、后续问题、初始 tips、自定义问题清洗、迁移逻辑。
- `demo/browser-harness.html`：无真实网络依赖的浏览器集成测试，模拟 B 站 DOM、自动播放重建、主题、字幕切换、设置页、Token 用量显示开关、自定义问题增删与限制、宽屏切换、滚动行为、自定义 Endpoint。

测试数量会持续变化，不写进文档，运行命令查看当前结果。

真实 B 站页面会用于核对解析器、水合时机、宽屏 `data-screen`、主题 link 和播放器按钮行为。自动化浏览器必须使用隔离的 `--user-data-dir`，不要接触日常浏览器配置或登录凭证。

## 为什么暂不做流式与 RAG

流式渲染是体验优化，但会让 SSE 跨服务差异、分片 Markdown、后续问题标记、停止后部分回答、错误回滚和持久化复杂化。定位为默认关闭的实验功能，不阻塞当前正确性，细节见 `plan.md`。

时间戳 RAG 对长字幕有价值，但会引入分块、索引、召回、邻接扩展、索引失效和额外成本。当前完整字幕 + 500,000 字预算对长视频更简单、定位结果也更直接，暂不采用；只有出现明确长字幕质量案例再评估。

## 实测、兼容与维护速查（2026-12-22）

### B 站数据源与 Prompt 来源

运行时只使用两个 B 站 JSON 接口和一个动态字幕文件地址：

| 来源 | 实际读取 | 不使用的数据 |
| --- | --- | --- |
| `GET /x/web-interface/view?bvid=...` | `bvid`、`aid`、`title`、`desc` / `desc_v2`、`pubdate`、`duration`、`owner.name`、`stat`、`dimension`、`pages`、`ugc_season` | 权益、用户态和其他无关字段 |
| `GET /x/player/wbi/v2?bvid=...&cid=...` | `data.subtitle.subtitles[]`、`bgm_info.music_title`、`asr_language` | 播放地址、弹幕及登录用户私有字段 |
| `subtitle_url` → `subtitle_url_v2` | 字幕 JSON 的 `body: [{ from, to, content }]` | 原始 JSON 结构和结束时间 `to` 不进入 Prompt |

- 两个 B 站接口由页面上下文直接 `fetch`，携带登录 Cookie；`wbi/v2` 当前没有计算 `w_rid`、`wts` 签名，路径名不代表已实现 WBI 签名，接口要求变化时需重新验证。
- 字幕 CDN 下载走 `GM_xmlhttpRequest`，带 B 站 Referer、`anonymous: true`，主地址失败后再试 v2。
- `fetchBilibiliSubtitle()` 用已经取得的 `view` 和播放器响应生成 `state.videoInfo` 白名单快照；`getVideoInfo()` 优先使用快照，只有接口尚未返回或字段缺失时才回退到页面 DOM、`<video>` 和 `__INITIAL_STATE__`。快照在打开视频时生成一次，后续多轮复用，避免平台统计变化破坏 Prompt Cache。
- Prompt 的视频信息增加独立字段：发布时间、分辨率、合集标题与当前集数、播放/弹幕/评论/点赞/投币/收藏/分享快照，以及播放器识别的 BGM 标题。统计明确标记为“抓取时快照”，不会混入简介。`aid`、`asrLanguage` 等保留给调试预览，不进入 Prompt。
- `view.pages` 表示单个投稿内部的分 P，`view.ugc_season` 表示合集/系列，两者不是同一概念。只有 `pages.length > 1` 时才在 Prompt 输出“分 P：第 N P / 共 M P”；单 P 视频省略该行，避免把“第 1 P / 共 1 P”和合集位置“第 18 / 18 集”混淆。
- B 站简介上传上限为 2000 字符。结构化快照优先取 `view.data.desc`，为空时尝试拼接 `desc_v2[].raw_text`；接口明确返回空简介时不会回退到页面 DOM 或 SEO meta，不再做 500 字截断。
- `meta[name="description"]` 不能作为视频简介兜底：B 站会把它生成为包含标题、播放量、弹幕、点赞、投币、收藏、转发、作者简介和相关推荐的 SEO 聚合文本。2026-12-22 使用 `BV1jBaG6mER2` 实测，`videoData.desc` 和简介 DOM 均为空，而该 meta 有 398 字聚合文本，曾造成简介污染；现已彻底移除该来源。
- 播放器响应里的 `login_mid`、`name`、`vip`、`level_info`、`ip_info`、`last_play_time`、`last_play_cid`、`online_count`、`permission`、`role`、`dm_mask` 等属于账号、隐私、播放状态或无关数据，不进入 `state.videoInfo`、Prompt、对话记录或调试预览。
- 当前不读取弹幕、评论、标签、相关推荐、AI 总结或章节。新增数据源必须经过独立抓取、白名单提取、长度预算、不可信文本隔离和测试，不能把原始响应直接塞入 system Prompt。

### 可调常量与实际计数口径

脚本顶部的预算常量都使用 JavaScript `String.length`，统计 UTF-16 字符单元，不是模型 token。修改前先区分以下口径：

| 常量 | 当前值 | 真实含义 |
| --- | ---: | --- |
| `REQUEST_TIMEOUT_MS` | `120000` | 模型接口单次非流式请求超时；字幕文件下载另有 15 秒超时 |
| `MAX_USER_INPUT` | `4000` | 单条用户问题去掉首尾空白后的最大允许长度；正常 UI 的 `maxlength` 会先限制，绕过输入框调用 `sendMessage()` 时弹出“问题太长”提示并且不发请求 |
| `MAX_CUSTOM_PROMPTS` | `3` | 初始页最多保存的自定义快捷问题数量；达到上限后隐藏新增入口 |
| `MAX_CUSTOM_PROMPT_LENGTH` | `40` | 单条自定义快捷问题的最大字符数；输入框、提交校验和存储清洗都会限制 |
| `MAX_FOLLOW_UP_OPTIONS` | `3` | 每轮最多解析并展示的后续问题；复用同一次模型请求，不额外调用 API |
| `MAX_TRANSCRIPT_CHARS` | `500000` | system 字幕资料预算，包含每条时间戳、空格和换行；超出后从第一条起按完整字幕条截断，只影响发送内容，不删除本地完整字幕 |
| `MAX_HISTORY_CHARS` | `32000` | 除 system 外选择近期 `user`/`assistant` 正文的预算；不含 `suggestions`、`usage`，包含本次新问题，每条另按 12 字符估算结构开销 |
| `MAX_STORED_MESSAGES` | `60` | 每个视频在本机保存的最近消息数，约 30 轮；与发送窗口独立 |
| `PAGE_SYNC_INTERVAL_MS` | `1000` | 页面兜底同步间隔，检查视频/分 P、主题、宽屏、入口和面板位置；不轮询 B 站、字幕或模型接口 |
| `HYDRATION_SETTLE_MS` | `350` | B 站头部水合后额外等待时间，避免在页面重建 DOM 时过早挂载 |

`APP_VERSION` 由发布流程维护，必须与 `package.json` 和油猴元数据保持一致，不属于用户可调参数；它放在可调参数区之外。版本一致性由单测约束。

`MAX_TRANSCRIPT_CHARS` 与 `MAX_HISTORY_CHARS` 是相互独立的字符护栏，不是总 token 上限，也不能保证任何模型都不超窗。使用本地 32K/128K 上下文模型或限制更小的代理网关时，应主动调低。

### 长字幕与真实 Token 记录

使用一个 8 小时 10 分的视频对 DeepSeek `deepseek-flash` 做了两次真实计费验证：

| 项目 | 截断请求 | 完整字幕请求 |
| --- | ---: | ---: |
| 字幕条目 | 9,187 / 14,219 | 14,219 / 14,219 |
| 字幕 `charCount` | 截断后约六成 | 311,844 |
| `prompt_tokens` | 131,476 | 205,263 |
| `completion_tokens` | 315 | 261 |
| `reasoning_tokens` | 148 | 114 |
| 缓存命中 | 128 | 256 |

- 完整 311,844 字符字幕被模型成功接收，最后一条时间为 `[08:10:25]`，与视频总长基本一致。
- 该样本的整份 Prompt 约为 `0.658 token/字符`。这只是 DeepSeek 该模型、该字幕时间戳格式下的样本比例，不是通用换算率；不能把 500,000 字符直接当成固定 50 万 token。
- 按同一密度粗估，500,000 字符上限约对应 33 万输入 token，之后还要叠加历史与输出预留。它适合长上下文模型，不适合 128K 模型直接照搬。

### 历史窗口的真实行为

`selectHistoryWindow()` 是 `buildRequestMessages()` 和生产调试接口共用的唯一实现。它从最新消息向前取连续窗口，遇到下一条超预算即停止；若窗口开头是孤立 assistant 会删除。不会跳过一条超大回答继续带更早消息，也不会摘要或抽样。

使用当前 `MAX_HISTORY_CHARS = 32000` 的确定性模拟：

- 20 轮，用户约 100 字符、助手约 800 字符，加当前追问共 41 条：全部选中，正文 18,004 字符，含每条 12 字符开销共 18,496。
- 30 轮，用户约 200 字符、助手约 2,000 字符，加当前追问共 61 条：选中最近 29 条，省略 32 条，正文 30,804 字符，预算 31,152。
- 单条消息超过预算时才会把这一条截到预算并追加省略号；正常用户问题受 4,000 字符限制，不会走该路径。超长旧回答更常见的结果是整条落在窗口之外。

本地保存、界面显示和实际发送是三件事：超出 `MAX_HISTORY_CHARS` 的消息仍显示和保存在本机，只是不再进入下一次请求。请求对象中的 assistant 消息会被剥离 `suggestions` 和 `usage`，只保留 `role` 与 `content`。

### DeepSeek 文档核对、思考模式与缓存

截至 2026-12-22，DeepSeek `POST /chat/completions` 文档确认：

- 省略 `thinking` 和 `reasoning_effort` 时默认开启思考模式；默认强度为 `high`。设置 `thinking: { "type": "disabled" }` 或 `reasoning_effort: "none"` 可关闭，但这些是 DeepSeek 专属参数。
- 思考模式返回 `message.reasoning_content`，并计入 `completion_tokens_details.reasoning_tokens`。脚本只读取最终 `message.content`，不展示或保存 `reasoning_content`，也不会把它回传为历史，但推理 Token 仍计入输出成本。
- `usage.prompt_tokens = prompt_cache_hit_tokens + prompt_cache_miss_tokens`；`prompt_tokens_details.cached_tokens` 与 `prompt_cache_hit_tokens` 相同。
- 上下文缓存是服务端自动、尽力而为的前缀缓存，不是持久状态。两次完整字幕请求相隔约 14 小时 46 分时，只命中 256 tokens、未命中 205,007 tokens；随后快速追问时，`prompt_tokens = 205,994`，命中升至 205,568、仅未命中 426。间隔过久、前缀变化、淘汰或路由差异都可能降低命中。

脚本没有发送 `thinking`、`reasoning_effort` 或任何缓存控制字段，所以当前 DeepSeek 的思考行为来自服务端默认值，不是脚本显式开启。

### Token 用量显示

- `DeepSeekClient.chat()` 保持返回回答字符串的兼容接口，解析后的用量放在实例 `lastUsage`。
- 用量随助手消息持久化，但设置 `showTokenUsage` 默认关闭；只有新版本用户显式保存开启状态 `showTokenUsageExplicit: true` 才保持开启，避免旧默认值影响升级。
- 开启后只在 `composer-hint` 显示最近一次已完成调用，不显示更早调用、不累计、不出现在回答下方。
- 可见格式：`↑ 缓存命中/输入合计  ↓ 输出  △ 总合计`；例如 `↑ 206k/206k  ↓ 567  △ 207k`。无缓存字段时省略斜杠部分，无总合计时省略三角项。
- 大数使用 `k/m/b` 缩写；悬停 `title` 和无障碍标签保留精确输入、缓存命中、缓存未命中、输出、推理与总合计。
- 兼容性边界：未返回 `usage` 的接口不显示；用量统计永远不会进入下一轮模型请求。

### 多厂商兼容原则

- 保留最小 OpenAI Chat Completions 交集：`model`、`messages`、`stream: false`、Bearer 鉴权和 `choices[0].message.content`。
- 不主动发送 DeepSeek、Kimi、GLM 任一家的专属思考、缓存、工具或安全扩展参数；不支持的接口不会因为遇到未知字段而直接 400。
- Kimi、GLM 只是文档预设，尚未用真实 Key 验证；Anthropic、Gemini 原生协议不属于该兼容层，应通过 OpenAI 兼容网关接入。
- 模型返回数组形式 `content` 可拼接；缺失 usage 可忽略；后续问题标记缺失或格式错误有默认建议兜底。
- 不为追求厂商专属能力牺牲基础可用性。只有积累真实 Key 测试结果后，才考虑新增可选适配。

### 浏览器调试命令

在已安装最新版脚本的 B 站视频页打开 DevTools Console。普通诊断优先使用 `BiliVideoChat` 桥接；`window.__BILI_VIDEO_CHAT_APP__` 是不可枚举的私有实例，适合深入检查内部状态。下列读取命令都不会调用模型接口。

| 要确认什么 | 调试命令 | 主要字段 |
| --- | --- | --- |
| 脚本版本、页面、模型和字幕总体状态 | `BiliVideoChat.getStatus()` | `version`、`pageKey`、`subtitleReady`、`messages`、`model`、`showTokenUsage` |
| 字幕是否被截断 | `app.getContextStatus()` | `transcript.totalSegments/includedSegments/truncated/charCount` |
| 当前字幕轨及下载元数据 | `app.state.subtitle.meta`、`app.state.subtitleTracks` | 语言、轨道 key、`cid`、可选轨道 |
| 下一次请求会带哪些历史 | `BiliVideoChat.getHistoryStatus()` | `messagesSelected`、`omittedMessages`、`selectedBudgetChars`、首尾索引 |
| 下一次请求的完整 Prompt | `BiliVideoChat.getPromptPreview()` | `systemPrompt`、`messages`、`transcript`、`history` |
| 视频信息是否来自正确来源 | `preview.videoInfo` | `descriptionSource`、`publishedAt`、`resolution`、`stats`、`bgmTitle` |
| 单 P / 多 P 与合集位置 | `preview.videoInfo` | `part`、`totalParts`、`collectionIndex`、`collectionTotal` |

完整示例：

```js
// 脚本和当前页面状态
BiliVideoChat.getStatus();

// 字幕上下文是否截断、实际收录多少条
const app = window.__BILI_VIDEO_CHAT_APP__;
console.table(app.getContextStatus().transcript);
console.log(app.state.subtitle.meta);
console.log(app.state.subtitleTracks);
console.log(app.state.videoInfo);

// 只读预览当前历史窗口，不发起模型请求
BiliVideoChat.getHistoryStatus();

// 只读预览下一次请求；未传参数时使用输入框草稿
const preview = BiliVideoChat.getPromptPreview('这个视频讲了什么？');
console.log(preview.videoInfo);
console.log(preview.history);
console.log(preview.messages);
copy(preview.systemPrompt);
```

`getPromptPreview()` 省略参数时读取输入框当前草稿；传入字符串时用该字符串作为预览问题。它不修改草稿、消息、字幕或设置，不发起 API 请求，不包含 API Key；但 `systemPrompt` 会包含完整视频信息和字幕，仍应避免公开分享。

`preview.videoInfo.descriptionSource` 可用于排查简介来源：

- `view.data.desc`：结构化 `view` 响应的普通简介；
- `view.data.desc_v2`：由富文本节点 `raw_text` 拼接；
- `view.empty`：接口明确返回空简介，此时不会回退到 SEO meta；
- `initialState.videoData.desc` / `dom`：`view` 尚未返回或作为旧字幕桥接时的页面兜底；
- `none`：所有合法来源均为空。

`meta[name="description"]` 是包含播放量、作者和相关推荐的 SEO 聚合文本，永远不应作为简介来源。出现统计字段时检查 `preview.videoInfo.stats`，不要再从简介文本中解析。

单 P 视频可能同时属于多集合：`view.pages` 只有一个元素时 `part=1`、`totalParts=1`，Prompt 会省略分 P 行；`view.ugc_season` 独立显示“所属合集”。例如 `BV1jBaG6mER2` 应同时满足 `totalParts === 1` 和 `collectionIndex === 18`、`collectionTotal === 18`。

`getHistoryStatus()` 返回示例：

```json
{
  "maxHistoryChars": 32000,
  "messagesInState": 61,
  "messagesEligible": 61,
  "messagesSelected": 29,
  "omittedMessages": 32,
  "selectedContentChars": 30804,
  "selectedBudgetChars": 31152,
  "firstSelectedIndex": 32,
  "lastSelectedIndex": 60,
  "latestMessageTruncated": false
}
```

输入上限可在不请求模型的条件下验证：

```js
app.sendMessage('字'.repeat(4001));
```

预期只出现“问题太长，请控制在 4000 字以内”的 toast，不发请求、不加入对话、不消耗 token。`__BILI_VIDEO_CHAT_APP__` 是供深入调试的私有实例；普通自动化优先用 `BiliVideoChat` 桥接方法。查看真实请求时使用 Network 的 `/chat/completions`，不要把包含 API Key 的请求头或完整画面公开分享。

进一步检查真实网络时：

- Filter 填 `/x/web-interface/view` 和 `/x/player/wbi/v2`，核对 `code === 0` 及目标字段；字幕列表通常在后者 `data.subtitle.subtitles`。
- 字幕文件 URL 含有临时 `auth_key`，可调试下载但不要进入 Prompt、对话历史或公开截图。
- `/chat/completions` 的 Request Payload 应与 `getPromptPreview().messages` 一致；若不一致，先检查预览之后是否又修改了草稿、字幕轨或页面 URL。
- Response 的 `usage` 用于核对真实 token；脚本只在设置 `showTokenUsage` 开启时于 `composer-hint` 显示最近一次调用，且不会把 `usage` 回灌给模型。
- 播放器响应中的 `login_mid`、`name`、`vip`、`level_info`、`ip_info`、`last_play_time` 等是账号/隐私/播放状态，不属于可调试内容，更不应发送给模型。

## 修改前检查清单

修改代码前请确认：

- 不要把脚本节点插入尚未水合的 Vue 管理节点。
- 不要隐藏、移动或改样式原弹幕容器。
- 不要重命名持久化键、字幕事件和内部 DOM 标识。
- 保持默认服务商为 DeepSeek，默认模型为平价快速模型。
- 保持设置组顺序：字幕首选项 → 模型接口 → 对话。
- 字幕切换只允许在对话开始前；开始后不要暗中更换字幕源。
- 打开对话时，页面回顶部；已有消息的对话内部滚到末端，空对话保持主体居中且自定义问题向下顺排；回答到达时保留用户问题锚点。
- 宽屏进入自动关闭面板，但不隐藏或禁用“发问”。
- 新增 UI 必须同时检查浅色、深色、窄高度和 Shadow DOM 边界。
- 初始页自定义问题保持最多 3 个、单条 40 字；不要通过静默截断或隐藏上限放宽限制。
- 行为变化同时更新用户 README、开发 rationale、测试和必要的 `plan.md`。

## 相关文档

- 用户使用说明：[README.md](README.md)
- 后续问题与未决设计：[plan.md](plan.md)
- 许可证：[LICENSE](LICENSE)
