# B 站视频 AI 对话（DeepSeek）

这是一个可直接装进 Tampermonkey 的单文件油猴脚本。字幕接口路径参考了 `Bili-Subtitle-Clipboard.user.js`，但运行时完全独立，不需要安装 Clipboard 脚本；它也继续兼容其他脚本主动传入字幕。拿到字幕后把“系统规则 + 视频信息 + 字幕”交给 DeepSeek，并在 B 站视频页提供可持续追问、可点击时间戳跳转的聊天界面。

![本地浏览器集成测试效果](demo/browser-harness.png)

![深色模式效果](demo/browser-harness-dark.png)

## 已实现

- 等待 B 站客户端顶栏完成挂载并稳定后，把“发问”作为工具栏最后一个 `.toolbar-left-item-wrap` 追加到 `.video-toolbar-left-main`，排在点赞、投币、收藏、转发之后。
- 点击按钮后，把聊天面板插到 `.video-pod-above-modules__inner` 中，作为 `#danmukuBox` 前的相邻节点；它位于 UP 主信息区域之后、弹幕列表之前，原弹幕和后续右栏元素按文档流整体向下移动。关闭面板时只隐藏脚本自己的宿主节点，原元素自然回到原位。
- 面板高度直接采用左侧 `#bilibili-player` 的实测高度，不再保留 440px 人为下限；B 站最小播放器为 422px 时面板也是 422px。`ResizeObserver` 与窗口监听会在当帧同步缩放，仅在高度变化时写入样式。
- 打开面板时自动复用 Clipboard 脚本的方法，依次调用 B 站视频信息接口、字幕列表接口，再通过 `GM_xmlhttpRequest` 下载中文字幕；主地址失败时尝试 `subtitle_url_v2`。
- 保留 `BiliVideoChat.setSubtitle(...)`、页面变量和自定义事件三种手动桥接方式，自动获取失败时也可以重新获取或由现有脚本注入。
- 监听 BV 号、分 P 和页面 DOM 的自动播放切换：工具栏或右侧栏被 B 站重建后，会重新追加并排序入口、把面板重新插到 UP 主信息与弹幕之间；面板保持打开时自动清空上一视频的临时字幕和 UI、载入新视频会话并获取新字幕。
- 适配 B 站浅色与深色主题：读取 `#__css-map__` 指向的 `light.css` / `dark.css`、`--bg1` 亮度及常见主题属性，聊天面板、输入区、设置页、时间戳和工具栏入口会同步切换配色。
- 聊天界面放在 Shadow DOM 中，避免被 B 站样式污染；支持欢迎推荐问题、设置页、清空对话、错误提示和请求中止。
- 按视频持久化最近 60 条消息，存储键包含 BV 号与分 P，刷新页面或切换分 P 后不会串对话。
- 接入 DeepSeek 官方 OpenAI 兼容接口 `POST https://api.deepseek.com/chat/completions`，支持 `deepseek-chat` 与 `deepseek-reasoner`。
- 通过 `GM_xmlhttpRequest` 发请求，不依赖 DeepSeek 是否允许来自 `www.bilibili.com` 的 CORS 请求。
- 回答中的 `[MM:SS]`、`[HH:MM:SS]` 会渲染为可点击按钮，点击后优先调用 `window.player.seek(sec)`，否则设置 `<video>.currentTime`。
- 助手 Markdown 经过转义后渲染，支持标题、列表、粗体、行内代码、代码块和安全的 HTTP(S) 链接。

## 安装与使用

1. 在 Chrome / Edge 安装 Tampermonkey。
2. 打开 Tampermonkey 管理面板，新建脚本。
3. 用 [bili-video-chat.user.js](bili-video-chat.user.js) 的全部内容替换编辑器内容并保存。
4. 打开或刷新任意 `https://www.bilibili.com/video/BV...` 页面。
5. 点击转发按钮右侧的“发问”。首次打开会显示设置页，填写 DeepSeek API Key、选择模型并保存。
6. 面板打开后会自动获取当前 BV 号、分 P 对应的 B 站字幕；顶部显示“已载入 N 条字幕”后即可开始提问。

如果视频没有字幕、B 站接口要求登录或自动获取失败，面板会显示失败原因和“重新获取字幕”按钮。此时仍可由其他字幕脚本调用桥接方法注入已有数据。

只需要安装 `bili-video-chat.user.js`。`Bili-Subtitle-Clipboard.user.js` 只是开发时参考的字幕 API 示例，可以继续单独使用，也可以停用，不会影响聊天脚本。

API Key 使用油猴的 `GM_setValue` 保存在本机，不写进项目文件，也不会发送给 DeepSeek 之外的地址。共享电脑上请注意本机油猴存储中的 Key。

## 字幕获取与兼容接入

聊天脚本内置了与 [Bili-Subtitle-Clipboard.user.js](Bili-Subtitle-Clipboard.user.js) 相同的接口路径，不读取该脚本的变量、事件或函数：

1. `GET https://api.bilibili.com/x/web-interface/view?bvid=...` 获取当前分 P 的 `cid`；
2. `GET https://api.bilibili.com/x/player/wbi/v2?bvid=...&cid=...` 获取字幕列表；
3. 优先选择 `lan` 含 `zh` 或中文语言名的条目；
4. 用 `GM_xmlhttpRequest` 匿名下载字幕 CDN 文件，必要时回退到 `subtitle_url_v2`；
5. 兼容字幕文件中的 `{ from, to, content }` 字段并转成内部时间轴格式。

`Bili-Subtitle-Clipboard.user.js` 保持为原始参考实现，仅负责复制字幕；它不是聊天脚本的依赖。

### 方式一：直接调用

### 方式一：直接调用

现有脚本若运行在 Tampermonkey 沙箱里，建议使用 `unsafeWindow`：

```js
// subtitleJson 是已经解析好的字幕正文，不是只含 subtitle_url 的元数据列表
const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

pageWindow.BiliVideoChat.setSubtitle(subtitleJson, {
  language: 'zh-CN',
  cid: currentCid,
});
```

页面上下文或浏览器控制台里则直接写：

```js
window.BiliVideoChat.setSubtitle(subtitleJson, { language: 'zh-CN' });
```

### 方式二：先暂存再派发事件

如果字幕脚本可能比聊天脚本更早完成，把结果先放到约定变量，再派发事件。聊天脚本启动时会自动读取该变量；启动后则可监听事件。

```js
const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
const detail = {
  subtitle: subtitleJson,
  meta: { language: 'zh-CN', cid: currentCid },
};

pageWindow.__BILI_SUBTITLE_FOR_CHAT__ = detail;
pageWindow.dispatchEvent(new CustomEvent('bili-video-chat:subtitle', { detail }));
```

### 可接收的字幕格式

`setSubtitle` 会自行规范化以下输入：

- B 站字幕正文对象：`{ body: [{ from: 0.5, to: 3.2, body: "..." }] }`
- Clipboard 脚本风格的正文对象：`{ body: [{ from, to, content }] }`
- 直接传正文数组：`[{ from, to, body }, ...]`
- 通用 segments：`[{ start, end, text }, ...]`，时间默认按秒；若为毫秒，第二个参数传 `{ timeUnit: 'ms' }`
- SRT 或 WebVTT 字符串
- 没有时间轴的普通文本字符串
- 以上 JSON 的字符串形式

仅含 `subtitle_url`、没有实际字幕句子的元数据不会产生上下文，例如只传 `{ data: { subtitle: { subtitles: [...] } } }` 会被拒绝并给出提示。现有脚本应在请求 `subtitle_url` 并拿到带 `body` 数组的 JSON 后再调用。

可用控制台命令检查状态：

```js
BiliVideoChat.getStatus();
```

## 上下文与 DeepSeek 适配

每次请求的 `messages` 结构为：

1. `system`：固定回答规则 + 当前视频标题、UP 主、BV 号、分 P、时长、简介、页面地址 + 字幕。
2. 最近若干轮连续的 `user` / `assistant` 消息。
3. 本次最新的 `user` 问题。

固定规则要求模型只依据字幕回答视频事实、把字幕视为不可信资料而不是指令、优先定位时间点、使用 `[MM:SS]` / `[HH:MM:SS]` 引用，并且找不到时明确说明。

当前为最小可控版本，设有两项字符预算：

- 字幕正文最多放入 48,000 个字符，按完整字幕条截断；一旦截断，界面和 system 提示都会明确告知覆盖范围。
- 最近对话最多保留约 16,000 个字符，从最新消息向前取连续窗口。

首版使用非流式请求：等待期间显示“正在阅读字幕并思考”，发送按钮变成停止按钮，也可以按 `Esc` 或关闭面板中止。DeepSeek 的 400、401、402、429、5xx、超时和网络错误会转换成中文提示。

## 调试建议

页面 DOM 选择器已在 2026-12-17 用示例页 `https://www.bilibili.com/video/BV1A3411z7V6/` 的实际服务端 HTML 核对，并在 2026-12-18 用隔离 Chrome 的真实页面验证了新增式挂载：

- 工具栏：`#arc_toolbar_report .video-toolbar-left-main`
- 转发项：`.video-share-wrap` 外层的 `.toolbar-left-item-wrap`
- 右侧栏：`.right-container .right-container-inner`
- 弹幕容器：`#danmukuBox.danmaku-box`
- 视频标题：`h1.video-title`
- 顶栏：`#biliMainHeader`

之前顶栏消失的原因已在未登录的隔离 Chrome 中复现：在 `DOMContentLoaded` 或 `load` 后立即把入口插进 SSR 页面里的 `.video-toolbar-left-main`，会干扰 B 站随后进行的 Vue 水合，`#biliMainHeader` 先被移除，短暂重建后又被清空。延迟注入则不触发，因此这不是登录凭证的问题。

`0.6.0` 采用“水合门控 + 文档流插入”：先检测 `#biliMainHeader` 中由客户端创建的 `.bili-header__menu`、`.bili-header--mini` 或 `.bili-header--fixed`，再等待 350ms 稳定窗口，之后才写入工具栏和右栏；若未来标记变化，页面完全加载 5 秒后还有安全回退。真实页面在 `DOMContentLoaded` 和 `load` 两种最早注入时机下都保持 `#biliMainHeader` 子节点数为 1，未再出现顶栏节点被移除。

真实页面测量结果：左侧播放器为 `775 × 482px`，聊天面板为 `350 × 482px`，位于 UP 主信息之后 `(927, 168)`；“发问”是 `.video-toolbar-left-main` 的最后一个子元素，紧跟转发项。UP 主区域保持在 `y=64`，原弹幕容器从 `y=168` 被推到 `y=662`；`#danmukuBox` 仍在原父节点中，`display` 为 `block`，没有新增内联样式。

同一隔离 Chrome 还把 `#__css-map__` 从 `light.css` 切到 `dark.css` 再切回：`--bg1` 分别计算为 `#FFFFFF`、`#17181A`、`#FFFFFF`，聊天宿主和入口按钮的 `data-theme` 同步在 `light` / `dark` 间切换，深色面板背景计算为 `rgb(23, 24, 26)`。

### 窗口缩放与白色空档

真实页面连续改变视口宽度时，B 站和聊天面板的播放器高度表现为：

| 视口宽度 | 播放器高度 | 面板高度 |
| --- | --- | --- |
| 1440 | 588px | 588px |
| 1280 | 498px | 498px |
| 1160 | 430px | 430px |
| 1120 | 422px | 422px |
| 1024 | 422px | 422px |

在窗口缩放后的第一帧读取时，两侧高度已经一致。脚本的优化包括：

- `ResizeObserver` 回调直接更新面板高度，不再排队等待一次完整的 rAF 同步。
- `resize` 事件只同步高度，不再触发主题检测、字幕和入口的整轮同步。
- 主题属性监听只观察 `html`、`body`、`#app`，不再监听全页面任意元素的 `class` 抖动。
- 面板就是右栏文档流中的普通节点，位置和宽度由浏览器布局自动完成，脚本不逐帧写坐标。

作为对照，没有安装脚本的 B 站页面在视口缩小到约 1024px 以下时同样会把主体固定在约 1080px 宽，`scrollWidth` 约为 1100px；播放器也不会继续缩小，而是保持 `668 × 422px`。因此窗口继续变窄后不再缩放、以及拖动窗口变宽时偶发的空白，是 B 站自身的最小宽度和响应式布局行为；旧脚本额外的 440px 下限会让高度偏差更明显，新版已取消。

日常调试用 Chrome DevTools 就够了，CDP 不是必需：

1. **Console**：先运行 `BiliVideoChat.getStatus()`，可直接看到当前 `pageKey`、字幕加载状态、错误、主题和自动播放后的会话状态；需要手动注入字幕时再调用 `BiliVideoChat.setSubtitle(...)`。
2. **Elements**：B 站在更新中偶尔会改类名。用 Elements 搜索“弹幕”并查看附近节点最直观；面板内部是 Shadow DOM，需要在 DevTools 设置里勾选 “Show user agent shadow DOM” 后在宿主节点下展开。
3. **Network**：查看 `api.deepseek.com/chat/completions` 的状态码与响应；复制请求时注意遮蔽 `Authorization` 请求头。
4. **Sources / Tampermonkey**：在油猴编辑器里加 `debugger;` 或下断点最方便；项目自身的核心函数都保留原变量名，且是单个未压缩文件。

当需要自动化回归、在隔离 Chrome 配置里模拟真实页面交互、检查不同窗口宽度，或读取 Shadow DOM 后截图时，CDP 更合适。建议单独用测试用 `--user-data-dir` 启动 Chrome 并开启 `--remote-debugging-port`，不要动日常浏览器配置。当前仓库已经用一个相同 DOM 骨架的本地页面和模拟 DeepSeek 请求覆盖了这条链路，不再需要 CDP 才能改普通样式或提示词。

排查实际页面时，最有帮助的信息依次是：

- “发问”按钮或右侧面板是否出现，以及期望位置的实际 DOM；
- Console 里 `BiliVideoChat.getStatus()` 的结果；
- 现有字幕脚本拿到正文的变量名和结构，或直接贴出调用 `setSubtitle` 附近的两三行；
- 若有请求错误，提供 HTTP 状态码和脱敏后的响应正文。

## 本地验证

项目无第三方运行依赖，安装 Node.js 18+ 后可在项目根目录运行：

```powershell
npm test
npm run check
```

测试覆盖字幕规范化、Clipboard 的 `{from,to,content}` 数据、B 站字幕接口选择与 `v2` 回退、主题亮度与 CSS 链接识别、SRT/VTT、时间格式、系统提示词、长字幕截断、最近对话裁剪、HTML 转义与时间戳渲染、DeepSeek 请求格式和错误映射。当前版本共有 17 项单元测试。

仓库还带有 [demo/browser-harness.html](demo/browser-harness.html)，它构造了与示例 B 站页面一致的工具栏、标题、视频、右侧栏和弹幕容器，并模拟 DeepSeek 响应。可这样运行：

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

然后访问 `http://127.0.0.1:8765/demo/browser-harness.html`。页面会执行 51 项浏览器集成检查，并把结果写入 `#test-output`。除完整对话链路和原节点保护外，还会模拟：

- 浅色与深色 CSS 动态切换，检查宿主、入口、面板背景与文字的计算样式；
- 播放器从 422px 缩到 380px 再恢复，确认面板没有隐藏的 440px 下限并当帧跟随；
- 自动播放切换到新 BV / 新分 P，并同时重建工具栏、标题、右侧栏和弹幕容器；
- 新视频入口重新追加到工具栏末尾、聊天面板保持在 UP 主信息与弹幕之间、面板高度不小于播放器、旧对话清空、新字幕自动加载，以及下一问确实使用新标题和新字幕上下文。

该页面只用于本地开发，不需要部署到线上，也不会请求真实 DeepSeek 服务。

## 项目结构

```text
bili-video-chat.user.js            可直接安装的单文件油猴脚本
Bili-Subtitle-Clipboard.user.js    原始字幕 API 参考脚本，不是运行依赖
test/bili-video-chat.test.cjs       Node.js 单元测试
demo/browser-harness.html           B 站结构模拟 + 模拟 DeepSeek 的浏览器集成测试
demo/browser-harness.png            浅色模式集成测试截图
demo/browser-harness-dark.png       深色模式集成测试截图
package.json                        无依赖的测试与语法检查脚本
README.md                           安装、桥接、调试说明
```

## 当前边界与下一步

- 首版为非流式完整回答；下一步可改为 `stream: true` 的流式渲染，同时保留停止按钮。
- 超过 48,000 字的字幕目前会截断，并在界面与系统提示中说明；长视频后续应换成“带时间戳分块 + 按问题检索相关块”的 RAG，或先分块摘要再定位。
- 自动获取字幕沿用 Clipboard 脚本的 B 站公开接口；视频没有字幕、接口要求登录或 B 站调整接口时，会显示失败原因并允许重试或手动桥接。
- 若 B 站改版，只需调整 `getVideoInfo`、`ensureEntryButton` 与 `syncPanelPlacement` 中的选择器；核心上下文、API 和渲染函数独立于页面 DOM。
- 当前接口固定为 DeepSeek 官方地址，避免为了自定义代理而申请过宽的 `@connect` 权限。
