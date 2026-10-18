# R8 · 插件现状与可复用件（事实底盘）

> 目的：给下一轮功能规划（分享、缩减、会话级多选）一份「我们现在有什么」的底盘，只写**已经存在于代码里的事实**，不写建议。
> 每条结论带 `文件:行号`。
>
> **取证时点**：2026-10-19 03:2x（Asia/Shanghai），HEAD = `8e6f610`（"Document the message-level export"），工作区干净。
> 行号锚点：`client.js` 3354 行（sha256 前缀 `054b8def29d3caa5`）、`index.js` 824 行（`cd82e1a8a406f3a4`）、`research/R4-message-export.md` 497 行。
> 并发提醒：`client.js` / `test/*` 正在被其他成员改动，行号会漂；按代码片段搜，不要按行号跳（R4 也给了同样提醒：`research/R4-message-export.md:492`）。

---

## 1. 结论摘要

1. **四个导出出口是「一条流水线 + 出口分叉」，不是四套实现**：`runExport(outlet, sessionId, title, t, options)` 是唯一分派点（`client.js:2416`），`outlet ∈ copy | md | html | print`（`client.js:2407`，分叉在 `client.js:2441` / `:2446` / `:2450`）。
2. **宿主半只负责「读历史」以外的三件事**：写文件 `writeExportFile(fileName, content)`（`index.js:559`）、在文件管理器里选中 `revealPath(path)`（`index.js:620`）、平台名 `hostPlatform()`（`index.js:348`）。会话历史**不走插件自己的 Remote**，走内核官方的 `session/projections` + `session/page`（`client.js:2366-2393`）。
3. **气泡级勾选已经落地**（不是待办）：DOM 注入 + 双路 key→seq 解析，`client.js:2562-3039`；R4 那条「必须在真机探明」的硬前提在代码里被降级成「可选加速 + 行序兜底」（`client.js:2885` / `:2919` / `:2954`），**但真机实测仍欠一次**（见 §3）。
4. **批量删除已有三条入口 + 一条行内按钮**，宿主的 `deleteSessions(sessionIds)` 已收数组且 `sessionIds` wire 名逐字对齐（`index.js:443` / `client.js:3067-3079`），做会话级多选**不需要新的宿主方法**，改的是客户端确认弹窗的请求来源。
5. **新增功能项的扩展点是四处固定接缝**：菜单 slot 注册（`client.js:3258-3301`）、`ITEM_KEYS`（`client.js:424`）、`SETTINGS_ROWS`（`client.js:1087`）、`zh`/`en` 字典（`client.js:30` / `:131`，各 97 键）。漏改任一处，开关就会「读不到」或「显示不出来」。

---

## 2. 导出流水线：哪段在哪一半

### 2.1 宿主半（Remote 方法名 + 签名）

| Remote 方法 | 签名 | index.js | 客户端 descriptor（wire 名逐字一致） | 用途 |
| --- | --- | --- | --- | --- |
| `writeExportFile` | `(fileName, content)` | `index.js:559` | `client.js:3117-3135` | 把导出的 md/html 写进会话目录 |
| `revealPath` | `(path)` | `index.js:620` | `client.js:3137-3149` | 导出结果弹窗里的「在文件管理器里显示」 |
| `hostPlatform` | `()` | `index.js:348` | `client.js:3081-3088` | 决定 reveal 文案是「在访达中显示」还是别的 |

- 手写 Remote 标记：`markRemoteMethod(...)` 共 7 个方法在 `index.js:805-811`；客户端贡献对象 `REMOTE_CONTRIBUTION` 在 `client.js:3051-3151`，`strictCodec()` 造 codec 在 `client.js:3046-3049`。
- 参数名必须与宿主形参逐字一致（硬约束 6），代码里三处都写了这条注释：`client.js:3067`（`deleteSessions`）、`client.js:3099`（`openWorkspaceWith`）、`client.js:3118`（`writeExportFile`）。
- 写盘细节：`writeExportFile` 走 `freeExportPath(directory, name)`（`index.js:598`）避让重名，最多 `EXPORT_NAME_ATTEMPTS = 1000` 次（`index.js:22` / `:602`）。
- **不存在的宿主方法**：没有任何 `readSessionHistory` / `exportSession` 之类的 Remote。历史读取、渲染、打印全在客户端半。

### 2.2 客户端半（数据流）

```
点菜单 ExportSubmenuMenuItem (client.js:2481)
  └─ runExport(outlet, sessionId, title, t, options)        client.js:2416
       ├─ readSessionHistory(sessionId)                     client.js:2366   ← 唯一取数口
       │    ├─ sessionRemote.projections({ sessionId }) → asOfSeq            :2368-2371
       │    └─ sessionRemote.page({ address:{kind:"session",sessionId},
       │                           throughSeq, maxMessages, beforeSeq })     :2375-2389
       ├─ filterRecordsToSelection(records, seqs)  ← 只有勾选导出才走        :2431 / :2841
       ├─ recordsToMessages(kept) → [{role,text,time?}]                     :2432 / :2190
       ├─ meta = {title, sessionId, cwd, exportedAt}                        :2434-2439
       └─ 出口分叉
            copy  → historyToMarkdown → primitives.writeClipboard           :2441-2445
            print → historyToHtml → printHtml(html)（不落盘、不出结果弹窗）  :2446-2449
            md    → historyToMarkdown → writeExportFile(fileName, content)  :2450-2452
            html  → historyToHtml     → writeExportFile(fileName, content)  :2450-2452
                     └─ publishExportResult → SessionExportDialog           :2456 / :2528
```

- **读取切点**：`session/page` 需要一个 cut（`throughSeq`），所以先问 `session/projections` 要 `asOfSeq`，同一个序列空间可直接用；页面从后往前翻、最后 `pages.reverse().flat()` 再按 `event.seq` 排序（`client.js:2359-2361`、`:2391-2392`）。硬上限 `EXPORT_MAX_PAGES = 40` × `EXPORT_PAGE_MESSAGES = 200` = **一次导出最多 8000 条**（`client.js:2077-2078` / `:2374`）。
- **菜单入口**：`ExportSubmenuMenuItem`（`client.js:2481`）在 `SubmenuMenuItem`（`client.js:1332`）里放 4 项，key/label/icon/run 在 `client.js:2485-2513`；菜单顺序由 slot 注册的 `order: 510` 决定（`client.js:3274`），夹在「复制」（500，`client.js:3268`）与「在文件管理器里显示」（520，`client.js:3280`）之间——测试也断言了这条顺序（`test/client.test.mjs:2000`）。
- **失败路径**：导出失败一律走 `showOpenFailure`（`client.js:1020`）→ `OpenFailureToast`（`client.js:2052`，注册在 `shell.overlay` order 61，`client.js:3240`）；原因用 `reasonOfExport(message, t)`（`client.js:2397`）：宿主给了 message 就原样透出，空串退 `export.unavailable`。结果状态由 `subscribeExportResult` / `publishExportResult` / `dismissExportResult` 管（`client.js:2105-2127`）。
- **两层结果判断**（硬约束 7）：`callHost`（`client.js:1500`）→ `readRemoteResult`（`client.js:1485`）→ `businessFailure`（`client.js:1544`）。`writeExportFile` 处两层都看：`client.js:2453`（外层）+ `:2455`（内层）。

### 2.3 复用边界（加「分享」「缩减」改哪里）

| 函数 | 输入 → 输出 | 复用边界 |
| --- | --- | --- |
| `recordsToMessages(records)` `client.js:2190` | `session/page` records → `[{role:"user"\|"assistant"\|"tool", text, time?}]` | 纯函数，无 DOM、无文案、无网络。**「缩减」就在这里之后、渲染之前插一层过滤**——现有先例是 `filterRecordsToSelection`（`client.js:2841`，在 `:2431` 被调用），它只 `records.filter(seq ∈ seqs)`，注释明说「四个出口与文档形状保持一致」 |
| `historyToMarkdown(messages, meta, t)` `client.js:2269` | `(messages, meta={title,sessionId,cwd,exportedAt}, t)` → 以 `\n` 结尾的整篇文档 | 只依赖 messages + meta + t，**不碰网络**：「分享」可直接拿它产出的字符串；改版式只动这一处；与 HTML 版共用 `EXPORT_ROLE_KEYS`（`client.js:2081`），改 role 文案要同步两边 |
| `historyToHtml(messages, meta, t)` `client.js:2290` | 同上 → 自包含 HTML（内联样式 `EXPORT_PRINT_CSS` `client.js:2088`） | 同上；所有文本走 `escapeHtml`（`client.js:2252`）；tool 用 `<code>`、其余 `<pre>`（`client.js:2300`） |
| `printHtml(html)` `client.js:2330` | HTML → 系统打印对话框 | 隐藏同源 iframe（不用 `window.open`，注释 `client.js:2322-2326` 说明为什么），`afterprint` 或 60s 超时后移除（`:2348-2352`）。**PDF 只有这一条路**：seed 包表里没有 PDF 库。「分享成 PDF」如果要无对话框，是上游能力缺口，不是本插件没写 |
| `readSessionHistory(sessionId)` `client.js:2366` | sessionId → `{ok, records, message}` | 唯一取数口。支持 `options.records` 让调用方传入已读历史避免重复读（`client.js:2411-2414` / `:2425-2427`，勾选导出的 DOM 兜底路径就这么用） |
| `runExport(outlet, ...)` `client.js:2416` | `(outlet, sessionId, title, t, options{seqs, records})` | **唯一出口分派器**；`options.seqs` 就是「缩减」的既有钩子（`client.js:2411-2414`）。新出口（例如「分享」）应当加一个 `outlet` 分支，而不是另写一条流水线 |
| `exportBaseName` `client.js:2236` / `formatTime` `:2211` / `formatStamp` `:2220` / `escapeHtml` `:2252` | 纯工具 | 直接复用 |
| `sessionRowValue(sessionId, field)` `client.js:2475` | 从 `sessionsList` 快照读一个字段（export 用它取 `cwd`） | 新出口要 meta 之外的字段时用它 |
| `writeExportFile` `index.js:559` / `revealPath` `index.js:620` | 见 §2.1 | 「分享」若要落盘/开文件，复用这两个；**不要新增 Remote 方法**，除非确实需要宿主新能力（新增就得同步 `client.js:3051-3151` 的 descriptor 与 `index.js:805-811` 的标记） |

---

## 3. 气泡级勾选：R4 结论摘录 + 那条「还没在真机证实的前提」

### 3.1 R4 的结论（`research/R4-message-export.md`）

- 一句话结论（`research/R4-message-export.md:6`）：上游**没有**「每条气泡一个 list 座位」；逐行唯一座位是**按 kind 分发的 keyed 座位** `conversation.chat.node`（同名 key 只能替换、不能并列追加）。
- 插槽清单：`research/R4-message-export.md:81-89`。关键三条——
  - `conversation.chat.node`：**keyed**，`research/R4-message-export.md:82`（CHAT:13211）；props 里带 `node`，一个 kind 只对应一个渲染条目（`:120`，内置 15 个 kind 全由 ui-chat 注册）。
  - `conversation.chat.assistant-actions`：**list**，`:84`；props **只有 `{messageId}`**（`:128`）——上游唯一直接递出 durable message id 的逐消息座位，但只覆盖 assistant。
  - `conversation.chat.turnTail`：**list**，`:83`；props **只有 `{turn, seq, openFile}`**（`:127`），没有 messageId。
- 两条可行路线（`:6`）：assistant 走 `assistant-actions` 拿 `messageId`；**逐行勾选框走 DOM 注入**，锚点用行节点自带的 `data-chat-node-key` / `data-chat-flow-kind`。
- DOM 注入的实现模式沿用 `installHeaderButton`（R4:`296`）：`MutationObserver(childList+subtree)` → `requestAnimationFrame` 合并 → `sync()` 幂等挂载/摘除；锚点查询 `document.querySelectorAll('[data-chat-flow-kind]')`，按 `data-chat-node-key` 建 `WeakMap` 记账（R4:`298`）。
- 明确的反面警告：**不要**向 `conversation.chat.node` 注册 `user` 来「追加」——priority 更低者**替换**内置气泡，表现为气泡整个变样（R4:`316`，CHATREADME:71/120）。
- 风险与建议：`data-chat-*` 属性跨版本稳定性只核过 0.2.1-rc.2，**建议把 3 个属性名加进 `test/compat.test.mjs` 的符号回查清单**（R4:`493`）。

### 3.2 那条「还没在真机证实的前提」——原文

`research/R4-message-export.md:491`（同文 `:265` 与 `:309` 各说了一遍）：

> 1. **`ctx.get("uiConversation")` 对第三方客户端插件是否可解析**（Part A 的 R1）。ui-chat 内部用 `ctx.uiConversation` + `ctx.sessions.binding()`（CHAT:13195-13220），但「第三方插件能不能 `ctx.get` 到同一个服务、`nodes.get(key)` 是否在公开面」**本轮只读静态源码无法证明**。⇒ 这是 Part A 唯一的硬前提，必须在真机 GUI / `cordis_inspect_query`（client 侧）里探一次。

`:309` 的同一句写成结论第 4 条：

> 4. **前提**：R1（`ctx.get("uiConversation")` 可解析）必须在真机探明；探不成就只能用 R2（行序对齐），精度下降。

**验证办法**（R4 给的）：真机 GUI 里探一次，或 `cordis_inspect_query`（platform: `client`）查 client 侧有没有这个服务（R4:`265`）。

### 3.3 这条前提**现在的状态**（代码已经落地，实测仍欠）

勾选功能（提交 `9ba1b30` + 后续接线）已经把这条硬前提**降级成「可选加速」**：

- 路线 1（服务）：`resolveKeysViaService(sessionId, keys)`（`client.js:2885`）——`pluginCtx?.get?.("uiConversation")` 逐级 try/catch 探测（服务不存在 / `binding()` 抛错 / 快照为空都返回「能解多少算多少」，注释 `client.js:2877-2879`）；`nodeDurableSeq(node)`（`client.js:2862`）负责把 node 翻成 durable seq，其中 `assistant-step` 必须取 `data.finalNode.seq` 而不是 `anchorSeq`（`client.js:2852-2857`）。
- 路线 2（兜底）：`alignRowsToSeqs(rows, records)`（`client.js:2919`）——按 user/assistant/tool 三个 family 在 DOM 顺序与事件顺序之间做第 n 个对第 n 个的对齐，注释明确「deliberately an approximation……只会漏行，不会串行」（`client.js:2911-2913`）。
- 合并：`resolveSelectedSeqs`（`client.js:2954`）先服务后 DOM；两路都拿不到 seq 时只报 `select.unresolved`（`client.js:2982-2984`），**不会导出错的数据**。

⇒ 所以「必须在真机探明」现在只剩**精度**意义：探明可用 = 精确；不可用 = 行序近似。**仍未在真机 GUI / `cordis_inspect_query`(client) 实测过一次**——这属实测欠账，不是代码欠账。另一个 R4 建议（把 3 个 `data-chat-*` 属性名加进 compat 符号回查）**尚未落地**：属性名现在只是 `client.js:2569-2574` 的常量（`data-chat-flow-kind` / `data-chat-flow-key` / `data-chat-node-key`）。

---

## 4. 多选 / 批量删除现状

### 4.1 入口（4 条）

| # | 入口 | 位置 | 触发 | 备注 |
| --- | --- | --- | --- | --- |
| 1 | 右键菜单「永久删除会话」 | `DeleteMenuItem` `client.js:1660` | `openDeleteDialog({mode:"one", sessionId, displayTitle})` `client.js:1670` | danger + `MenuSeparator`，slot `order: 600`（`client.js:3291`），开关 `items.delete`（`:1662`） |
| 2 | 右键菜单「删除所有已归档会话」 | `DeleteArchivedMenuItem` `client.js:1680` | `openDeleteDialog({mode:"all", sessionIds:[...archived]})` `client.js:1690` | 只在 `archived.has(sessionId) && archived.size > 0` 时出现（`:1684`），`order: 610`（`:3297`） |
| 3 | 归档视图标题行按钮 | `installHeaderButton` `client.js:1868` | `openDeleteDialog({mode:"all", sessionIds:[...archivedSnapshot()]})` `client.js:1880` | DOM 注入：锚点 `HEADER_ANCHOR = '[class*="sectionHeader"]'`（`:1827`）+ 内容里必须有会话行（`:1887-1898`）；显示条件 `archived.size>0 && anchor.clientWidth >= HEADER_MIN_WIDTH(=150) && archivedRowsOnly(archived)`（`:1911`，`:1829` / `:1846`） |
| 4 | 归档行内联垃圾桶 | `SessionRowDeleteButton` `client.js:1799` | 单删（`openDeleteDialog({mode:"one",...})` `client.js:1815`） | `event.stopPropagation()`（`:1814`），slot `order: 300`（`:3311`） |

- 标题行没有官方插槽，所以只能 DOM 注入（`client.js:1676-1678` 注释指向 `DESIGN.md` 限制 6）；`installHeaderButton` 也是**以后做会话级多选要抄的模式**：`MutationObserver` + rAF 合并 + `sync()` 幂等挂载（`client.js:1936-1965`）。
- 归档集合来自 `useArchivedIds()` / `archivedSnapshot()`（`client.js:687` / `:697`），缓存同一个 Set 以免 `useSyncExternalStore` 反复重渲染。

### 4.2 宿主半

- `BATCH_LIMIT = 500`（`index.js:16`）：`deleteSessions(sessionIds)`（`index.js:443`）里 `.slice(0, BATCH_LIMIT)`（`index.js:448`）——注释说明它是**防意外传入超长列表**，不是「分批」语义（`index.js:16`）。
- 删除语料缓存 `invalidateSessionRecords()`（`index.js:395`）：批量在整批结束后才失效（`index.js:450`，`deferInvalidate` 见 `:637` / `:657`）；单删在子会话批删之后失效（`index.js:368-370`）。
- 返回值形状：`{ok, removed, deleted, failed, ...}`，客户端批量分支只看 `ok` / `deleted` / `failed`（`client.js:1994-2005`）。

### 4.3 确认弹窗与失败计数

- 请求形状：`{mode:"one", sessionId, displayTitle}` 或 `{mode:"all", sessionIds}`（`client.js:968` 注释；开窗 `openDeleteDialog` `client.js:985`，关窗 `closeDeleteDialog` `client.js:991`）。
- 弹窗组件：`DeleteConfirmForm`（`client.js:1970`），`bulk = request.mode === "all"`（`:1971`）；宿主挂载点 `SessionDeleteDialog`（`client.js:2064`）注册在 `shell.overlay` order 60（`client.js:3234`）。注释说明它照官方归档弹窗的骨架、无复选框（`:1969`）。
- 忙碌/报错/部分失败三个状态：`busy` / `error` / `partial`（`:1972-1974`）。
- **失败计数文案**（locale 键 → 中文）：
  - 批量部分失败：`delete.archivedPartial` = 「已删除 {done} 个，{failed} 个失败。」（`client.js:64`，渲染 `:2041-2042`，赋值 `:2002-2004`）。
  - 单删残留子会话：`delete.partial` = 「会话已删除，但有 {failed} 个子会话未能删除。」（`client.js:65`，赋值 `:2017-2019`）。
  - 整体失败：`delete.failedWith` = 「删除失败：{message}」（`client.js:67`，渲染 `:2043`）。
  - 服务未就绪：`delete.unavailable` = 「删除服务未就绪，请刷新界面后重试。」（`client.js:66`，`reasonOf` `:1979`）。
  - 英文对应键在 `client.js:165-168`。
- 只有「零删除」才算整体失败（`client.js:1997-1998`）；协议层失败（`!call.ok`）时整批算失败（`:1994-1995`）。

### 4.4 做「多选模式」要复用/改动什么

- **不用改宿主半**：`deleteSessions` 已收数组，wire 名逐字一致（`client.js:3067-3079`）。
- 复用：`openDeleteDialog`（`client.js:985`）——需要给它第三种请求来源（勾选集合）；`DeleteConfirmForm`（`client.js:1970`）的 `bulk` 分支、计数文案、`busy/error/partial` 三态可原样用。
- 必须保留的副作用：`currentMainSessionId()` 归位判断（`client.js:1991` / `:2009`）、`setMarked(id,false)` 清未读（`:1999` / `:2014`）、`clearMainView()`（`:2000` / `:2015`）。删主视图会话后把主视图归位有测试兜着（`test/client.test.mjs:945-1017`）。
- 勾选状态现在只有**一套**：聊天区气泡的 `selection = {sessionId, keys}`（`client.js:2604`），会话列表行**没有**勾选座位可用 → 会话级多选大概率也要 DOM 注入，参照 `installRowCheckboxes`（`client.js:2714`）与 `installHeaderButton`（`client.js:1868`）两支。

---

## 5. 扩展点与硬数字

### 5.1 命名与菜单结构

- `PKG = "dsh-session-menu"`（`client.js:23`，同时是 module id 与 Remote 贡献包名）、locale `NS = "session-menu"`（`:25`）、Remote wire 命名空间 `REMOTE_NS = "sessionMenu"`（`:27`）。
- 菜单座位 `MENU_ITEM_SLOT = "sidebar.workspaces.session.menu.item"`（`client.js:606`）；内核自己有一行 `NATIVE_SESSION_ID = "session-id"`（`:609`），`hostCopiesSessionId()`（`:635`）决定要不要补一个「复制会话 ID」。
- 本插件在该 slot 注册 **7** 项，`order` 依次 150 / 500 / 510 / 520 / 530 / 600 / 610（`client.js:3259-3300`）：mark-unread、copy、export、reveal、open-with、delete、delete-archived。
- 全插件插槽注册共 **15** 处：`shell.overlay` 4（order 60/61/62/63 → `client.js:3232/3238/3244/3250`）、`sidebar.workspaces.session.menu.item` 7、`sidebar.workspaces.session.row.action` 1（300 → `:3308`）、`sidebar.session.row.hover` 1（20 → `:3317`）、`sidebar.session.row.leading` 1（20 → `:3326`）、`settings.section` 1（30 → `:3338`）。
- 测试里的座位全表在 `test/client.test.mjs:585-598`（**14** 条，不含 `settings.section`）。注意 `test/README.md:76` 仍写「12 个座位注册」——**旧数**，以测试文件为准。
- 新增 4–7 个功能项的接缝顺序：① slot 注册（`client.js:3258-3301`）② locale 加键（`:30` / `:131`）③ `ITEM_KEYS` 加开关（`:424`）④ `SETTINGS_ROWS` 加行（`:1087`）。菜单项之间建议留 order 间隔 10。

### 5.2 设置面板开关与 localStorage 键

| 键 | 常量 / 行号 | 内容 | 默认 |
| --- | --- | --- | --- |
| `dsh.session-menu.items.v1` | `ITEMS_KEY` `client.js:421` | 10 个总开关（`ITEM_KEYS` `:424`）：`markUnread, copy, export, select, reveal, openWith, delete, deleteArchived, statusDots, hoverInfo` | 全开（`:433-450` 读时缺省 true） |
| `dsh.session-menu.itemChildren.v1` | `CHILDREN_KEY` `client.js:507` | 二级开关：`CHILD_GROUPS = ["copy","openWith"]`（`:510`），copy 的子键 `COPY_CHILD_KEYS = {id:"sessionId", cwd:"cwd"}`（`:516`） | 见 `childItemOn(items, group, key, defaultOn = true)`（`:599`） |
| `dsh.session-menu.unread.v1` | `STORAGE_KEY` `client.js:320` | 未读会话 id 集合 | 空集 |

- 订阅机制：每套都是「整体替换快照 + `Set<listener>` + `useSyncExternalStore`」——`readItems/publishItems/subscribeItems/useItems`（`client.js:456-497`）、子开关 `:554-589`、未读 `:328-363`。**新增开关必须同时改 `ITEM_KEYS`（`:424`）和 `SETTINGS_ROWS`（`:1087`）**：前者决定 localStorage 读不读得到，后者决定设置页显示不显示。
- 设置面板组件：`SETTINGS_ROWS`（`:1087`，`[key, stringKey]` 行表）→ `SettingsSection`（`:1177`）；二级区 `settingsChildRow`（`:1118`）/ `settingsChildBlock`（`:1149`）；导航图标标记 `markSettingsNav`（`:1237`）+ `SETTINGS_NAV_MARKER = "data-dsh-session-menu-settings-nav"`（`:232`）+ `SETTINGS_NAV_ICON`（`:235`）。
- 测试用的 DOM 探测属性：`data-session-menu-setting`、`data-session-menu-child`、`data-session-menu-expander`、`data-session-menu-children`（`test/client.test.mjs:1185` / `:1539` / `:1554` / `:1547`）。

### 5.3 locale 字典

- `zh` 从 `client.js:30` 起、`en` 从 `client.js:131` 起，**各 97 键、一一对齐**（本次实测：无单边键）；注册在 `ctx.effect(() => ctx.locale.register(NS, { zh, en }), ...)`（`client.js:3194`）。
- 插值写法 `t("key", { n })` 配 `{n}` 占位符（例：`client.js:2034`）；role 文案经 `EXPORT_ROLE_KEYS`（`:2081`）间接取键。硬约束 5：中英键必须一一对齐。

### 5.4 硬容量数字（一次收齐）

| 数字 | 值 | 位置 | 管什么 |
| --- | --- | --- | --- |
| `APPLICATION_LIMIT` | 12 | `client.js:763` | 「打开方式」二级菜单最多 12 条（**不是菜单总上限**；R4 把它写成「菜单 12 条上限」，见 `research/R4-message-export.md:485`） |
| `APPLICATION_CACHE_LIMIT` | 32 | `client.js:741` | 按 cwd 缓存应用清单的条目上限（FIFO，非 LRU；缓存的是未完成 Promise，`client.js:774-783`） |
| `HEADER_MIN_WIDTH` | 150 | `client.js:1829` | 窄栏时隐藏批量删除按钮 |
| `EXPORT_PAGE_MESSAGES` / `EXPORT_MAX_PAGES` | 200 / 40 | `client.js:2077-2078` | 一次导出最多 8000 条消息 |
| `BATCH_LIMIT` | 500 | `index.js:16` | 单次 `deleteSessions` 最多处理的 id 数 |
| `EXPORT_NAME_ATTEMPTS` | 1000 | `index.js:22` | 导出文件名重名避让次数 |
| iframe 清理兜底 | 60000 ms | `client.js:2351` | `printHtml` 里 `afterprint` 不来时的兜底移除 |

### 5.5 客户端半的硬约束（写新功能时会被撞到的）

惰性 CJS 工厂 + 无 JSX（全用 `h` = `React.createElement`，`client.js:17`）；`factory` 内无副作用，样式/监听一律 `ctx.effect` 注册并返回清理函数（如 `client.js:3185` 样式、`:3303` header button、`:3305` row checkboxes）；只能 `require` seed 表里的 2 个包；Remote 调用**两层 `{ok}` 都要看**（`client.js:1485-1509`）。改 `client.js` 不用重装、刷新即生效；改 `index.js` 必须重启 DSH（`AGENTS.md` 验证与生效路径）。

---

## 6. 测试归属

取证时点实测（`node --check` 两份均通过）：

| 套件 | 命令 | 实测 | 测什么 | 新功能落哪 |
| --- | --- | --- | --- | --- |
| 宿主半 | `node --import ./test/register.mjs test/host.test.mjs` | **39 项** | 投影 `turn/start`/`turn/end` 折叠、schema 形状、7 个 Remote 方法的标记与 `typertRemote` 绑定、形参名与 wire 名一致、删除的路径校验（目录名与 id 不一致时拒绝）、批量删除、打开方式的路径边界、应用清单默认值/配置覆盖 | **宿主侧**改动：新 Remote 方法、删除/写盘/路径校验的新分支 |
| 客户端半 | `node test/client.test.mjs` | **84 项** | bundle 只注册一次、座位全表（`test/client.test.mjs:585-598`）、中英键对齐、5 个菜单项 + 2 个二级菜单的渲染与点击、悬浮卡三行、报错红点、弹窗（无复选框、删主视图归位）、打开失败必上报的三种形状、删除失败不静默与批量计数、批量入口（标题行注入 / 隐身条件 / observer 断开）、**导出四出口与结果弹窗**（`:1972-2055`）、**气泡勾选全链路**（DOM 注入、key→seq 双路、浮条、关开关清空选择，`:2302-2620`） | **客户端侧** UI/交互/文案改动；**新增菜单项必须同步**座位全表（`:582-598`）、菜单项清单（`:681-685`）、开关矩阵（`:1459-1467`） |
| 真协议 | `python3 test/extract-asar-pkgs.py` + `node test/real-protocol.test.mjs` | **8 项** | 用真 cordis + 真 `@deepseek-ai/dsh-typert-protocol` 启动宿主半，证明手写 Remote 标记真被认成端点、config 透传 | **新增/改动 Remote 方法或协议形状后必跑**（缺包自动跳过；快照内核与当前内核不一致直接失败） |
| 内核兼容 | `node test/compat.test.mjs` | **65 项** | `package.json` 的内核范围对本机每个内核（含未来 patch/minor/major），并从 `client.js` 现取插槽名与 `primitives.*` 回查 | **用了新插槽 / 新 primitives / 改 `peerDependencies` 后必跑**；R4 建议把 3 个 `data-chat-*` 属性名也加进这份回查清单（尚未落地） |

- **总计 196 项**（39 + 84 + 65 + 8），实测全绿。
- 文档里的旧数要当心：`AGENTS.md` 写「共 167 项（31/64/7/65）」，`test/README.md:9-20` 写 31/64/7/65，`test/README.md:76` 写「12 个座位」——**都已过期**，以实际运行与 `test/client.test.mjs` 为准。
- 四套离线验证**都不能替代 GUI 目视验收**（`test/README.md:4`），只保证逻辑与契约层面没有明显错误。

---

## 附：本次取证用到的命令

```bash
cd /Users/leon/Z_AI_WorkSpace/01_Projects/dsh-session-menu
git log --oneline -1 && git status --short && wc -l client.js index.js
node --check client.js && node --check index.js
node --import ./test/register.mjs test/host.test.mjs   # 39 passed
node test/client.test.mjs                              # 84 passed
node test/compat.test.mjs                              # 65 passed
node test/real-protocol.test.mjs                       # 8 passed
```
