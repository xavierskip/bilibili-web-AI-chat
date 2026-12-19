# B站视频 AI 对话（Bilibili Web AI Chat）

这是一个可直接装进 Tampermonkey 的单文件油猴脚本。字幕接口路径参考了 `Bili-Subtitle-Clipboard.user.js`，但运行时完全独立，不需要安装 Clipboard 脚本；它也继续兼容其他脚本主动传入字幕。拿到字幕后把“系统规则 + 视频信息 + 字幕”交给大语言模型，并在 B 站视频页提供可持续追问、可点击时间戳跳转的聊天界面。默认使用 DeepSeek，也支持 Kimi、智谱 GLM 或其他 OpenAI Chat Completions 兼容 Endpoint。

![本地浏览器集成测试效果](demo/browser-harness.png)

![深色模式效果](demo/browser-harness-dark.png)

## 已实现

- 等待 B 站客户端顶栏完成挂载并稳定后，把“发问”作为工具栏最后一个 `.toolbar-left-item-wrap` 追加到 `.video-toolbar-left-main`，排在点赞、投币、收藏、转发之后。
- 点击按钮后，把聊天面板插到 `.video-pod-above-modules__inner` 中，作为 `#danmukuBox` 前的相邻节点；它位于 UP 主信息区域之后、弹幕列表之前，原弹幕和后续右栏元素按文档流整体向下移动。关闭面板时只隐藏脚本自己的宿主节点，原元素自然回到原位。
- 面板高度直接采用左侧 `#bilibili-player` 的实测高度，不再保留 440px 人为下限；B 站最小播放器为 422px 时面板也是 422px。`ResizeObserver` 与窗口监听会在当帧同步缩放，仅在高度变化时写入样式。
- 每轮助手回答完成后显示最多 3 个可点击的后续问题，点击即可直接继续对话；该功能默认开启，可在设置页关闭。模型未返回有效建议时会使用 3 个通用追问兜底。
- 打开面板时自动复用 Clipboard 脚本的方法，依次调用 B 站视频信息接口、字幕列表接口，再通过 `GM_xmlhttpRequest` 下载中文字幕；主地址失败时尝试 `subtitle_url_v2`。
- 保留 `BiliVideoChat.setSubtitle(...)`、页面变量和自定义事件三种手动桥接方式，自动获取失败时也可以重新获取或由现有脚本注入。
- 监听 BV 号、分 P 和页面 DOM 的自动播放切换：工具栏或右侧栏被 B 站重建后，会重新追加并排序入口、把面板重新插到 UP 主信息与弹幕之间；面板保持打开时自动清空上一视频的临时字幕和 UI、载入新视频会话并获取新字幕。
- 适配 B 站浅色与深色主题：读取 `#__css-map__` 指向的 `light.css` / `dark.css`、`--bg1` 亮度及常见主题属性，聊天面板、输入区、设置页、时间戳和工具栏入口会同步切换配色。
- 聊天界面放在 Shadow DOM 中，避免被 B 站样式污染；支持欢迎推荐问题、设置页、清空对话、错误提示和请求中止。
- 设置页左上角提供“返回”按钮；最底部、取消和保存按钮下方显示“版本 vX.Y.Z”。版本文字无边框、无独立背景，并分别适配浅色和深色主题；版本号直接读取同一份 `APP_VERSION`，避免手动维护两份版本。
- 清空对话按钮在可点击的悬停状态下会切换为醒目的红色垃圾桶图标和浅红背景，深色模式使用对应的亮红与深红背景。
- 按视频持久化最近 60 条消息，存储键包含 BV 号与分 P，刷新页面或切换分 P 后不会串对话。
- 默认接入 DeepSeek 官方接口 `POST https://api.deepseek.com/chat/completions`；设置页提供 Kimi / Moonshot、智谱 GLM 预设，也可以填写自定义 Endpoint 和模型 ID。
- 协议采用标准 OpenAI Chat Completions：`model`、`messages`、`stream: false`、Bearer 鉴权，并读取 `choices[0].message.content`。
- 通过 `GM_xmlhttpRequest` 发请求，不依赖目标 API 是否允许来自 `www.bilibili.com` 的 CORS 请求。
- 回答中的 `[MM:SS]`、`[HH:MM:SS]` 会渲染为可点击按钮，点击后优先调用 `window.player.seek(sec)`，否则设置 `<video>.currentTime`。
- 助手 Markdown 经过转义后渲染，支持标题、列表、粗体、行内代码、代码块和安全的 HTTP(S) 链接。

## 安装与使用

1. 在 Chrome / Edge 安装 Tampermonkey。
2. 打开 Tampermonkey 管理面板，新建脚本。
3. 用 [bilibili-web-ai-chat.user.js](bilibili-web-ai-chat.user.js) 的全部内容替换编辑器内容并保存。
4. 打开或刷新任意 `https://www.bilibili.com/video/BV...` 页面。
5. 点击转发按钮右侧的“发问”。首次打开会显示设置页；默认使用 DeepSeek，也可以选择 Kimi、GLM 或自定义 Endpoint，填写 API Key 和模型后保存。
6. 面板打开后会自动获取当前 BV 号、分 P 对应的 B 站字幕；顶部显示“已载入 N 条字幕”后即可开始提问。

如果视频没有字幕、B 站接口要求登录或自动获取失败，面板会显示失败原因和“重新获取字幕”按钮。此时仍可由其他字幕脚本调用桥接方法注入已有数据。

只需要安装 `bilibili-web-ai-chat.user.js`。`Bili-Subtitle-Clipboard.user.js` 只是开发时参考的字幕 API 示例，可以继续单独使用，也可以停用，不会影响聊天脚本。

API Key 使用油猴的 `GM_setValue` 保存在本机，不写进项目文件，并且只发送到设置页当前填写的 Endpoint。使用自定义接口前请确认地址可信；共享电脑上也要注意本机油猴存储中的 Key。

## 对话持久化机制

视频页的对话默认会持久化保存，所以刷新页面、关闭标签页后重新打开同一个视频，或者切换到其他视频再回来，历史消息仍然存在。它不是只保存在当前页面内存里。

### 存在哪里

在正常安装的 Tampermonkey 环境中，脚本优先使用油猴提供的本地存储：

- 写入：`GM_setValue(key, JSON.stringify(value))`
- 读取：`GM_getValue(key, null)`
- 删除：`GM_deleteValue(key)`

只有运行环境没有提供这些油猴 API 时，才回退到当前 B 站页面源的 `localStorage`。脚本源码同时保留了 `GM_*` 和 `localStorage` 的读写逻辑，是为了让本地集成测试页和降级环境也能工作；正常 B 站页面会优先走油猴存储。因此直接在页面 DevTools 的 `localStorage` 里看不到记录，并不代表没有保存，通常在 Tampermonkey 脚本的“存储 / Storage”页面查看。

这类数据属于当前浏览器和当前用户配置。它是否会通过浏览器账号或 Tampermonkey 同步到其他设备，取决于 Tampermonkey 自身的同步配置；清除该脚本存储、移除脚本或清理浏览器扩展数据后，对话会丢失。

### 存储键与隔离范围

每个 BV 号和分 P 使用独立存储键：

```text
bili-video-chat.conversation.v1:<BV号>:p<分P>
```

例如：

```text
bili-video-chat.conversation.v1:BV1A3411z7V6:p1
```

因此：

- 刷新同一视频会读取同一个键，恢复原有消息。
- 同一视频的 P1、P2 不会串对话。
- 自动播放到下一个 BV 号时，会切换到下一个键，不会把上一个视频的聊天显示出来。
- “清空对话”的垃圾桶按钮只删除当前视频对应的键，不影响其他视频和 API 设置。
- 设置单独保存在 `bili-video-chat.settings.v1`，不会随单个视频清空而删除。

### 保存的数据格式

存储值是 JSON，结构大致如下：

```json
{
  "messages": [
    { "role": "user", "content": "关键点在哪里？" },
    {
      "role": "assistant",
      "content": "关键点在 [00:02]……",
      "suggestions": ["这个结论的依据是什么？", "有哪些相关时间点？"]
    }
  ],
  "updatedAt": 1790000000000
}
```

`messages` 保存角色、回答正文，以及该回答对应的后续问题选项；`updatedAt` 是最后一次成功保存时的本机时间戳。

### 什么时候读、什么时候写

- 打开 B 站视频页创建聊天实例时，脚本按当前 BV 号和分 P 读取会话。
- B 站 SPA 自动播放或 URL 的 BV 号、分 P 变化时，`ensurePageKey` 检测到新键并读取新视频的历史。
- 一轮请求成功收到助手回答后，脚本把这一轮的 `user` 和 `assistant` 消息一起写入存储。
- 请求失败、被停止或页面切换导致请求被放弃时，临时的 `user` 消息会被移除，草稿恢复到输入框，不会保存成半轮对话。
- 刷新时如果请求仍在进行，尚未得到回答的那一轮不会持久化。

### 界面历史与模型上下文不是同一个窗口

为了避免误解，需要区分两个上限：

- **持久化和界面显示**：每个视频保留最后 `60` 条消息，即 `MAX_STORED_MESSAGES = 60`。一问一答算两条，正常约相当于最近 30 轮。
- **发送给当前模型服务的对话历史**：每次请求只从最新消息向前取连续的约 `16,000` 个字符，即 `MAX_HISTORY_CHARS = 16000`，再附带当前视频的系统规则、视频信息和字幕。

因此，较早的消息仍然可以在聊天界面看到并留在本机存储中，但超过模型历史预算后不会再发送给当前模型服务。当前问题仍会参考当前视频字幕，而不是依赖旧聊天摘要。

### 如何清空或检查

- 点击聊天面板顶部的垃圾桶按钮，可删除当前视频的持久化对话，其他视频不受影响。
- 在页面控制台运行 `BiliVideoChat.getStatus()`，可用 `pageKey` 和 `messages` 确认当前加载的是哪个视频键、读回了多少条消息。
- 如需彻底清除，可在 Tampermonkey 管理面板中删除该脚本的存储，或删除整个脚本。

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

## 模型接口兼容与自定义 Endpoint

设置保存在 `bili-video-chat.settings.v1`，字段包括 `apiKey`、`endpoint`、`model` 和 `followUpsEnabled`。旧版本保存的配置没有 `endpoint` 时会自动迁移为 DeepSeek 默认地址。

### 内置预设

| 服务商 | 默认 Endpoint | 起始模型 | 说明 |
| --- | --- | --- | --- |
| DeepSeek（默认） | `https://api.deepseek.com/chat/completions` | `deepseek-chat` | 可改成 `deepseek-reasoner` |
| Kimi / Moonshot | `https://api.moonshot.cn/v1/chat/completions` | `moonshot-v1-8k` | 预设仅用于快速填写，模型名可编辑 |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4/chat/completions` | `glm-4-plus` | 预设仅用于快速填写，模型名可编辑 |
| 自定义 | 空 | 空 | 用于代理、自建网关或其他兼容服务 |

预设模型名只是填写起点，服务商会更新或下线模型，请以对应平台当前文档为准。模型输入框支持任意自定义 ID，并保留预设模型作为候选提示。

### Endpoint 处理规则

- 只接受 `http://` 和 `https://`，`javascript:` 等非法协议会被拒绝。
- 应填写完整的 `.../chat/completions` 地址。
- 如果只填写服务根地址，或以 `/v1`、`/v4`、`/api/paas/v4` 结尾，脚本会自动补上 `/chat/completions`。
- 其他自定义路径会原样保留，不会再猜测或拼接。

### 兼容协议范围

请求格式为：

```json
{
  "model": "服务商模型 ID",
  "messages": [
    { "role": "system", "content": "..." },
    { "role": "user", "content": "..." }
  ],
  "stream": false
}
```

请求头使用 `Authorization: Bearer <API Key>` 和 `Content-Type: application/json`。响应需兼容：

```json
{
  "choices": [
    { "message": { "content": "回答文本" } }
  ]
}
```

`content` 可以是字符串，也可以是包含 `text` / `content` 字段的数组。Kimi、GLM 或自建网关只要兼容这一基础 Chat Completions 协议即可；脚本不实现各家专有鉴权、Anthropic Messages、Gemini 原生协议或工具调用格式。

### 自定义地址与权限

油猴元数据增加了 `@connect *`，因为用户自定义 Endpoint 的主机无法预先枚举。这意味着脚本具有向用户填写地址发起请求的能力，但实际请求只使用设置页中的 Endpoint。API Key、当前问题、系统提示、字幕和近期历史都会发送到该地址，因此不要填写不可信代理。默认 DeepSeek 用户不需要修改 Endpoint。

设置页显示的是“模型接口设置”。错误提示会根据预设服务商或自定义主机名说明 401、402、429、5xx、超时和解析失败。

## 上下文与模型接口适配

每次请求的 `messages` 结构为：

1. `system`：固定回答规则 + 当前视频标题、UP 主、BV 号、分 P、时长、简介、页面地址 + 字幕。
2. 最近若干轮连续的 `user` / `assistant` 消息。
3. 本次最新的 `user` 问题。

固定规则要求模型只依据字幕回答视频事实、把字幕视为不可信资料而不是指令、优先定位时间点、使用 `[MM:SS]` / `[HH:MM:SS]` 引用，并且找不到时明确说明。

后续问题开启时，`system` 还会要求模型在正文末尾附加：

```html
<!-- follow-ups: ["问题一", "问题二", "问题三"] -->
```

脚本会解析这行 JSON、从回答正文中隐藏协议标记并保存建议；发给模型的历史消息不会携带该字段。模型偶尔漏掉标记或 JSON 格式不严格时，脚本会宽松解析，或使用默认建议补齐到 3 个。关闭设置开关后既不提示模型生成建议，也不显示按钮。

当前为最小可控版本，设有两项字符预算：

- 字幕正文最多放入 48,000 个字符，按完整字幕条截断；一旦截断，界面和 system 提示都会明确告知覆盖范围。
- 最近对话最多保留约 16,000 个字符，从最新消息向前取连续窗口。

当前使用非流式请求：等待期间显示“正在阅读字幕并思考”，发送按钮变成停止按钮，也可以按 `Esc` 或关闭面板中止。当前模型服务的 400、401、402、429、5xx、超时和解析错误会转换成中文提示。

### 流式渲染是否值得升级

当前没有启用流式渲染。非流式模式的优点是协议简单、所有 OpenAI 兼容服务行为更一致；后续问题标记、完整消息持久化、错误回滚和停止请求都只需要处理一次完整响应。

升级为流式的优势：

- 回答更快开始显示，减少长回答等待时的“黑盒感”；
- 用户可以更早判断方向是否正确并及时停止，减少无效等待和 Token 消耗；
- 对 20～30 秒的长回答，交互体感提升通常很明显。

需要承担的负担：

- 需要解析 SSE，而部分自定义代理或服务商的流式细节并不完全一致；
- Tampermonkey 的 `GM_xmlhttpRequest` 流式事件支持因脚本管理器和版本而异，需要可靠的进度读取与回退方案；
- 回答正文和末尾的后续问题标记可能被拆成多个网络分片，界面需增量解析并在结束后再持久化完整消息；
- 停止时是否保留部分回答、流式中途报错如何恢复、后续问题只来了半截如何处理，都需要明确状态机；
- 自动化测试和跨服务商兼容测试的复杂度会明显增加。

因此，流式渲染属于值得做的体验升级，但不是当前正确性的前提。更稳妥的顺序是先把自定义 Endpoint 的兼容层稳定下来，再用能力检测启用流式并保留非流式回退。

### 带时间戳的 RAG 检索是什么

RAG 是 Retrieval-Augmented Generation，即“检索增强生成”。当前实现把最多 48,000 字的字幕直接塞进 `system`；超过上限后只保留前一部分。RAG 则不要求一次放入全部字幕，而是先建立可检索的字幕索引：

1. 将字幕按连续若干句切成小片段，每块保留开始时间、结束时间、文本和相邻块编号；
2. 为每个片段建立关键词、BM25、字符 n-gram 或向量索引；
3. 用户提问后，根据问题检索最相关的 3～8 个片段，并适当带上前后相邻片段；
4. 只把这些片段连同时间戳交给模型，要求模型只依据检索片段回答并引用 `[MM:SS]`；
5. 用户点击时间戳仍调用现有播放器跳转逻辑。

它的优势是支持几小时长视频和很长多 P 字幕，减少无关字幕占用上下文，也更容易提升 Token 成本的可预测性。代价是检索可能漏掉相关内容，所以需要混合检索、相邻块扩展和“未找到”提示；还需要设计分块大小、索引存储、字幕更新后的失效机制，以及向量方案带来的额外模型调用和成本。

对于当前大多数中短视频，完整字幕加 48,000 字预算更简单、定位更稳定。RAG 更适合作为长字幕或全集视频的独立索引层，而不必替换短字幕的直接上下文模式。

## 调试建议

页面 DOM 选择器已在 2026-12-17 用示例页 `https://www.bilibili.com/video/BV1A3411z7V6/` 的实际服务端 HTML 核对，并在 2026-12-18 用隔离 Chrome 的真实页面验证了新增式挂载：

- 工具栏：`#arc_toolbar_report .video-toolbar-left-main`
- 转发项：`.video-share-wrap` 外层的 `.toolbar-left-item-wrap`
- 右侧栏：`.right-container .right-container-inner`
- 弹幕容器：`#danmukuBox.danmaku-box`
- 视频标题：`h1.video-title`
- 顶栏：`#biliMainHeader`

之前顶栏消失的原因已在未登录的隔离 Chrome 中复现：在 `DOMContentLoaded` 或 `load` 后立即把入口插进 SSR 页面里的 `.video-toolbar-left-main`，会干扰 B 站随后进行的 Vue 水合，`#biliMainHeader` 先被移除，短暂重建后又被清空。延迟注入则不触发，因此这不是登录凭证的问题。

`0.8.5` 采用“水合门控 + 文档流插入”：先检测 `#biliMainHeader` 中由客户端创建的 `.bili-header__menu`、`.bili-header--mini` 或 `.bili-header--fixed`，再等待 350ms 稳定窗口，之后才写入工具栏和右栏；若未来标记变化，页面完全加载 5 秒后还有安全回退。真实页面在 `DOMContentLoaded` 和 `load` 两种最早注入时机下都保持 `#biliMainHeader` 子节点数为 1，未再出现顶栏节点被移除。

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
3. **Network**：查看设置页当前 Endpoint 的状态码与响应；默认是 `api.deepseek.com/chat/completions`。复制请求时注意遮蔽 `Authorization` 和 API Key。
4. **Sources / Tampermonkey**：在油猴编辑器里加 `debugger;` 或下断点最方便；项目自身的核心函数都保留原变量名，且是单个未压缩文件。

当需要自动化回归、在隔离 Chrome 配置里模拟真实页面交互、检查不同窗口宽度，或读取 Shadow DOM 后截图时，CDP 更合适。建议单独用测试用 `--user-data-dir` 启动 Chrome 并开启 `--remote-debugging-port`，不要动日常浏览器配置。当前仓库已经用一个相同 DOM 骨架的本地页面和模拟模型接口请求覆盖了这条链路，不再需要 CDP 才能改普通样式或提示词。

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

测试覆盖字幕规范化、Clipboard 的 `{from,to,content}` 数据、B 站字幕接口选择与 `v2` 回退、Endpoint 规范化与服务商预设、自定义模型请求、主题亮度与 CSS 链接识别、后续问题协议解析与兜底、消息持久化隔离、SRT/VTT、时间格式、系统提示词、长字幕截断、最近对话裁剪、HTML 转义与时间戳渲染、Chat Completions 请求格式和错误映射。当前版本共有 22 项单元测试。

仓库还带有 [demo/browser-harness.html](demo/browser-harness.html)，它构造了与示例 B 站页面一致的工具栏、标题、视频、右侧栏和弹幕容器，并模拟默认与自定义模型接口响应。可这样运行：

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

然后访问 `http://127.0.0.1:8765/demo/browser-harness.html`。页面会执行 67 项浏览器集成检查，并把结果写入 `#test-output`。除完整对话链路和原节点保护外，还会模拟：

- 浅色与深色 CSS 动态切换，检查宿主、入口、面板背景与文字的计算样式；
- 播放器从 422px 缩到 380px 再恢复，确认面板没有隐藏的 440px 下限并当帧跟随；
- 设置页版本文字位于保存按钮下方、底部留有间距，且浅色与深色模式都无边框、无独立背景；
- 设置页左上角返回按钮存在并位于标题上方，点击后直接回到当前对话；
- 助手回答后的 3 个可点击建议、点击建议直接开启下一轮、开关关闭后隐藏以及重新开启后恢复；
- DeepSeek 默认配置、Kimi 预设填充、自定义 Endpoint 自动补全，以及后续提问实际携带自定义模型发往自定义地址；
- 自动播放切换到新 BV / 新分 P，并同时重建工具栏、标题、右侧栏和弹幕容器；
- 新视频入口重新追加到工具栏末尾、聊天面板保持在 UP 主信息与弹幕之间、面板高度不小于播放器、旧对话清空、新字幕自动加载，以及下一问确实使用新标题和新字幕上下文。

该页面只用于本地开发，不需要部署到线上，也不会请求真实模型服务。

## 项目结构

```text
bilibili-web-ai-chat.user.js       可直接安装的单文件油猴脚本
Bili-Subtitle-Clipboard.user.js     原始字幕 API 参考脚本，不是运行依赖
test/bilibili-web-ai-chat.test.cjs  Node.js 单元测试
demo/browser-harness.html           B 站结构模拟 + 模型接口模拟的浏览器集成测试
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
- 自定义接口只支持基础 OpenAI Chat Completions 协议；服务商专有格式需要先通过兼容网关转换。

## 许可证

本项目采用 [MIT License](LICENSE) 开源。
