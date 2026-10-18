# R4 — 气泡级勾选导出（P4）可行性与小债 5-8 修复方案

- 调研对象：官方内核 **0.2.1-rc.2**（`/Applications/DeepSeek Harness.app/Contents/Resources/app.asar`，`dsh/package.json` 的 `version` 实测为 `0.2.1-rc.2`）
- 调研日期：2026-10-19
- 调研范围：**只读**。除本文件外未写任何工作区文件；未提交、未动 `~/.dsh`、未跑 pnpm。
- 结论一句话：**Part A 判定「可做，但有前提」** —— 上游**没有**「每条气泡一个 list 座位」这种东西，逐行的唯一座位是**按 kind 分发的 keyed 座位** `conversation.chat.node`（同名 key 只能替换、不能并列追加）；可用的两条路是「assistant 消息用 `conversation.chat.assistant-actions`（拿到 durable `messageId`）+ 逐行勾选框走 DOM 注入（行节点自带 `data-chat-node-key` / `data-chat-flow-kind`）」，映射回内容必须再拿一层运行时快照，而这一层**本轮未能证实**（见文末「未能验证的部分」第 1 条）。**Part B 的四条小债里第 6 条已经在当前工作区被改掉了**（`index.js:373-395`），其余三条各自有明确的 `file:line` 与最小改法。

---

## 0. 证据来源与复核方式

本报告的 asar 证据全部来自**把内核里的实包解出来再 grep**，行号与 asar 内文件逐一对应。解包器是我这一轮临时写的（只读约束下没进仓库，放在 `/tmp/dsm-r4/extract.cjs`，`/tmp` 被清就没了）；要重建同样的工作区，照 `test/extract-asar-pkgs.py` 的做法读 asar 头部即可，最小可用读法（Node）：

```bash
# 读 asar 成员列表：16 字节头 + JSON 目录表，成员数据在 base = 16 + jsonLength（4 字节对齐）之后
node -e '
const fs=require("fs"),p=process.argv[1];const fd=fs.openSync(p,"r");const h=Buffer.alloc(16);fs.readSync(fd,h,0,16,0);
const n=h.readUInt32LE(12),b=Buffer.alloc(n);fs.readSync(fd,b,0,n,16);const H=JSON.parse(b.toString());
const walk=(x,pre)=>Object.entries(x.files||{}).forEach(([k,v])=>v.files?walk(v,pre+"/"+k):console.log(pre+"/"+k));walk(H,"");
' "/Applications/DeepSeek Harness.app/Contents/Resources/app.asar" | grep dsh-client-ui-chat
```

（成员带 `"unpacked": true` 或没有 `offset` 的要跳过；我的解包器另外只取 <8MB 的 `.js/.cjs/.mjs/.css/.json/.md`，全量 `@deepseek-ai/*` 约 83MB / 5153 个文件。）

> 本轮的 asar 与 `research/R1-client-slots.md` 引用的**不是同一版**：R1 引的 web 壳是 `dsh-web-frontend/dist/assets/index-5SrrfWpU.js`，当前内核是 `index-CN7NIWNw.js`。R1 的 workspace 四个座位行号（W:4299-4330 等）本轮未复核，引用时请重查。

| 别名 | asar 内绝对路径 |
|---|---|
| **CHAT** | `/dsh/node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js` |
| **CONV** | `/dsh/node_modules/@deepseek-ai/dsh-client-ui-conversation/lib/client.js` |
| **SC** | `/dsh/node_modules/@deepseek-ai/dsh-api-session-controller/lib/index.js` |
| **SCH** | `/dsh/node_modules/@deepseek-ai/dsh-api-session-controller/lib/typert.host.js` |
| **SCT** | `/dsh/node_modules/@deepseek-ai/dsh-api-session-controller/lib/types/index.js` |
| **JOBS** | `/dsh/node_modules/@deepseek-ai/dsh-client-ui-jobs/lib/client.js` |
| **WS** | `/dsh/node_modules/@deepseek-ai/dsh-client-ui-workspace/lib/client.js` |
| **CHATREADME** | `/dsh/node_modules/@deepseek-ai/dsh-client-ui-chat/README.md` |
| **EXPORTREADME** | `/dsh/node_modules/@deepseek-ai/dsh-session-log-export/README.md` |

**⚠️ Part B 的行号是「当前工作区」的行号，而当前工作区正在被改**：

```
$ git status --porcelain
 M README.md
 M README.zh-TW.md
 M README.zh.md
 M client.js
 M index.js
$ shasum -a 256 client.js index.js      # 2026-10-19 02:35 前后
client.js  da3353d03f424412…
index.js   2cf1997595e0c101…
$ wc -l client.js index.js
    2728 client.js
     820 index.js
```

`client.js` 比 HEAD 多 569 行、`index.js` 多 200 行，mtime 分别是 02:27:15 / 02:24:57 —— **另一个 teammate 正在同一批文件里做「导出会话」（第 2 项），已经落盘**：`client.js` 里已有 `runExport` / `readSessionHistory` / `historyToMarkdown` / `historyToHtml` / `printHtml` / `ExportSubmenuMenuItem` / `SessionExportDialog`，`index.js` 里已有 `writeExportFile` / `revealPath`。本报告 Part B 的行号以 `da3353d0…` / `2cf19975…` 这两版为准；**动手前先 `shasum -a 256` 对一次**，不要按行号盲改。

同一次调研的稍晚快照里，`test/client.test.mjs` / `test/host.test.mjs` / `PRODUCT-DESIGN.md` 也进入了 `M` —— 即**测试文件同样在动**。本报告里引用的测试锚点（`test/client.test.mjs:184`、`:193-197`、`test/host.test.mjs:81`）与「64/31 项」的计数都可能在开工时已经变了；按代码片段定位，不要按行号。

---

# Part A —— 气泡级勾选导出（第 4 项）

## A1 (a) 上游到底有哪些座位 —— 消息列表 / 单条气泡

### A1.1 完整座位树（只看会话区）

会话区座位由 `@deepseek-ai/dsh-client-ui-conversation` 与 `@deepseek-ai/dsh-client-ui-chat` 两家声明。逐条 grep `"<name>": { kind: … }` 得到（命令见 §0）：

| 座位 | kind | 声明处（asar 路径 : 行） |
|---|---|---|
| `main.conversation` | single | CONV:20026 |
| `conversation.content` | factory | CONV:19734 |
| `conversation.session` | single | CONV:19738 |
| `conversation.view` | **list** | CONV:19798 |
| `conversation.composer` | chain | CONV:19742 |
| `conversation.composer.bar` | single | CONV:19746 |
| `conversation.composer.dock` | list | CONV:19916 |
| `conversation.input.dock` / `.overlay` / `.left` / `.right` | list | CONV:19750 / 19888 / 19896 / 19904 |
| `conversation.session.header.actions` / `.utilities` | list | CONV:19855 / 19859 |
| `conversation.chat.flow` | single | CHAT:13229 |
| **`conversation.chat.node`** | **keyed** | **CHAT:13211** |
| `conversation.chat.turnTail` | **list** | CHAT:7271 |
| `conversation.chat.assistant-actions` | **list** | CHAT:7275 |
| `conversation.chat.reasoning.body` | single | CHAT:7215 |
| `conversation.chat.user.images` | single | CHAT:13159 |
| `conversation.chat.message.images` | single | CHAT:7219 |
| `conversation.chat.commandview` | keyed | CHAT:7230 |
| `conversation.user.text.node` | keyed | CONV:19505 |
| `shell.overlay` | list | `dsh-client-ui-layout/lib/client.js:643` |

### A1.2 关键事实：逐行座位只有一个，而且是 keyed

`ui-chat` 全文的 `renderSlot(` / `renderFactorySlot(` 调用点**只有 10 处**（`grep -n 'renderSlot(\|renderFactorySlot(' CHAT`）：

```
CHAT:2913  conversation.chat.flow
CHAT:3815  conversation.chat.node        ← 唯一的「每一行」座位
CHAT:5417  conversation.chat.user.content (factory)
CHAT:6183  conversation.chat.reasoning.body
CHAT:6305  conversation.chat.message.images
CHAT:6506  conversation.chat.commandview
CHAT:6549  conversation.chat.reasoning.content (factory)
CHAT:6977  conversation.chat.turnTail
CHAT:6988  conversation.chat.assistant-actions
CHAT:7308  conversation.chat.user.images
CHAT:7333  conversation.user.text (factory)
```

`conversation.chat.node` 的渲染调用（CHAT:3815-3823）：

```js
children: renderSlot("conversation.chat.node", routedOwner, {
    entryKey: routedNode.kind,          // ← 按 node.kind 分发
    hookContext,
    fallback: <JsonBlock label={t("message.unknownSurface", { type: routedNode.kind })} … />
})
```

即：**一个 node kind 只对应一个渲染条目**（keyed 座位，`entryKey` 就是 `kind`），不是「在气泡旁边再插一个 list」。内置 kind 一共 15 个，全部由 ui-chat 自己注册（CHAT:7185-7285）：`user` / `steering` / `context` / `turn-trigger` / `system-prompt` / `assistant-step` / `command` / `manual-compaction` / `compaction` / `model-retry` / `turn-error` / `turn-max-tokens` / `turn-process` / `turn-tail` / `unknown`。

**替换语义（官方文档口径）**：CHATREADME:71 写「Another plugin replaces one control by registering the same id and the same order; … a lower `priority` picks the replacement」，CHATREADME:120 写「Its official entry registers at priority 100 … **A replacement uses a lower priority number**」。⇒ 同一个 key 是**替换**，不是并列追加；想在气泡上「加」东西，只能把整个气泡接管过来自己画。

### A1.3 逐行能用的三个座位（含 props 形状）

1. **`conversation.chat.node`（keyed，scope session）** —— 唯一真正逐行的座位。收到的 props = `routedOwner` = `{ node, groupPart?, cwd, openFile, inspectCall, forkAt, loadImage, fileMentions, turnProcess, hookContext, t, … }`（owner 组装见 CHAT:3776-3800）。`node` 的形状见 §A2。
2. **`conversation.chat.turnTail`（list，scope session）** —— 每个 turn 尾部一行，props **只有 `{ turn, seq, openFile }`**（CHAT:6977-6981）。**没有 messageId**。
3. **`conversation.chat.assistant-actions`（list，scope session）** —— assistant 消息的动作行，props **只有 `{ messageId }`**（CHAT:6988）。**这是上游唯一一个直接递出 durable message id 的逐消息座位**，但只覆盖 assistant 消息（`closing.finalNode.messageId`，`closing` 由「该 turn 最后一个有文本的 assistant 定稿」选出，CHAT:6987 + CHAT:11094-11112）。

> 侧面证据：CHATREADME:42-44 明确写 `conversation.chat.user.content` 这个 factory「renders only the user content stack … Direct callers need a Session binding and supply their own row wrapper」「**is not a global user-content override entry point**」。⇒ 上游**故意**不给「用户气泡级外挂」这条路。

## A2 (b) 每行拿到什么 payload，够不够当勾选的主键

### A2.1 node 形状（`chatNode()`，CHAT:7685-7697）

```js
function chatNode(context, kind, anchorSeq, data, options = {}) {
  return {
    key: context.key,        // “engine-owned stable key”（CHAT:7677 注释原文）
    kind,                    // 分发键 = conversation.chat.node 的 entryKey
    id: context.id,          // ← Definition 的 match() 给的业务 id
    target: "chat",
    anchorSeq,               // 排序/定位用的 seq（可能是合成值，见 CHAT:7648-7654）
    location: …, visibility, groupTree, data
  };
}
```

各 kind 的 `id` 来源（Definition 的 `match()`）：

| kind | `match()` 返回的 id | 证据 |
|---|---|---|
| `user` / `steering` / `context` | `String(event.data.id)` —— **durable 用户消息 id** | CHAT:9848-9851 |
| `assistant-step` | `` `${event.data.turn}:${event.data.step}` `` —— **不是 message id** | CHAT:8102-8113 |
| `turn-error` / `turn-max-tokens` / `turn-process` | `String(turn)` | CHAT:10520-10527 / 10596-10600 / 10763-10766 |
| `model-retry` | `retryId` | CHAT:10440-10456 |
| `tool-call` | `String(callId)` | CHAT:10370-10397 |

assistant 的真实 message id 另挂一处：`finalNode.messageId = event.data.message.id`（CHAT:8023），并且只在 `assistant-step` 的 `data.finalNode` 上；`turn-tail` 的 `closing.finalNode.messageId` 又是它的二次投影（CHAT:11099-11112）。

### A2.2 行 DOM 上真的挂了什么（CHAT:3802-3815）

```jsx
<div
  data-chat-anchor-key={flowKey}          // = node.key（response 部分；有 groupPart 时是 JSON）
  data-chat-flow-key={flowKey}
  data-chat-paging-anchor={…}
  data-chat-node-key={routedNode.key}     // = node.key
  data-chat-group-part={groupPart}
  data-chat-flow-kind={routedNode.kind}   // = kind
  data-chat-turn={turn}
  data-turn-process-member / -hidden / -answer
>…</div>
```

**结论（可做勾选键，但不是导出键）**：行上能拿到 `node.key`、`node.kind`、`turn`，**拿不到** `id` / `anchorSeq` / `messageId`。`node.key` 是引擎给的稳定键（CHAT:7677-7687 的注释原文是 “the engine-owned stable key”），跨重渲染/翻页存活，**适合做选择集的主键**；但它本身**不能反解出** seq 或 message id —— 打勾之后要导出，必须再有一层「key → 内容」的解析（§A4 的 R1/R2）。

### A2.3 稳定性评估

- **`node.key` 稳定**：同一个 durable 事件重放得到同一 key（`context.key` 由 assembler 生成，CHAT:7685-7696 只是搬运）；`data-chat-paging-anchor` 与滚动位置恢复也依赖它（CHATREADME:165「a remounted row is resolved by the same semantic key」）。
- **但 transcript 是「按键保留、按窗口加载」**：CHATREADME:194 写「older transcript nodes become available only after Session Controller loads the preceding event page」；CHAT:8150 描述被隐藏的 node「keeps its already-published key instead of removing it」。⇒ 行会因翻页而**新增/卸载**，选择集必须存在 React 之外（模块级 Map + `useSyncExternalStore`，与插件现有的 unread/notice 同一套写法，`client.js` 的 `subscribeUnread` 一类）。
- **不是虚拟列表**：CHATREADME:154「The turn rail mounts only visible marks, overscan, and the focused mark's neighbors … **the transcript itself remains fully mounted**」。⇒ DOM 注入不会因为虚拟化丢掉远处的勾选框，只会在「未加载的历史」里不存在。

## A3 (c) 选择能不能映射回内容（冷会话）

### A3.1 `session/page` 的真实契约（实测 schema，不是文档转述）

请求（SCH:1729 的 jsonSchema，字段原文）：

```json
{
  "address": { "kind": "session", "sessionId": "…" }
            | { "kind": "subagent", "parentSessionId": "…", "childSessionId": "…", "mode": "one-shot|continuable|unknown" },
  "throughSeq": <number, 必填>,   // “Inclusive log cut obtained from the corresponding follow opening frame.”
  "beforeSeq": <number, 可选>,
  "maxMessages": <number, 可选>,
  "turnWindow": { "minMessages": n, "minTurns": n }   // 可选
}
```

返回（SCH:1745）：`{ records: [{ type: "event", event: { type, seq, time, data, … } }], hasMore: boolean }`。语义注释在 SCT:549-556「Read one cold-safe, message-aligned Session history page.」

**`throughSeq` 是必填的**（`required: ["address", "throughSeq"]`，SCH:1729/1735）；宿主实现 SC:1675-1679 `validatePageRequest` 只要求「≥ -1 的整数」，但 **`throughSeq: -1` 会返回空页**：SC:1483 把 `-1` 原样传下去，SC:1717-1718 `paginate` 里 `end = Math.min(throughSeq + 1, beforeSeq ?? throughSeq + 1)` ⇒ `end = 0` ⇒ `events.slice(0, 0)`。**所以 `session/page` 不能当成「给我这个会话的历史」直接调**，必须自带 cut。

### A3.2 插件已经解决了 cut 的来源（现有代码，直接复用）

`client.js:2252-2280`（当前工作区版）`readSessionHistory(sessionId)`：

```js
const cut = await callHost(() => sessionRemote.projections({ sessionId }));   // client.js:2254
const asOfSeq = cut.value?.asOfSeq;                                            // client.js:2256
// 然后按 throughSeq: asOfSeq + beforeSeq 逐页向前翻，最后按 seq 排序去重
```

注释原文（client.js:2245-2247）：「`session/page` needs a cut (`throughSeq`) and refuses to guess one, so the cut comes from `session/projections` — the same sequence space, so the value is usable as-is.」`session/projections` 返回的 `asOfSeq` 在 SC:601/628 确认与 page 同一序号空间。

> 另一条等价路线是 `session/follow` 的 opening frame 带 `cursor`（SC:1574-1585 `type: "snapshot", cursor, records, hasMore`），`session/page` 的注释说的就是它；但它是 stream，**比 `projections.asOfSeq` 麻烦**，不建议为导出单独开流。

### A3.3 冷会话能不能映射

- **能**：`session/page` 的 `sourceFor` 走 `ctx.sessionQuery.observeSession`（SC:1631-1648），注释与命名都是 cold-safe；`sourceFor(address, signal, false)` 不激活 Agent（SC:1485）。所以「会话没打开也能按 seq 读事件」成立。
- **但**：插件手上只有 `node.key`，**没有 seq**。要按 seq 过滤导出，必须先有「key → seq」的解析（§A4 R1/R2）。
- **另一条更粗的替代**：`session/search`，但它只返回 `{ sessionId, snippet }`，`snippet` 被截到 240 字符、最多 20 条（SC:2070-2084 + SC:1887-1894），**不足以重建全文**，只能用来定位会话。

### A3.4 顺带发现：上游已有「整会话导出」

`EXPORTREADME:9`/`:22-23`：内核自带 `@deepseek-ai/dsh-session-log-export`，在 Session Header 的 more-actions 里放 `Download session log`，另有 `/export` 斜杠命令，产出 `dsh-session-<id>.zip`（会话 + 子会话 + 附件）。⇒ 第 2 项（导出 Markdown/HTML）与它**功能重叠但格式不同**；第 4 项（气泡级勾选）是它完全没有的能力，差异化成立。

## A4 (d) 具体设计

### A4.0 方案取舍

| 方案 | 做法 | 判定 |
|---|---|---|
| **A. 替换 keyed 渲染器** | 向 `conversation.chat.node` 注册 `key: "user"` / `"assistant-step"`、且 priority 更低，接管气泡自己画 | ❌ **不做**。CHATREADME:42-44 明说 content factory「不是全局用户内容覆盖入口」「调用方自己提供行外壳」；要复刻 `UserStyleBubble` 的 pending/echo、时间戳、复制控件、`data-message-attachments` 等（CHAT:7297-7350 只是内容栈），一个版本改一次内部结构就烂 |
| **B. 纯 list 座位** | 只在 `conversation.chat.turnTail` / `conversation.chat.assistant-actions` 上挂勾选 | ⚠️ **可做但粒度不够**：turnTail 只有 turn 级 `seq`；assistant-actions 有 `messageId` 但只覆盖 assistant |
| **C. DOM 注入（推荐主路）** | 往每个 `[data-chat-flow-kind]` 行里插一个勾选框，键用 `data-chat-node-key` | ✅ **推荐**。与插件现有「工作区表头按钮」同一技术（`client.js:1735` / `1793`、`installHeaderButton`），行属性是上游**显式暴露**的（CHAT:3805-3810），不是猜 class 名 |
| **D. C + B 组合（最终建议）** | assistant 消息走真座位拿 `messageId`；user/其他行走 DOM 注入拿 `node.key`；导出统一按「解析出的 seq 集合」过滤 | ✅ **建议落地形态** |

### A4.1 选择键与状态存放

```js
// 模块级，不进 React state：
const selectedNodeKeys = new Set();      // 主键 = data-chat-node-key（引擎稳定键）
const selectedMessageIds = new Set();    // assistant-actions 座位给的真 message id
// 订阅用 useSyncExternalStore(subscribeSelection, readSelection, readSelection)，
// 与 client.js 现有 subscribeUnread / subscribeItems 同一写法（client.js:872-895 一带）。
```

**为什么两层键都要**：`node.key` 覆盖所有行但你反解不出内容；`messageId` 直接可用但只有 assistant 有。导出时以 `messageId` 优先、`node.key` 兜底。

### A4.2 「key → 内容」的两条解析路径

- **R1（首选，需运行时证实）**：客户端 `uiConversation` 服务。ui-chat 自己就是这么读的：`CHAT:13216-13220` `ctx.slots.inject("conversation.chat.flow", …)` 的 `inject: (sessionId) => { const binding = ctx.sessions.binding(sessionId); return nodeSources(binding); }`，而 `nodeSources`（CHAT:13195-13205）返回 `keyedHooks: { chatNode: (key) => chat.getSnapshot().nodes.source(key), … }`；`CHAT:13203` 还用 `conversation.snapshot.getSnapshot().views.grouped("chat")`。对应地，第三方插件可尝试：

  ```js
  const binding = ctx.get("sessions").binding(sessionId);
  const conversation = ctx.get("uiConversation").binding(binding);
  const node = conversation.snapshot.getSnapshot().nodes.get(nodeKey);
  // node → { id, kind, anchorSeq, location, data:{content|blocks|finalNode:{messageId}} }
  ```

  **取 seq 要用哪个字段（实现期实测修正，2026-10-19）**：`anchorSeq` 只对 `user` / `steering`（= `user/message` 的 event.seq，CHAT:9890 一带）与 tool-call（= `tool/call` 的 event.seq，CHAT:10441）等于 durable seq；**assistant-step 的 `anchorSeq` 是 `firstVisibleSeq`，指向 `assistant/live-chunk`**（CHAT:7995-7996 / 8076 / 8155），拿它过滤 records 会把整条助手消息丢掉。assistant 行要取 `node.data.finalNode.seq`（finalNode 来自 `assistant/message`，其 seq 就是 event.seq，CHAT:8022-8025），取不到再交回 R2 兜底；其余 kind 才用 `anchorSeq`。

  **未证实点**：`ctx.get("uiConversation")` 对第三方客户端插件是否可解析（Cordis 服务隔离/是否公开），以及 `nodes.get(key)` 是否在服务的公开面里。**必须先在真机 GUI 里探一次**（或 `cordis_inspect_query` 查 client 侧服务）。静态层已证实：`uiConversation` 是 `super(ctx, "uiConversation")` 注册的 Cordis Service，包内无 `isolate(`，且同包的另一个服务就用 `ctx.get("uiConversation")` 取它（`/tmp/ui-conv.js:4041`、`:4976`）。
- **R2（兜底，纯 DOM + page）**：DOM 顺序即日志顺序。按 `[data-chat-turn]` 分组，用 `readSessionHistory(sessionId)`（client.js:2252-2280）拿到 `records`，在客户端把 `turn/start` → `user/message` → `assistant/message` 与行序对齐，得到每行对应的 `event.seq`。**只在 R1 不可用时使用**，且必须在取得行序时把 `visibility === "hidden"` 的行排除（上游会保留隐藏行的 key，CHAT:8150；可见性判定见 CHAT:8200-8202 `isVisibleChatNode`）。

### A4.3 复用第 2 项的渲染器（关键：不要另写一套）

当前工作区里第 2 项已经落盘，气泡级导出**必须**直接复用这几个纯函数（都在 `client.js`）：

| 函数 | 位置 | 复用方式 |
|---|---|---|
| `recordsToMessages(records)` | `client.js:2076-2094` | 把 `session/page` 的 records 折成 `{role, text, time?}`；气泡级导出只需在过滤后调用 |
| `eventToExportMessage(event)` | `client.js:2053-2069` | 单事件 → 导出消息（`user/message` / `assistant/message` / `tool/call`，其余丢弃） |
| `historyToMarkdown(messages, meta, t)` | `client.js:2155-2167` | 直接复用；meta 里 `metaMessages` 会自然变成选中条数 |
| `historyToHtml(messages, meta, t)` | `client.js:2176-2205` | 同上 |
| `printHtml(html)` | `client.js:2216-2240` | 同上 |
| `readSessionHistory(sessionId)` | `client.js:2252-2280` | 同上（含 `EXPORT_MAX_PAGES`/`EXPORT_PAGE_MESSAGES` 上限） |
| `writeExportFile(fileName, content)` | `index.js:557-588`（宿主 Remote，client 侧 descriptor 在 `client.js:2502-2519`） | 落 `~/Downloads`，重名自动 `-2`/`-3` |
| `revealPath(path)` | `index.js:618-625`（descriptor `client.js:2520-2534`） | 导出后「在访达中显示」 |

**最小改动面**：在 `recordsToMessages` 之上加一层 `filterRecordsToSelection(records, selection, resolver)`：

```js
// 伪代码（按 R1 解析时）
function filterRecordsToSelection(records, selectedSeqs) {
  return records.filter((record) => typeof record?.event?.seq === "number" && selectedSeqs.has(record.event.seq));
}
```

即：**第 2 项的导出管线一行不改**，只是喂给它的 records 先按选中集合过滤；`runExport` 的 outlet 分支（copy/md/html/print，`client.js:2306-2317`）原样复用。入口建议：气泡勾选后出现一条浮动条（挂在 `shell.overlay`，与现有 `ExportDialog` 同一套 `ctx.slots.register`，`client.js:2626-2631`），按钮 = 「导出所选 N 条」。

### A4.4 勾选框怎么落到行上（DOM 注入要点）

沿用 `installHeaderButton`（`client.js:1820-1856`，当前版）已验证的模式：`MutationObserver`（`childList+subtree`）→ `requestAnimationFrame` 合并 → `sync()` 里幂等挂载/摘除；`ctx.effect(() => installX(), "…")` 收尾时 `disconnect` + 移除节点。差异点：

- 锚点改为 `document.querySelectorAll('[data-chat-flow-kind]')`（一个会话可能几十行，需按 `data-chat-node-key` 建 `WeakMap` 记账，避免每帧重扫属性）。
- **只在当前主视图会话注入**：`mainSessionId()`（`client.js:321-331`，`retainedBy.mainView > 0`）不变时才挂；切会话时清空选择集（选择集带 `sessionId` 归属）。
- 隐藏行（`data-turn-process-hidden`、被折叠的 process 组，CHAT:3812-3813 / 4213-4215）不注入，避免出现「看不见但被选中」。

## A5 (e) 判定与风险

**判定：doable with caveats（可做，有前提）。**

1. **「气泡上挂勾选框」上游没有一等座位** —— 逐行座位 `conversation.chat.node` 是 keyed 替换语义（§A1.2）。主路只能 DOM 注入；这不是偷懒，是上游设计（CHATREADME:44 明文）。
2. **assistant 消息有真座位**：`conversation.chat.assistant-actions` 递 `messageId`（CHAT:6988），这一半完全干净。
3. **导出侧已经就绪**：第 2 项的 `readSessionHistory` + 两个渲染器 + 宿主写文件/访达都能直接复用（§A4.3），**不需要任何新依赖**。
4. **前提**：R1（`ctx.get("uiConversation")` 可解析）必须在真机探明；探不成就只能用 R2（行序对齐），精度下降。

### 风险清单

| 风险 | 具体表现 | 证据 / 缓解 |
|---|---|---|
| **上游 DOM 属性依赖** | `data-chat-node-key` / `data-chat-flow-kind` / `data-chat-turn` 是 ui-chat 内部渲染的产物，不是文档承诺 | CHAT:3805-3813 是**源代码里的显式属性**（比猜 CSS module class 名稳，后者哈希前缀会变）；但升级仍可能改名 ⇒ `test/compat.test.mjs` 现有的「从 client.js 现取符号回内核找」机制应扩一条：把这 3 个属性名加进去 |
| **keyed 替换语义误用** | 若误以为能「追加」渲染器而注册了 `user`，会**替换**内置气泡（priority 更低者胜），表现为气泡整个变样 | CHATREADME:71 / :120；本报告 §A1.2。缓解：不注册该 key，走 DOM |
| **虚拟化** | 无 —— transcript 全量挂载；但**未加载的历史行不存在** | CHATREADME:154；CHATREADME:194。缓解：选择集按 key 存，翻页后再出现时自动恢复勾选 |
| **冷会话** | 会话没打开时，`session/page` 可读（cold-safe），但插件**没有 seq**；`throughSeq: -1` 返回**空页** | SC:1675-1679 / :1483 / :1717-1718；SCT:549。缓解：走 §A3.2 的 `projections.asOfSeq` |
| **重渲染丢选择** | 折叠/展开、work-details 模式切换都会重挂行 | CHATREADME:104「Group sources, member parents, and keys survive display-mode changes」+ CHAT:8150 ⇒ key 存活；选择集必须放模块级 store（`useSyncExternalStore`），**不能放组件 state** |
| **跨会话串味** | 切会话后选择集不该跟过去 | 选择集记录 `sessionId`；`mainSessionId()`（client.js:321-331）变化即清 |
| **与第 2 项写冲突** | `client.js` 正被另一个 teammate 改（`git status` 显示 M，+569 行） | §0 的哈希锚点；开工前重对哈希、只加新函数不改既有导出函数 |

---

# Part B —— 小债 5-8 的最小修复方案

> 全部以 `index.js` = `2cf19975…`（820 行）、`client.js` = `da3353d0…`（2728 行）为准。

## 债 5：子会话删除失败的数量没有在 UI 上体现

**现状（宿主半已经算了，客户端单删路径丢了）**

- `index.js:361-371` `deleteSession`：父会话删成功后 `collectSubtree` → `deleteSessions(children)`；`batch.failed > 0` 时返回 `{ ...outcome, failed: batch.failed }`，**`ok` 保持 `true`**（注释原文 index.js:369：「the parent session is already gone, so the main goal is met; when a few child sessions survive, only the count is recorded and `ok` stays unchanged」）。
- 客户端**批量**路径已经展示：`client.js:1893-1896`
  ```js
  if ((value.failed ?? 0) > 0) {
      setPartial({ done: value.deleted ?? 0, failed: value.failed });
      return;
  }
  ```
  文案走 `delete.archivedPartial`（`client.js:62` / `:152`，中英各一份）。
- 客户端**单条**路径没有这一段：`client.js:1900-1907`
  ```js
  const call = await callHost(() => sessionMenuRemote.deleteSession(request.sessionId));
  const value = call.value;
  if (!call.ok) throw new Error(reasonOf(call.message));
  if (value === null || typeof value !== "object" || value.ok !== true) throw new Error(reasonOf(businessFailure(value, t)));
  setMarked(request.sessionId, false);
  if (wasMainView) clearMainView();
  closeDeleteDialog();          // ← 子会话失败时也走这里，静默关窗
  ```
  `value.ok === true` 且有 `value.failed > 0` ⇒ 弹窗正常关闭，用户以为全删干净了。

**最小改法**（只改 `client.js` 单删分支，约 5 行）

1. `client.js:1907` 的 `closeDeleteDialog();` 之前插入：
   ```js
   if ((value.failed ?? 0) > 0) {
       setPartial({ done: 1, failed: value.failed });
       return;
   }
   ```
   （`setMarked` / `clearMainView` 保持在前面：父会话确实没了，行该消失。）
2. 新增文案键（单条语境说「子会话」更准确，不要复用「已删除 N 个」那句）：
   `zh`：「会话已删除，但有 {failed} 个子会话未能删除。」`en`：「Session deleted, but {failed} sub-session(s) could not be deleted.」
   插值走 `t("delete.partial", { failed })`（占位符 `{failed}`，符合硬约束 5）。
3. 渲染位置复用现有 `partial !== null` 分支（`client.js:1927-1928`）即可，只需按 `request.mode` 选文案键。

**断言**（加在 `test/client.test.mjs`，套件现状 64 项）

- 用现有 stub 打桩 `sessionMenuRemote.deleteSession` 返回 `{ ok:true, value:{ ok:true, removed:true, error:"", failed:2 } }`，断言：
  (a) `closeDeleteDialog` **未被**调用；(b) 渲染输出里出现 `delete.partial` 的中文文案且含 `2`。
- 反例：`failed: 0` 时仍然关窗（防「把成功也当成部分失败」）。

**风险**：`deleteSession` 的返回形状是「`ok:true` + 可选 `failed`」这种**非对称**契约；断言必须钉死「`failed` 只在 `>0` 时出现」（`index.js:370` 的三元表达式），否则以后有人在宿主侧把它改成 `failed: 0` 常驻，客户端会误报。

## 债 6：`listSessions()` 在批量删除路径上没有缓存 —— **已在当前工作区修好**

**现状（已修，不是待办）**：`index.js:373-395` 新增

```js
async listSessionRecords() {                       // index.js:383
    const cached = this.sessionRecords;
    if (cached !== void 0 && Date.now() - cached.at < SESSION_LIST_CACHE_MS) return cached.records;   // :385
    const records = await this.ctx.sessionQuery.listSessions();                                        // :386
    const list = Array.isArray(records) ? records : [];
    this.sessionRecords = list.length <= SESSION_LIST_CACHE_LIMIT ? { at: Date.now(), records: list } : void 0;  // :388
    return list;
}
invalidateSessionRecords() { this.sessionRecords = void 0; }   // index.js:393-395
```

- 常量：`SESSION_LIST_CACHE_MS = 5 * 1000`（`index.js:28`）、`SESSION_LIST_CACHE_LIMIT = 1000`（`index.js:31`）。
- 接入点：`collectSubtree` → `this.listSessionRecords()`（`index.js:410`）；`coldHeader` → `this.listSessionRecords()`（`index.js:672`）；`deleteSessions` 在批前/批后各 `invalidateSessionRecords()`（`index.js:448` / `:461`），批内 `removeSession(id, true)`（`index.js:453`）让缓存活到批尾；单删走默认 `deferInvalidate = false`（`index.js:640` / `:655`）。

**结论**：这一条**从「顺手清的小债」清单里划掉**，改为在 `docs/NEXT_STEPS.md` 里记一句「已修（5s + 1000 条上限 + 批内不失效）」并补一条回归断言。

**仍需补的断言**（`test/host.test.mjs`，套件现状 31 项）：现有 stub 已经能数调用次数（`test/host.test.mjs:81` `listSessions: async () => options.records ?? []`）——把它换成计数版：

- 一次 `deleteSessions([a,b,c,d,e])`（records 里 a 有子会话 b、c 有子会话 d）⇒ 断言 `listSessions` **调用次数 === 1**（批前失效 + 批内命中缓存；批后那次失效不再读）。
- 反例（守边界）：连续两次**独立**的 `deleteSessions` 之间必须重新读一次（`invalidateSessionRecords` 在 `:461` 生效），断言调用次数 === 2；否则会出现「删完还在用旧语料」。
- 边界：`records.length > SESSION_LIST_CACHE_LIMIT`（1000）时不缓存（`index.js:388` 的 `<=`），断言调用次数 === 2 次同样输入。

**风险**：5 秒窗口内「别的客户端/外部进程新增了会话」会看不到（`deleteSession` 会返回 `removed:false` 而客户端记账为「已删除」——`client.js:1893` 只数 `value.deleted`，`removed:false` 不计入 `deleted`，所以不会误报删除数；但**行可能不消失**）。若日后把窗口调大，这条会变成用户可见 bug。

## 债 7：表头按钮选择器 `[class*="sectionHeader"]` 会误匹配 `dsh-client-ui-jobs` 的同名 class

**现状**

- `client.js:1735`：`const HEADER_ANCHOR = '[class*="sectionHeader"]';`
- `client.js:1793`：`const anchor = document.querySelector(HEADER_ANCHOR)` —— **取全文档第一个匹配**，然后 `anchor.appendChild(button)`（`client.js:1844` 一带）。

**误匹配是真的（两个包用同一个 CSS module 局部名）**

| 包 | locals 映射 | 使用点 | CSS 里的类名 |
|---|---|---|---|
| ui-workspace | `WS:2760` `"sectionHeader": "_7514NG_sectionHeader"` | `WS:3829` | `._7514NG_sectionHeader{…height:36px;…overflow:hidden}` |
| ui-jobs | `JOBS:47` `"sectionHeader": "Fw9vfq_sectionHeader"` | `JOBS:491` / `JOBS:497` | `.Fw9vfq_sectionHeader{border-top:.5px solid…;margin:4px 4px 1px;…}`（`JOBS:12`） |

⇒ 选择器 `[class*="sectionHeader"]` 对两者都为真；`querySelector` 返回**文档序第一个**，而 jobs 的面板是 `position:fixed; z-index:100`（`JOBS:12` 的 `.Fw9vfq_menu`）且内部**有多个** `sectionHeader`（`JOBS:491`、`:497` 两处渲染点）。

**两个后果**（第二个才是真正的 bug）：
1. jobs 菜单打开时如果它在文档序中靠前，垃圾桶会被 `appendChild` 到 jobs 菜单的表头里；
2. 更常见的是**工作区表头此刻不存在**（全部归档/窄栏/非工作区视图）而 jobs 菜单开着 ⇒ 按钮被挂进 jobs 菜单；随后 `sync()` 里 `button.parentNode !== anchor` 的判断（`client.js:1844`）会把它搬来搬去。它最终可能因为 `archivedRowsOnly()`（`client.js:1798-1813`）返回 false 而 `display:none`，**但节点已经污染了 jobs 菜单的 DOM**。

**最小改法**（只改 `client.js`，不引入依赖）

```js
// 旧：const anchor = document.querySelector(HEADER_ANCHOR);
// 新：锚点必须同时是「工作区表头」——它里面得有会话行
const candidates = document.querySelectorAll(HEADER_ANCHOR);
let anchor = null;
for (const node of candidates) {
    if (typeof node.querySelector === 'function' && node.querySelector('[data-row-key^="session:"]') !== null) { anchor = node; break; }
}
```

理由：`[data-row-key^="session:"]` 已经是本插件在用的、上游稳定暴露的行标识（`client.js:1803` 的 `archivedRowsOnly` 就在用 `[data-row-key^="session:"]`，其值形如 `session:<id>`，见 `client.js:1809` 一带的 `slice("session:".length)`）。它把「表头」这个几何概念变成「**包含会话行的那个表头**」，天然排除 jobs 菜单（jobs 的行没有 `data-row-key`）。

**断言**（`test/client.test.mjs`，现状 64 项）

现有 `document.querySelector` 打桩在 `test/client.test.mjs:193-197`（`selector.includes("sectionHeader") && headerPresent ? headerRow : null`）。改造步骤：

1. 打桩补 `querySelectorAll`，按传入 selector 返回 `[jobsHeader, workspaceHeader]`（jobsHeader 无 `[data-row-key]` 子节点，workspaceHeader 有一个）。
2. 断言 `HEADER_BUTTON_ATTR` 节点最终挂在 **workspaceHeader** 上，且 `jobsHeader.querySelector('[data-session-menu-header]') === null`。
3. 反例：只有 jobsHeader 时，按钮**不挂载**（当前实现会挂上去）。

**风险**：`querySelectorAll` 在 `sync()` 里跑（每帧合并后的调用），候选一般 ≤2、每候选一次子查询，成本可忽略；但**必须保留原有 `anchor.clientWidth >= HEADER_MIN_WIDTH` 判断**（`client.js:1846`）——新锚点判定不要顺手把它删掉，否则窄栏下按钮会重新出现。

## 债 8：`applicationCache` 没有容量上限

**现状**

- `client.js:702`：`/** Open-with targets available per working directory, cached for good (the host is asked once per cwd). */` `const applicationCache = new Map();` —— 注释自己写了「cached for good」。
- 读：`client.js:774` `const cached = applicationCache.get(path); if (cached !== void 0) return cached;`
- 写：`client.js:783` `applicationCache.set(path, pending);`
- 唯一的清理：`client.js:780` `if (merged.length === 0) applicationCache.delete(path);`（只清**空结果**，成功结果永不淘汰）。
- 卸载路径：`apply(ctx)` 的收尾（`client.js:2699` 之后的 `ctx.effect` cleanup 群）**没有**碰 `applicationCache`。

⇒ 每个见过的 `cwd` 留一条 `Promise<[{id,name,icon,…}]>`；`icon` 是 32×32 PNG data URL（`index.js:370-371` 注释 + `:494-499` 组装），单条几 KB，**理论上无上限**。

**最小改法**（只改 `client.js`）

```js
/** 上限：菜单最多用 12 条，缓存几十条就够覆盖「同一批会话反复悬停」。 */
const APPLICATION_CACHE_LIMIT = 32;   // 与既有的 APPLICATION_LIMIT = 12（client.js:716）并列

function cacheApplications(path, pending) {
    applicationCache.set(path, pending);
    while (applicationCache.size > APPLICATION_CACHE_LIMIT) {
        const oldest = applicationCache.keys().next().value;   // Map 保序 = 插入序（近似 FIFO）
        applicationCache.delete(oldest);
    }
}
```

在 `client.js:783` 处改调 `cacheApplications(path, pending)`，并在 `apply(ctx)` 的 `ctx.effect` 收尾里 `applicationCache.clear()`（放在已有 `remoteGeneration += 1` 那个 effect 的 cleanup 里，`client.js` 的 remote 效果块，与 `sessionRemote = void 0` 同一处；只清 Map，不动 in-flight Promise）。

**断言**（`test/client.test.mjs`，现状 64 项）

- 连续请求 `APPLICATION_CACHE_LIMIT + 5` 个不同 `path`（走 `useApplications`/`loadApplications` 的同一条路，打桩 `sessionRemote.workspacePathApplications` 与 `sessionMenuRemote.workspaceApplications` 返回非空），断言 `applicationCache.size <= APPLICATION_CACHE_LIMIT`。
- 断言最新请求的那个 path **仍在** Map 里（防「淘汰把刚写的挤掉」）。
- 清理断言：模拟 `apply(ctx)` 的 cleanup 后 `applicationCache.size === 0`。

**风险**：淘汰是 FIFO 而非 LRU —— 菜单 12 条上限（`APPLICATION_LIMIT`，`client.js:716`）意味着同一时刻最多 12 个 cwd 会被反复读；32 的上限在真实使用下不会触发淘汰，只防失控。另一个风险是**异步竞态**：`applicationCache.set` 的是**未完成的 Promise**（`client.js:774-783`），淘汰可能把一个 still-pending 的 Promise 踢掉 —— 结果只是**多问一次宿主**，不会返回错数据，可以接受；但断言里不要假设「同 path 只请求一次」。

---

# 未能验证的部分（明确的未知项）

1. **`ctx.get("uiConversation")` 对第三方客户端插件是否可解析**（Part A 的 R1）。ui-chat 内部用 `ctx.uiConversation` + `ctx.sessions.binding()`（CHAT:13195-13220），但「第三方插件能不能 `ctx.get` 到同一个服务、`nodes.get(key)` 是否在公开面」**本轮只读静态源码无法证明**。⇒ 这是 Part A 唯一的硬前提，必须在真机 GUI / `cordis_inspect_query`（client 侧）里探一次。
2. **`node.key` 的生成规则**：CHAT:7677 的注释只说是「engine-owned stable key」，生成它的 `ConversationNodeAssembler` 在 CONV 里（未逐行读）。**不要**假设它是 `${kind}:${id}` 或可解析——本报告的设计（A4.2 R2）也刻意不依赖它。
3. **`data-chat-*` 属性跨版本稳定性**：本轮只核了 0.2.1-rc.2；R1 报告的 0.2.0-rc.2 未逐属性复核（web 壳 hash 已经变了）。⇒ 若方案落地，应把 3 个属性名加进 `test/compat.test.mjs` 的符号回查清单。
4. **`session/page` 在 subagent 地址下的行为**：只读了 `validateAddress`（SC:1691-1709）与 `addressedSession`（SC:2647-2649），没有实跑；气泡级导出的 v1 只处理普通会话，子会话导出未评估。
5. **`profile` 侧实际装配**：`dsh-session-log-export` 是否在当前 desktop profile 里装载、Chat 的 work-details 当前模式（影响折叠与隐藏行）都**未在运行时确认**。
6. **Part B 债 5 的文案键命名**（`delete.partial`）是我的建议，不是既有约定；落地时以 `client.js` 的 `zh`/`en` 字典实际结构为准（两个字典必须一一对齐，硬约束 5）。
7. **行号时效**：`client.js` / `index.js` 正在被并发修改（§0 的三个哈希）。债 5/7/8 的行号在哈希变化后会漂移——**按代码片段搜，不要按行号跳**。
