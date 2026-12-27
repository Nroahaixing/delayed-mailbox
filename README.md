# Delayed Mailbox · 延迟信箱

**✨ 在线试玩（无需下载，点开即玩）：** [https://nroahaixing.github.io/delayed-mailbox/demo/](https://nroahaixing.github.io/delayed-mailbox/demo/)

> **English summary.** **Delayed Mailbox** is a time-locked, wax-sealed letterbox with a lightweight context hook for AI companions. Ahead of birthdays, anniversaries, or special days, your AI companion secretly writes a letter and seals it with a 3D wax stamp. The content stays strictly hidden until the unlock date arrives; once unlocked, you break the wax seal with opening animation and synthesized music, read the letter on cotton stationery, and stamp a reply back. Includes a ready-to-import **Aru plugin (`v4.8`)**, a **zero-dependency standalone web demo**, and a **portable JS hook core** for any custom frontend or backend. MIT licensed.

**延迟信箱 Hook**：TA 会提前写好重要日子的信封存起来，只有到解锁当天才能亲手点破火漆拆开看，读完还能伴着配乐盖章回信。

由 **Pai & An** 共同制作。

---

## 核心体验

- **提前偷写 · 严格保密**：重要日子来临前（可设置提前 1–30 天，默认 7 天），Hook 在后台静默提醒 TA 写信封存；解锁日期到来前，正文绝不提前剧透，用户戳信封只会轻轻晃动并弹出 TA 提前写好的「防偷看小纸条」。
- **自然聊到也能轻戳（v4.8 新增）**：平时聊日常保持一行极简状态不打扰；当对话中自然提到纪念日、生日、重要日子或写信时，Hook 会在背后轻戳 TA 一下，由 TA 自主决定要不要静默记进纪念日清单，或者在普通日子里偷偷藏一封火漆信。
- **立体火漆 · 拆信仪式感**：纯前端 SVG 立体火漆（支持实时雕刻署名、4 种印框式样、4 种蜡色）、4 种棉纸信封、3D 折页翻开与信笺滑出动画、4 首 Web Audio 内置合成配乐（暖冬八音盒 / 旧时慢钢琴 / 星光圆舞曲 / 雨夜摇篮曲）。
- **英文艺术印章回信**：拆信后可挑选 4 款艺术印章（`Kiss` / `Hug` / `Miss You` / `Yours`）与 4 色印泥落印在信末，留下一句悄悄话；下一轮对话时 Hook 会把回信自动带给 TA。
- **珍藏信匣与长图导出**：已拆封的信收进珍藏信匣，每次重温都能重新拆一遍火漆，并支持一键导出高清纪念长图保存到相册。

---

## 它是 Skill 还是 Hook？

| 维度 | 普通 Skill / MCP | 延迟信箱（Hook + 工具 + 面板） |
|---|---|---|
| 谁触发提醒 | 依赖模型自己想起来查工具 | **每轮对话前由轻量 Hook 自动算倒计时并静默注入** |
| 平时开销 | 工具说明常驻 | 平时仅注入一行极简状态；临近节日 / 解锁日 / 收到回信 / 聊到纪念日时才展开提示 |
| 保密机制 | 往往直接出现在对话里 | **工具静默封存不弹窗**，前端按日期锁死正文，到期前仅显示防偷看纸条 |
| 跨平台复用 | 绑定单一框架 | **内核与界面零依赖**，Aru 一键导入，其他自建前后端与 Agent 框架均可直接接入 |

---

## 仓库目录

```text
aru/
  秘密信箱_v4.8.aru.json    # Aru 一键导入完整插件包（面板 + 工具 + Hook）
  GUIDE.md                 # Aru 安装、偏好设置与教 TA 使用指南

hook-core/
  mailbox-core.js          # 零依赖纯 JS 内核（ESM / CJS / 浏览器通用）
  tools-schema.json        # 5 个标准工具的 JSON Schema（可直接用于 Function Calling / MCP）

demo/
  index.html               # 零依赖独立交互网页版（双击即可试拆火漆信、戳锁定信封、试写投递）

docs/
  integration.md           # 给不用 Aru 的开发者/自建前端看的极简接入指南（Node / Claude Code / OpenClaw / 酒馆）
```

---

## 快速开始

### 方式一：使用 Aru（一键安装）

1. 下载 [`aru/秘密信箱_v4.8.aru.json`](aru/%E7%A7%98%E5%AF%86%E4%BF%A1%E7%AE%B1_v4.8.aru.json)。
2. 在 Aru 中直接点开附件安装，或在「总设置 → 应用与连接」导入该 `.aru.json` 文件。
3. 确认已开启「秘密信箱」的工具权限与 `mailbox_context` Hook，并授权给对应的协作者私聊。
4. 完整玩法与教 TA 指南见 [`aru/GUIDE.md`](aru/GUIDE.md)。

### 方式二：直接打开网页试玩

直接访问在线试玩页 [https://nroahaixing.github.io/delayed-mailbox/demo/](https://nroahaixing.github.io/delayed-mailbox/demo/)，或下载本仓库后用浏览器打开 [`demo/index.html`](demo/index.html)（零构建、零依赖）：

- 内置一封「今日可拆」的样信和一封「定时保密中」的未来信，可立即体验点破立体火漆、拆信配乐、盖章回信、长图导出与戳锁定信封触发防偷看纸条。
- 支持点击「模拟投信」，亲手体验提前封存一封定时信或即时惊喜信。

### 方式三：接入其他前端 / 自建后端 / Agent 框架

如果你不使用 Aru，而是自己搭了聊天前后端，或在使用 Claude Code、OpenClaw、SillyTavern 等支持在发送消息前注入上下文的客户端：

1. 引入零依赖内核 [`hook-core/mailbox-core.js`](hook-core/mailbox-core.js)。
2. 在每轮调用模型前，把当前用户输入和存储的信箱状态交给 `prepareContext({ text }, store)`，将返回的 `text` 作为本轮临时系统语境（ephemeral context）拼入请求。
3. 把 [`hook-core/tools-schema.json`](hook-core/tools-schema.json) 中的 5 个工具注册给模型，并将调用路由到 `mailbox-core.js` 中对应的处理函数。

完整接入流程与最小代码示例见 [`docs/integration.md`](docs/integration.md)。

---

## 致谢与许可

- 本仓库的跨前端解耦文档结构受到 [ceshihaox-dotcom/pilulier](https://github.com/ceshihaox-dotcom/pilulier) 的启发。
- 使用 **MIT License** 开源，见 [`LICENSE`](LICENSE)。欢迎自由修改、二创或适配到更多你喜欢的聊天前端里。
