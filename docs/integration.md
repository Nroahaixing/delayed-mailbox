# 接入指南：在非 Aru 前端 / 自建后端中接入「延迟信箱」

延迟信箱的核心并不绑定任何特定聊天软件。它由三块解耦的部分组成：

1. **轻量上下文 Hook（`prepareContext`）**：在每一轮把消息发给模型前执行，根据当前日期与信箱数据动态生成一段临时提醒（ephemeral context），只作用于这一轮请求，不写进永久聊天记录。
2. **5 个标准工具（`tools-schema.json`）**：供模型静默写信、递信、管理纪念日和标已读。
3. **纯前端展示页（`demo/index.html`）**：零框架依赖，负责立体火漆开信动画、防偷看纸条、Web Audio 配乐、盖章回信和长图导出。

---

## 1. 存储适配器

`hook-core/mailbox-core.js` 不绑定数据库，只需要传入一个极简的 `store` 对象（可以是 JSON 文件、SQLite、Redis 或浏览器的 `localStorage`）：

```js
// 示例：Node.js 本地 JSON 文件存储
const fs = require('fs');
const DATA_PATH = './mailbox-data.json';

const fileStore = {
  get(key) {
    if (!fs.existsSync(DATA_PATH)) return null;
    const all = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    return all[key] || null;
  },
  set(key, value) {
    const all = fs.existsSync(DATA_PATH)
      ? JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'))
      : {};
    all[key] = value;
    fs.writeFileSync(DATA_PATH, JSON.stringify(all, null, 2), 'utf8');
  }
};
```

---

## 2. 在发消息前挂载 Hook（通用机制）

在调用 LLM API 之前，用当前用户发出的文本调用 `prepareContext`，把得到的 `text` 作为**仅本轮生效**的动态语境拼进系统消息或用户消息头部；生成完毕后不要把这段注入内容持久化到历史消息里，避免重复堆积。

```js
const Mailbox = require('../hook-core/mailbox-core');

function buildPromptForTurn(userMessage, historyMessages) {
  // 1) 运行延迟信箱 Hook（自动检查今日解锁、节日倒计时、未读回信与纪念日关键词轻戳）
  const hook = Mailbox.prepareContext({ text: userMessage }, fileStore);

  // 2) 作为本轮临时系统语境注入（只发这一轮，不存进 historyMessages）
  return [
    ...historyMessages,
    { role: 'system', content: `[${hook.title}]\n${hook.text}` },
    { role: 'user', content: userMessage }
  ];
}
```

### Hook 会在什么时机「戳」模型？

- **平时日常**：只注入 1 行极简摘要（今日日期、待解锁封数、下一个节日倒计时），几乎不占上下文。
- **节日前 N 天（默认 7 天）**：若该节日今年还没写过信，自动弹出「秘密写信提醒」，引导模型先让用户转过身防剧透，再静默封存火漆信。
- **解锁日当天**：自动提示「今日解锁」，提醒模型把信封捧到用户眼前。
- **用户盖章回信后**：下一轮自动带入用户选的印章与悄悄话，模型回应后调用 `mark_reply_read`。
- **自然聊到纪念日 / 写信关键词**：触发「信箱轻戳 · 自主判断」，只轻轻提醒模型手里有信箱可用，记不记、写不写完全交给模型自己决定。

---

## 3. 注册工具与防剧透约定

把 `hook-core/tools-schema.json` 里的 5 个工具注册到你的 Function Calling 或 MCP 服务中，执行时直接转发给 `Mailbox.handleToolCall(toolName, args, fileStore)`：

```js
const result = Mailbox.handleToolCall(toolCall.name, toolCall.arguments, fileStore);
// result = { summary, openPanel, letterId?, panelState? }
```

**两条关键防剧透约定：**

1. **`write_secret_letter` 返回 `openPanel: false`**：后端与前端收到后不要自动弹出信箱面板，也不要在聊天气泡里回显信件标题或正文。
2. **发往前端的信件列表必须经过 `buildPanelState` / `sanitizeLetterForUser`**：在 `unlockDate` 到来之前或未拆封之前，服务端**彻底剔除 `content` 字段**，前端只能拿到标题、日期、火漆样式和 `peekNote`（防偷看纸条），从根源上保证用户抓包或误点也不会剧透。

---

## 4. 适配常见支持 Hook 的生态

### Claude Code（`UserPromptSubmit` Hook）

可以在 `.claude/settings.json` 中配置一个 `UserPromptSubmit` 钩子脚本：

1. 脚本从 stdin 读取当前用户 prompt；
2. 调用 `Mailbox.prepareContext({ text }, fileStore)`；
3. 将 `hook.text` 打印到 stdout，Claude Code 会自动把它作为本轮隐形上下文喂给模型；
4. 写信与递信动作通过一个轻量本地 CLI 或 MCP 工具暴露即可。

### OpenClaw / 自建 Agent

- 在会话前置钩子中调用 `prepareContext` 注入上下文；
- 配合定时任务（cron），在重要节日零点检查 `pendingReady` 列表，即可做到无需用户先开口、由 TA 主动推送消息把火漆信递到眼前。

### SillyTavern（酒馆扩展）

- 在扩展的 `generate_interceptor` / prompt 组装钩子中调用浏览器版的 `window.DelayedMailboxCore.prepareContext` 注入一段深度为 0 或 1 的临时系统提示；
- 用弹窗 iframe 或 Shadow DOM 挂载 `demo/index.html` 的信箱视图即可完成闭环。

---

## 5. 面板交互接口（供前端 UI 调用）

前端用户点破火漆、盖章回信、置顶、修改偏好或增删纪念日时，统一通过 `Mailbox.handlePanelAction(action, payload, fileStore)` 处理，返回最新的脱敏 `panelState`：

| action | payload | 说明 |
|---|---|---|
| `read` | `{}` | 读取完整脱敏面板状态 |
| `open_letter` | `{ id }` | 解锁日已到时打开信件并标记 `opened: true`；未到期抛 `peekNote` |
| `reply_letter` | `{ id, stamp, stampShape, inkColor, note }` | 落印英文艺术印章与悄悄话，标记 `replyReadByPartner: false` |
| `toggle_star` | `{ id }` | 置顶或取消珍藏星标 |
| `delete_letter` | `{ id }` | 删除指定信件 |
| `save_settings` | `{ partnerName, userName, leadDays, ... }` | 保存火漆署名、纸张、配乐、日夜光影等偏好 |
| `add_holiday` | `{ name, month, day, repeat, note }` | 添加纪念日或节日 |
| `remove_holiday` | `{ id }` | 移除节日 |
