# DSH 会话菜单增强插件 · 方案

> **2026-12-13 更新（0.2.0）：** DSH 0.3 已内置标记未读 / 状态列 / 复制 Session ID / 打开方式，
> 本文中描述这些功能的章节（行首状态点、未读标记、打开方式子菜单与应用清单）**已从代码中删除**；
> 现存功能以 `README.md` 为准：永久删除、批量删除、导出、在文件管理器中显示、悬浮卡、项目菜单、置顶区、重链。


> 目标：把 Claude Code / Codex 会话右键菜单里 DSH 缺失的能力补进 DSH 侧边栏，并补上「会话行首状态点」里缺的**报错红点**与**手动未读**。
> 状态：**P1 + P2 + P3 代码全部落盘**（菜单项、行首状态点、归档行一键删除、永久删除弹窗），已装进 desktop profile（`dsh-session-menu`，link 到本目录）；宿主半与 `package.json` 的改动**需要重启 DSH 应用**才加载，重启后待 GUI 目视验收。
> 调研证据见 `research/R1-client-slots.md`、`research/R2-host-api.md`。

---

## 1. 三边菜单对照（Claude Code / Codex → DSH 现状）

| Claude Code | Codex（中文） | DSH 现状 | 本插件 |
|---|---|---|---|
| Pin `P` | 置顶 | ✅ 置顶会话 | — |
| Mark as read `U` | 标记为未读 | ❌ 无（未读是"看过即清"的内存态） | ✅ **标记为未读 / 标记为已读** |
| Rename `R` | 重命名 | ✅ 重命名 `⌘G` | — |
| Fork `F` | 分叉 | ✅ 分叉会话 `⌘F` | — |
| Move to group | 项目 / 分区 | ✅ 工作区目录即分组 | — |
| Archive `A` | 归档 | ✅ 归档会话 `⇧⌘A` | — |
| **Delete `D`（红）** | **永久删除** | ❌ **完全没有删除会话** | ✅ **永久删除会话…（红）** |
| Open in | 在新窗口中打开 / 打开方式 | ❌ 无 | ✅ **复制会话 ID / 复制工作目录**，以及 **在文件管理器中显示 / 打开方式**（用本机 IDE / 编辑器 / 终端打开这个会话的工作目录，跨 macOS / Windows，见 §4.2.4） |
| — | 分享 / 复制 | ❌ 无 | ✅ 复制两项（上格） |
| — | 分区（自定义分组） | ❌ DSH 无此概念 | ⛔ 不做（需改内置分组模型，属上游需求） |

**结论：DSH 真正缺的是「标记为未读」和「删除会话」，其余是等价能力不同名。**

---

## 2. 会话行首状态点对照

| 语义 | Claude Code | DSH 现状 | 本插件 |
|---|---|---|---|
| 运行中 | 转圈 | ✅ 转圈（`ongoing`） | — |
| 待回复/待选择（待审批、待审计划、待回答） | 橙点 | ✅ 橙点 `warning` | — |
| 完成未查看 | 绿点 | ✅ 绿点 `done` | — |
| **报错** | 红点/警告三角 | ❌ **没有 error 状态** | ✅ **红点（空闲时显示于行首）+ 悬浮卡常显** |
| **手动未读** | — | ❌ 无 | ✅ **品牌蓝点** |

DSH 的颜色源自 `--dsw-alias-state-*`：绿 `success-primary`、橙 `warn-primary`、红 `error-primary`、灰 `idle-primary`；本插件新增的"未读"用 **`--dsw-alias-state-business-primary`（DeepSeek 品牌蓝）**，与四态互相区分。

---

## 3. 硬限制（必须写进 README，避免"看起来没生效"的误会）

1. **行首座位只在"空闲"时可插入。**
   `ui-workspace` 的行渲染是三元表达式：`showStatus ? <SessionStatusDots/> : renderSlot("sidebar.session.row.leading")`，
   其中 `showStatus = 主状态 !== "idle"`。⇒ 行上已有转圈/橙点/绿点时，第三方**无法**在那格渲染任何东西。
   本插件的红点/蓝点因此设计为：**会话空闲时显示在行首**；运行中或"完成未查看"时，改在**悬浮卡**里显示，并在 README 说明。
2. **报错红点的语义是"最近一回合失败且当前空闲"。** 正在运行的会话还没结束，不存在"已失败"状态。
   用户查看过报错会话后（官方绿点清除、行回到空闲），红点会出现在行首，起到"这行上次失败了"的提醒作用。
3. **"删除会话"没有官方 API。** 宿主只有归档；永久删除必须由插件自建（照 `@michengai/dsh-archive-manager` 的九步流程）。
   日志是物理删除，**不可恢复**，因此必须强确认。风险：无版本兼容承诺，DSH 升级后需回归验证。
4. **"未读"没有宿主概念。** 官方 `completionUnread` 只是 `ui-session` 进程内内存 `Set`，刷新即丢。
   本插件的未读标记持久化在**客户端本地存储**，因此：只对本机本浏览器有效，不跨设备、不跨窗口同步（v2 可改为宿主存储域 + 投影键）。
5. **「工作区」标题行没有插槽。** `ui-workspace` 只向 `sidebar.workspaces` 声明了 5 个子座位
   （`directoryFlow` / `session.menu.item` / `session.row.action` / `session.row.leading` / `session.row.hover`），
   标题行里的搜索 / 筛选 / 新建工作区三个按钮是组件内硬编码的（`ViewOptionsMenu` 的 `items` 数组写死，`selectedIds` 只读），
   归档筛选状态 `archivedFilter` 又关在私有 `viewStore` 里（`dsh-client-ui-workspace/lib/client.js` 的 view store，`:665` 定义 / `:704` setter），
   既没有服务也没有 props 暴露给插件（`headerActions` 还带 `max-width:60px; overflow:hidden`，第四个按钮塞不进去）。
    ⇒ 批量删除按钮改为**注入标题行的原生节点**：`document.querySelector('[class*="sectionHeader"]')` → `appendChild`
   （唯一依赖 CSS 模块本地名 `sectionHeader`，哈希前缀随版本变），并用 MutationObserver 保活、窄栏/无锚点时隐身；
   回退入口是归档行的菜单项。另：`sidebar.panellist`（侧边栏面板位）需要同时提供一个主区面板，属另一个量级。
6. 无 `move to group` / `share`（需宿主新增能力或改内置分组模型；「在访达中显示」已在本插件的 520 行实现）。

---

## 4. 插件设计

**包名**：`dsh-session-menu`（本地私有包，`private: true`）
**形态**：宿主半 + 客户端半，官方 `cordis-plugin-development` skill + `templates/decoration` 四件套为骨架。

```
01_Projects/dsh-session-menu/          # 包根目录 = 可直接 install_bundle 的路径
├── package.json           # dsh.bundle.patch + dsh.client{platform:web, immediately:true}
├── cordis.patch.yml       # insert: [{id: dsh-session-menu, name: 'dsh-session-menu'}]
├── index.js               # 宿主半（ESM）：P1 为空；P2/P3 放投影注册 + 删除服务 + typert FACE
├── client.js              # 客户端半：window.__ModuleLoader__.load({id, factory})
├── README.md              # 安装、能力、限制
└── research/              # 调研报告（不随包发布）
```

客户端半只 `require` 两个包，都在平台 seed 表里（**无需**在 `dsh.client.inject` 里声明依赖）：
`react`、`@deepseek-ai/dsh-client-ui-primitives`。seed 表的完整内容为
`react / react/jsx-runtime / react-dom / react-dom/client / @deepseek-ai/cordis /
@deepseek-ai/dsh-client-store / @deepseek-ai/dsh-client-ui-slots /
@deepseek-ai/dsh-client-ui-primitives / @deepseek-ai/dsh-client-ui-dockkit`。

### 4.1 客户端半（`client.js`）

| 扩展点 | 内容 |
|---|---|
| `sidebar.workspaces.session.menu.item` | **已实现**：标记为未读 / 标记为已读（order 150）、复制（order 500，自绘二级菜单）、导出会话（order 510，自绘二级菜单，见 §4.2.2）、在文件管理器中显示（520，文案跟宿主平台：macOS「在访达中显示」/ Windows「在文件资源管理器中显示」，见 §4.2.4）、打开方式（530，自绘二级菜单，来源见 §4.2）、永久删除会话（order 600，`danger` + `separatorBefore`） |
「复制」那一组的重复处理：内核自己也会往这个插槽里注册一行 `id: "session-id"`、`order: 450` 的「复制 Session ID」
（`dsh-client-ui-workspace/lib/client.js`），内核文档也写明这一行的 `id` 是稳定的公开约定（“Use a package-namespaced `id`”）。
所以插件的做法是**问注册表**而不是查版本表：`ctx.slots.entriesOfSlot("sidebar.workspaces.session.menu.item")` 里出现
`session-id` 时，我们那条同名子项默认关掉（用户从没动过 → 读作「默认」，不写盘），二级菜单只剩一条时**拍平成普通行**
（少一次点击）。探测失败一律按「没有原生行」处理：宁可重复一条，也不能把功能弄丢。
| `sidebar.workspaces.session.row.action` | **已实现**：归档行的一键删除按钮（order 300，仅 `archivedSessionIds` 命中时渲染） |
| `sidebar.session.row.leading` | **已实现**：报错红点优先，其次未读蓝点 |
| `sidebar.session.row.hover` | **已实现**：悬浮卡补三行——工作目录 / 上次运行出错（行尾带「复制报错」按钮，拷的是未截断的完整 message）/ 已标记为未读（order 20，三行皆空时不渲染） |
| `shell.overlay` | **已实现**：删除二次确认弹窗（order 60，单删/批量共用） |
| （无插槽）工作区标题行 | **已实现（DOM 注入）**：「删除所有已归档会话（N 个）」红色垃圾桶挂在 `div.sectionHeader` 末尾；仅当可见会话行全是归档行时显示，找不到锚点或行宽 < 150px 时隐身；`ctx.effect` 卸载时移除节点并断开 observer |

依赖：`require("react")`、`require("@deepseek-ai/dsh-client-ui-primitives")`（`MenuItemButton`、`StateDot`、图标、`Modal`/`Button`），其余能力走 Cordis 服务（`slots`、`locale`、`remote`、`sessions`）。

### 4.2 宿主半（`index.js`）

| 能力 | 做法 |
|---|---|
| 报错状态 | 注册 **session projection** `sessionMenuStatus`：`turn/start` 重置为 `idle`，`turn/end` 记录 `data.reason.kind` 与 `reason.error.message`。投影值经 `summary.projections.values.sessionMenuStatus` 下发客户端（`row.projectionValues.sessionMenuStatus`） |
| 永久删除 | 自建 `sessionMenu` Remote。DSH 0.4 使用内核的 `workspaceRegistry.deleteSession`；只在旧内核没有该接口时，走原有的停止、摘除、校验并清理会话目录路径。 |
| 批量删除 | 同一服务的 `deleteSessions(sessionIds)`：逐个调用单删流程，单个失败不打断，最后返回 `{ok, deleted, failed, error}`；上限 `BATCH_LIMIT = 500` 个/次（只防意外传入超长列表，不限制正常使用）。客户端两个入口（标题行注入按钮 / 归档行菜单项）都调它 |
| 打开方式（清单） | `workspaceApplications()`：按宿主平台取默认清单 —— macOS 用 `DARWIN_DEVELOPER_APPS` 探测 `/Applications` 与 `~/Applications`；Windows 用 `WINDOWS_DEVELOPER_APPS` 展开环境模板，只列存在的项。命中后用一次平台批处理取显示名和 32×32 图标（macOS 用 JXA、Windows 用 PowerShell），缓存 10 分钟。`config.applications = [{ kind, paths: [...] }]` 可以整体覆盖。插件的「其他应用打开」只列自己的宿主清单；内核的「在应用中打开」仍是独立入口（见 §4.2.4）。 |
| 删除的契约 | 0.4 的会话树选择、写锁、实际删除和账本更新由内核执行，只影响目标与其关联子会话；对外部锁不强删。旧内核使用原有的会话目录校验、删后复查和账本更新。 |
| 平台边界 | 「打开方式 / 在文件管理器中显示」的每一环都按平台分派（清单、探测、图标、启动、reveal），macOS 分支逐字未动，Windows 是新增分支，细节见 §4.2.4。**Linux 未实测，且没有内置清单**：只能列出内核自己报的应用，子菜单可能为空。DSH 自身是跨平台的（macOS LaunchServices / Windows Shell 关联 / Linux GIO），但本插件只对 darwin / win32 自带清单 |
| 「在访达中显示」的文案 | 客户端 `REVEAL_LABEL_KEYS` 按**宿主平台**取键：`darwin` → 访达 / `win32` → 文件资源管理器 / 其余 → 文件管理器。平台来自新增的 Remote `hostPlatform()`（宿主返回 `process.platform`）。**为什么不能用 `navigator.platform`**：打开动作在宿主那台机器上执行，Web UI 远程访问时浏览器和宿主可能不是同一个系统 |
| 打开方式（应用名） | 客户端 `appName()`：Windows 宿主的 `explorer.exe` 使用本地化资源管理器名称，不改 macOS 的 `Explorer.app`。其他 `.app` / `.exe` 按 basename 去后缀后查 `APP_NAME_KEYS`；无字典项显示文件名，无路径才回退宿主给的 `name`。字典跟随 DSH 界面语言，而不是宿主系统语言。 |
| 打开方式（执行） | `openWorkspaceWith(path, application)`：先走与官方同一套路径校验（`fs.processPathFromHostPath` → `resolve` → 往返一致），再按平台启动：macOS `/usr/bin/open -a <应用> <目录>`；Windows `spawn(exe, args, { detached, stdio:"ignore", cwd: <目录> })`，argv 由 `kind` / exe 名决定（见 §4.2.4）。**故意不校验注册表** —— 官方 `openWorkspacePath` 会拒绝未注册的终端 / Xcode；路径不过关或应用名为空时返回 `{ok:false, opened:false, error}`，客户端弹出带原因的提示 |
| 未读 | 不做宿主侧（见限制 4） |
| 导出文件 | `writeExportFile(directory, fileName, content)`：`directory` 由客户端传来（用户在导出弹窗里选的目录，空串 = 宿主自己的 `~/Downloads`），宿主不信它 —— 必须 `path.isAbsolute()` 且 `stat` 出来真是目录，否则回 `export-path-invalid`；**显式目录不替用户创建**（缺失即报错），只有空串那条默认路径才会 `mkdir`。文件名再过一遍 `sanitizeExportName()`（只收纯文件名），同名不覆盖，`freeExportPath()` 依次试 `name`、`name-2`…（`EXPORT_NAME_ATTEMPTS`）。返回**实际写入的绝对路径**，前端拿它显示与「在访达中显示」。写盘放在宿主侧是因为客户端半边既没有文件系统、也 require 不到 PDF 库 |
| 打开导出物 | `revealPath(path)`：与 `openWorkspaceWith` 不同，**允许目标是一个文件**，所以校验是「绝对路径且存在」而不是「存在的目录」；失败返回 `{ok:false, code}`（`path-unverified` / `reveal-failed`） |

**0.4 已打开会话的写锁**：0.4.0-rc.1 的默认 `workspace/session-stop` 只取消正在跑的轮次，不关闭已打开会话的写入句柄。单条或批量永久删除时，插件仅在本次原生删除的停止事件里查找目标会话的原生清理回调，以作用域身份和 Cordis 元数据确认同一实例，等待该回调关闭写入。找不到可核验的回调时，不改锁也不走旧版手动删除。归档、外部锁和实际删除边界仍由内核处理；版本升级需要复验该适配。单条失败区分占用、停止超时、后端不支持和可能部分完成。
### 4.2.1 客户端读 Remote 结果的正确姿势（踩过的坑）

客户端的 Remote 层（`@deepseek-ai/dsh-api-remotes` 的 `invoke()`）把每次调用折成一个**包装结果**，宿主抛的 `RemoteError` **不会往外抛**：

```js
// 成功：宿主的返回值在 value 里
return { ok: true, value: descriptor.result.decode(...) };
// 失败（含宿主抛 RemoteError、连接没了、方法被卸载）
return { ok: false, error: rebuiltFailure(result.error) };
```

插件自己的宿主方法**还会在 `value` 里再放一层** `{ ok, opened/removed/deleted, error }` 表示业务结果，于是有四种组合。
只判断外层 `ok` 会把「删除失败」「打开失败」当成成功 —— 这正是 2026-10-16 修掉的两个静默 bug
（删除弹窗会把失败当成功关掉；打开方式是整个失败都被吞掉）。现在统一走 `client.js` 的
`callHost()` / `readRemoteResult()` / `businessFailure()` 三个小函数：外层看 `ok`，内层看 `value.ok`，两层都过才算办成。

### 4.2.2 会话导出（第 2 项）

- **历史只从内核 Remote 读，不解析 zstd 日志**：先 `session/projections({ sessionId })` 拿一个切点
  （结果里的 `asOfSeq`；`kind:"sequenced"` 才是与同一连接可比的活快照），再从这个 seq 往回翻
  `session/page({ address, throughSeq, beforeSeq, maxMessages })`：每页取页内最小 seq 作为下一页的
  `beforeSeq`，直到 `hasMore === false`，最后按 seq 正序去重。翻页有上限（40 页 × 200 条），
  病态日志不会把一次菜单点击变成无界读取。
  - 为什么不用官方 `@deepseek-ai/dsh-session-log-export`：它下载的是**整份日志**（含工具输入输出与
    全部内部事件），而插件只要「对话」；它的客户端半边还带 fflate，而客户端只能 require 平台 seed
    表里的 9 个包。
- **渲染在客户端**（`client.js` 的 Export 区）：Markdown 与 HTML 都是本地拼字符串。
  HTML 是**对话式**的自包含文档：消息按 `role` 分左右两列、带头像、时间与一个内联脚本的「复制」按钮
  （`navigator.clipboard` 不可用时退回 `execCommand`），样式全部内联，双击即看，打印样式一并带上。
- **三段式弹窗**（`shell.overlay` 的 `session-menu-export-dialog`，order 62）：菜单四条出口是预选出口，
  点任意一条都开同一个弹窗（第一条 `在面板中选择消息…` 不走这个弹窗，它 arm 4.2.3 的选择模式） —— 先读历史（弹窗先出「正在读取会话记录…」），再把整段对话按消息列出来逐条勾选，
  默认全选，快捷键 `全选 / 最近 10 · 30 · 50 / 全不选`；然后是保存位置（落盘的出口才有）与格式行。
  列表与渲染器共用 `recordsToMessages`，**预览里看得见的就是文件里有的**。
- **保存位置走内核原生的 `remote.directoryPicker.pick()`**（`@deepseek-ai/dsh-api-workspace-controller` 的
  `ctx.remote.directoryPicker` 命名空间，`pick()` 返回绝对路径或 `null`），不自己拼 `~/…`；取消（`null`）
  不是失败，保持原选择。空串留给宿主解释成它自己的下载目录。
- **打印走浏览器**：文档写进一个隐藏的同源 `iframe` 再 `print()` —— `window.open()` 会被弹窗拦截器
  挡下；帧要等 `afterprint` 再摘掉，提前摘会取消打印。
- **文档里只有对话**：只取 `user/message` 与 `assistant/message` 的 `text` 块；工具调用、思考块、
  审批 / 任务 / 压缩 / hook 这类事件整条不进正文，用户轮里被注入的 `<system-reminder>` 段落会被剥掉；
  角色名走 locale 字典（`User` / `Assistant` 的中英两版）。
- **成功与否都必须可见，失败留在原地**：成功弹结果弹窗（`session-menu-export-result`，order 63：复制类报
  条数与字数，文件类报实际路径 + 「在访达中显示」）；失败**不关弹窗**、就地显示原因（勾选是花时间挑出来的，
  失败就丢掉等于白挑），同时也不弹结果弹窗。



- 存储：客户端本地存储，键 `dsh.session-menu.unread.v1`（`ui-schedule` 的 `dsh.schedule.task-tab.v1.<id>` 为同类先例），写入 `localStorage`，读失败静默降级为纯内存。
#### 4.2.3 第 4 项：面板内选择模式（勾选框只在这个模式里出现）

形态换过三次：（1）常驻勾选框 —— 真机验收被否，阅读区不能变成表单；（2）只放在导出弹窗的预览列表里 ——
能用，但要先把历史读完、再把屏幕上那段对话在弹窗里重列一遍；（3）**当前**：菜单 `在面板中选择消息…`
arm 一个选择模式，勾选框只在模式里出现，关掉不留痕迹。

- **行注入**（`installSelectionControls`）：`MutationObserver` + `requestAnimationFrame` 的节流同步，按行自己
  的 `data-chat-flow-key` 记账，同一行重复同步不会重复挂框；行被重渲染（折叠、翻页、显示模式）时框跟着新
  元素走。只在 `selectionMode.active` 时观察与挂框，退出即 `disconnect` + 全部摘除。
- **挂在哪一行**：`data-chat-flow-kind` 是 `user` / `assistant-step` 的行才有勾选框（只有它们能进文件）；
  其余行（`tool-call`、`steering`、`turn-process`、`turn-tail`、`model-retry`、`turn-error`、…）只打
  `data-session-menu-selectable` 槽位，气泡左边线因此仍然对齐。
- **底部浮条**（`shell.overlay` 的 `session-menu-selection-bar`，order 63）：计数、`全选` / `全不选` /
  `选到此处`、四个格式按钮、落盘才出现的目录行、`导出 N 条`、`退出选择`，失败原因就地显示。
  `选到此处` 用最近一个 `overflow-y: auto|scroll` 的祖先当滚动容器量折叠线；找不到容器就退化成「全选已加载」。
- **勾选 → 记录**：两条路。先问内核 `ctx.get("uiConversation")` → `binding(sessionId).target("chat")
  .getSnapshot().nodes`，取 `node.data.finalNode.seq`（`assistant-step` 的 `anchorSeq` 是首个可见
  `assistant/live-chunk`，不是持久 seq，见 R4 §A4.2）；服务拿不到时按「每个 family 的第 n 行对第 n 条事件」
  做 DOM 顺序对齐（`alignRowsToSeqs`）。两条路都解不出来的勾选直接不导 —— 只可能少一行，不会串到别人的话。
- **为什么不再依赖 `seq` 列表**：勾选状态按行键（`data-chat-node-key`，同类行按 `data-chat-flow-key` 区分）
  记录，导出时才映射到持久 seq，所以模式本身不需要先读完历史；没勾的行根本不会进 `filterRecordsToSelection`。
- **设置面板仍是 9 个开关**：模式跟着「导出会话」开关走，关掉就整条二级菜单一起消失。
- 研究记录里那条运行时前提（`ctx.get("uiConversation")`、行属性、未虚拟化、`finalNode.seq`）保留在
  `research/R4-message-export.md` §A1–§A4。

### 4.2.4 平台抽象（darwin / win32）

「打开方式」与「在文件管理器中显示」的每一环都按平台分派。macOS 分支**逐字保留**（默认清单、`open -a`、
`open -R`、一次 JXA 抽图标），Windows 是 2026-10-27 新增的分支：

| 环节 | macOS（不变） | Windows（新增） |
|---|---|---|
| 默认清单 | `DARWIN_DEVELOPER_APPS`：`/Applications` 与 `~/Applications`，顺序 IDE / 编辑器 → AI 助手 → Terminal | `WINDOWS_DEVELOPER_APPS`：`%LOCALAPPDATA%` / `%PROGRAMFILES%` / `%SYSTEMROOT%` 模板，覆盖 Explorer（`fileManager`）/ VS Code / Insiders / Cursor / Windsurf / Zed / IntelliJ IDEA / Android Studio / Sublime Text / Notepad++ / ChatGPT / Claude（`ai`）/ Windows Terminal / Windows PowerShell / cmd / Git Bash / WezTerm / Alacritty（`terminal`） |
| 探测 | 命中 `/Applications/…`，否则试 `~/Applications` | `expandWindowsPath()` 展开环境变量模板后 `pathExists()`；每项取第一个存在的候选，只列存在的项，顺序 = 清单顺序 |
| 显示名 / 图标 | 一次 `osascript -l JavaScript`：`NSWorkspace` 拿本地化显示名 + 32×32 PNG | 一次 `powershell.exe -EncodedCommand`：`System.Drawing.Icon::ExtractAssociatedIcon` → 32×32 PNG；PowerShell 不在 / 被策略拦时返回空图标（客户端本来就有箭头兜底），清单照常可用 |
| 打开 | `/usr/bin/open -a <app> <dir>` | `spawn(exe, args, { detached, stdio:"ignore", cwd: dir })`：`fileManager` → `<dir>`；`terminal` → `wt.exe -d <dir>` / `wezterm start --cwd` / `alacritty --working-directory` / 其余 `cmd /c start "" <exe> [-NoExit]`（开一个可见的新控制台，cwd 已是目录）；editor / ai → `<dir>` 作为唯一参数 |
| 在文件管理器中显示 | `/usr/bin/open -R <path>` | `spawn` 以 `windowsVerbatimArguments: true` 原样传单参数 `/select,<path>`（`,` / `=` 转义），**exit 1 视为成功交接**。 |

三个为什么：

1. **插件与原生菜单分开**。插件子菜单只用宿主探测列表。Windows 的 Shell 关联按文件扩展名枚举，对工作目录不可靠。
   Trae / Trae CN 未通过 Windows 窗口验收，不列在默认 Windows 菜单；这不改变 macOS 清单，也不限制显式自定义。
2. **终端绕 `cmd /c start`**。从 GUI 宿主 `spawn` 出来的控制台进程没有可显示的控制台窗口；`cmd /c start`
   给它一个新控制台。`wt.exe` / WezTerm / Alacritty 有自己的工作目录参数，直接传。对不支持 UNC cwd 的 `cmd.exe`，
   启动 PowerShell 时用固定的 `-EncodedCommand` 读取子进程环境中的目录并执行 `Set-Location -LiteralPath`，再清除该变量。
   Windows「其他应用打开」和 Explorer 定位共用只针对子进程的环境清理：去掉 `ELECTRON_RUN_AS_NODE`，保留其他变量，不改 DSH 宿主环境。
3. **仍然不校验 Shell 注册表**。与 macOS 的 `open -a` 同理：终端和 IDE 未必注册成「能打开文件夹」的处理器，
   清单本身就是显式意图。安全性由路径校验负责（`processPathFromHostPath` 往返一致），启动一律走
   `spawn(exe, argv)`，不拼 shell 字符串，路径不经过任何用户输入拼接。

**可测性（platform seam）**：宿主侧每个平台函数都接受 `internals.platform`（探测与 reveal 还接受
`internals.env`），`host.test.mjs` 用替身和注入的 `platform` 分别断言两套行为，不实际启动两平台的窗口。
`client.test.mjs` 用不同的宿主平台实例核对 Windows `explorer.exe`、macOS `Explorer.app` 和 Finder 菜单名；真实目录位置仍以对应平台的 GUI 点验为准。


## 4.3 未读状态

- 写入：菜单「标记为未读」加入；「标记为已读」移除。
- 自动清除：会话被打开成为主视图时自动移除（订阅客户端 `sessions` 控制器的列表快照，取 `retainedBy.mainView > 0` 的那一行；订阅不可用则退化为纯手动切换）。
- **「正在查看」守卫**：在当前会话上点「标记为未读」时，自动清除会立刻把它抹掉（看上去没反应）。
  因此标记时若该会话正是主视图，先记下守卫，等主视图切走再切回来才允许自动清除。

### 4.4 运行期契约核验（用 Inspect 读实时宿主，非静态源码）

P2/P3 要用的三份契约已按**运行中的宿主**核对过一遍（`cordis_inspect_query` → host/Service），实现时直接照签名写：

| 服务 | 实测签名 | 用途 |
|---|---|---|
| `sessionProjections` | `register(definition): () => void`，`definition = {key, stateSchema, init(header, inheritedEventCount), apply(state, event), stateVersion, wire: {viewSchema, view}}` | P2 报错投影。**带 `wire` 才会进客户端快照**（`wire` 可选是类型层面的区分）；注册是**调用 fiber 上的 effect**，插件卸载即摘除该键 |
| `sessionProjections` | `stateOf(session, key)`、`snapshot(session, keys?)`、`onChanged(listener)` | 宿主侧自测投影是否按预期折叠 |
| `workspaceRegistry` | `archiveSession(sessionId, options?)`、`unarchiveSession`、`pinSession`、`unpinSession`、`get/list/create/delete/resolveByPath` | 归档/置顶官方 API；**列表里没有 `deleteSession`**（再次确认删除无官方 API） |
| `storageDomain` | `open(spec)`、`get(name)`、`closeAll()` | 若要给未读/墓碑换宿主存储（v2） |
| `typert` | `register(contribution)`、`getPackage(pkg, face)`、`listPackages(filter)` | P3 的 remote FACE 注册与自检 |
| `clientModules` | `graph()`、`clientPath(id)`、`fetchBundle(request)`、`artifactBaseline(id)`、`rebuilt(id)`、`onRebuilt(listener)` | 排查「插件装了但客户端没加载」时，用它看 bundle 是否进了 web 插件表 |

`turn/end` 的 `reason` 在实时契约里是 7 个分支的联合（比只看 emit 点更全）：
`completed` / `aborted{reason: AgentCancelCause}` / `blocked` / `error{error: LlmFailure}` / `max-tokens` / `interrupted` / `forked`，
其中 `LlmFailure = {message, code, status?, providerRetryAfterMs?, requestId?, offloadImages?}`。
⇒ P2 的判定：`reason.kind === "error"` 取红点；`aborted`/`interrupted`/`forked` **不算错**（用户主动打断或分叉不是失败），`blocked`/`max-tokens` 归为「未完成但非报错」，可只进悬浮卡。

---

### 4.5 项目菜单（2026-11-03；0.4 更新 2026-12-28）：为什么只能 DOM 注入

上游 `sidebar.workspaces` 只开五个子插槽（`directoryFlow`、会话菜单项、会话行操作、`session.row.leading`、`session.row.hover`），
**没有项目行菜单插槽**（0.2.1-rc.5 复核）。所以做法是：

1. 在 `document.body` 上挂 capture 阶段的 `click` 监听：命中「项目行 × `.rowActions` 里第一个按钮」时 `preventDefault + stopPropagation`，官方菜单不会打开；
2. 用 `shell.overlay` 渲染自绘菜单（`dsm-project-menu`，`position: fixed`，右对齐触发器）与透明遮罩，Esc / 滚动 / resize 关闭；
3. 设置面板关掉「项目菜单」或卸载插件时，拦截器不挂载，官方两项菜单原样回来。

数据与上游调用：

- 置顶与额外文件夹存 `dsh.session-menu.projects.v1`，**按 workspace path 作键**（不是 id），这样「移除项目 → 重新添加」还能恢复；
- 置顶 = `workspaces.insertBefore` 把置顶项按顺序挪到最前；客户端模型对新建 workspace 是前插的，所以每次列表变化后按 path 对账一次（80 ms 防抖，失败吞掉）；
- 全部归档 = `workspaces.archiveSession(id, { stopActivity: true })` 串行；
- 移除项目 = `workspaces.delete(id)`（上游语义：只删注册，保留目录与会话记录）；
- 换主文件夹 = `create({ path })` → `rename` 新 id → 迁移额外文件夹与置顶 → `delete(旧 id)`；内核没有修改 `workspace.path` 的接口。

**0.4（2026-12-28）**：`Workspace.path` 已从宿主实体移除，工作区目录改由默认 environment 的 `resources` 表示（`defaultEnvironmentId`，`workspaceRegistry.environments.mainDirectory/get/setResources`）。`ProjectDirectoryAccess` 用 `kernelEnvironmentStore()` 检测支持情况：在 0.4 上 `list/save` 直接读写 environment（第一项是主目录），启动时 `migrateLegacyFolders()` 把旧 `session_menu_project_access` 表里的额外文件夹并入 environment 后删掉旧行；0.4 允许重名工作区，因此不再检查项目名冲突，换主目录也只需重排 environment 资源，不再走 `create → rename → delete`。客户端仍调用原来的 `projectDirectoryAccess / pickProjectDirectory / saveProjectEdit` Remote 名字与返回形状。上面那条 `create → rename → delete` 只保留在 ≤0.3 的回退分支。

**创建项目（2026-12-28）**：按侧边栏「添加工作区」按钮的本地化 `aria-label` 识别入口，只拦截该按钮的 `aria-keyshortcuts` 所声明的组合键。复用 `ProjectEditForm` 的创建草稿，`pickProjectCreateDirectory()` 走宿主目录选择器与 ticket（`workspace: null`）。0.4 校验 ticket 和主目录占用后以唯一标记调用 `workspaceRegistry.create`，仅在返回本次草稿时写入 `environments.setResources` 并设最终标题；失败只清理仍由本次请求持有且没有会话的草稿。≤0.3 继续写旧表。客户端先探测 `projectCreateAccess()`，不支持就放行内核原有入口。

**编辑弹窗的移除（2026-12-28）**：去掉 `aria-pressed` 的「移除本地项目 ↔ 保留本地项目」切换。底部「移除本地项目」只打开叠在编辑弹窗上的 `ProjectRemoveConfirm`（标题带项目名、描述说明只摘登记不删文件、取消 / 移除项目）；确认后 `removeProjectFromEdit()` 调宿主 `saveProjectEdit(..., remove: true)`，失败错误放在确认弹窗的 `removeError`。项目行菜单里的「移除项目…」仍走原有 `ProjectConfirmForm`，两处都不做切换状态。

测试：`test/client.test.mjs` 第 14 节覆盖菜单项与禁用态、拦截边界（新建会话 / 标题 / 未分组不拦）、置顶写盘 + `insertBefore` 顺序、
全部已读、移除只删注册、归档失败提示、编辑弹窗（改名 / 加文件夹 / 设为主要 / 冲突 / 取消）、关掉开关恢复原生、卸载清理监听。

### 4.6 未分组会话归类：0.4 挂账与旧内核回退

旧内核的分组条件是 `header.cwd === workspace.path`（`workspace/types_index.js` 的 `indexHeader` → `sessionPaths`，
`WorkspaceEntity.candidateMatches`），而 `attachSession` 在 `workspace/types_entity.js:57` 还会再校验一次
`cwd === record.path`，不一致就抛 `cannot attach session ...`。上游只在创建 / 分叉会话时调它，没有「移动会话」的 RPC。
所以客户端给不了这个能力，只能由宿主半改写会话头：

1. 读冷会话头（`sessionQuery.listSessions` 的快照），确认目标文件夹存在；
2. 会话日志按 `cwd` 分段落目录（`projectKey(cwd)` + `encodeSegment(id)`，见 jsonl 后端的 `generationLogPath`）。
   只改头会留下「日志在旧段落、头说新段落」，冷启动时 `assertStoredIdentity` 直接抛 `corrupt session log`，
   整个 `workspace` 服务都不激活（实测过）。所以先把整个会话目录 `rename` 到新段落，再改头；
3. 只重写 zstd 的**第 0 帧**：用帧头描述符 + 块头算出边界，`zstdDecompressSync` 解码、改 `cwd`、带校验和重编码，
   再 `Buffer.concat([新头帧, 原字节.subarray(帧尾)])`；纯 jsonl 只换第一行；
4. 先写 `<日志>.cwd-backup.json`（`{sessionId, previousCwd, rewrittenAt}`），再写临时文件并 `rename` 覆盖；
   写完回读校验，不一致就还原原字节；
5. `registry.indexHeaders(改过的头)` 只刷新这几条（`replaceHeaderIndex` 会清掉 live 会话的路径映射，故意不用）；
6. `entity = await registry.create(target)`（幂等）+ `entity.attachSession(id)` 挂账；
7. 冷启动的标题来自 `storages/session_projcache/sessions/<id>.json`，它的 `identity` 只在 `cwd` 等四项相等时才命中。
   所以最后把缓存里的 `identity.cwd` 一起改掉（失败只算缓存未命中，不影响正确性）。

客户端侧：`installRelinkButton` 在 `document.body` 的 capture 阶段认 `.dsm-relink-button`，同步函数只在
存在滞留会话时把按钮塞进未分组行的 `.rowActions`（未分组行的 `data-row-key` 是 `workspace:`，没有 workspaceId）。

测试：`test/host.test.mjs` 第 12 节（纯 jsonl / zstd 头帧 / 索引只刷改过的 / 运行中跳过 / 目标已存在 / 缓存 identity），
`test/client.test.mjs` 第 11 节（未分组入口、项目 ID、来源过滤、成功/失败反馈、卸载清理）。

**0.4（2026-12-28）**：成员归属以 workspace 台账为准，`attachSession` 不再比较 `header.cwd`，所以归类不搬日志、不改头帧、不刷索引。新 `moveToProject(sessionIds, workspaceId)` 用 `registry.get(workspaceId)` 取现有项目，运行中、归档中或已关联工作区的会话不作成功归类，目标消失不回退到其他项目。旧 `relinkSessions(sessionIds, targetPath)` 保留给兼容调用；上面的日志迁移步骤只用于旧内核回退。

**客户端**：`contextMenus.register` 以 `session-menu.move` 提供会话原生 `children` 子菜单（order 510，项目项按 `workspaceId` 标识）。悬浮、键盘导航、窄屏回退和关闭由内核处理；点目标后直接调用宿主。未分组批量弹窗仍只处理无归属会话。

**跨项目转移（0.4）**：`transferSessionToProject(sessionId, sourceWorkspaceId, workspaceId)` 只允许宿主所有者调用，验证源归属与目标、拒绝活动中或归档会话。内核没有原子跨项目操作，宿主经原生 `detachSession` / `attachSession` 串行提交，失败时只在无新归属且原项目仍存在时尝试恢复；补偿失败另报。两次写入之间进程异常退出可能让会话暂落「未分组」，日志和工作目录仍不受影响。该功能不切换会话已记录的运行环境。

**在项目外新建（0.4）**：全局 `uiWorkspace.startSession` 的无项目、无业务草稿参数调用走 `prepareUngroupedDirectory()` → `sessions.create({ cwd })` → `openSession(id)`；明确传项目或调用方提供草稿参数时保持原逻辑。宿主只为 owner 分配私有工作目录，不接受客户端路径、不替用户创建或授权会话。切换项目继续用原生项目打开与草稿迁移方法，后发导航中止先发请求的界面跳转。

0.4 暂无公开接口解除未归类草稿的项目前置条件。客户端对已匹配的 `conversation.content` 原生工厂做可撤销适配，仅改主视图中的项目选择器与对应空白会话的输入属性，不重注册工厂子插槽。编辑器、模型阻止条件、访问模式和附件仍由内核处理。适配按包名、作用域和子插槽形状检查，不匹配时保留内核行为。升级内核时必须复测真实发送与归属。

补两条 2026-11-04 的现场约束（都来自真实数据的残局）：

- **旧路径修复接口**：工作区记录仍挂着会话、但路径索引解析不到时，原 `relinkSessions` 仍允许刷新索引并修复挂账。
- **路径一律取注册表返回的实体路径**：`attachSession` 比较的是 `header.cwd === record.path`，而 `record.path` 是
  `realpath` 规范化之后的；目标经符号链接给出时，用用户选的字符串会过存在性检查却过不了挂账比较，因此 `destination`
  取 `entity.path`，找不到才退回用户路径。
- **设为主要**：目标路径上已有空登记（0 个会话）时直接接管；旧登记仍占着项目名时先把它改成 `原名（旧）`，再改新登记，
  失败时改回去；`create` 返回的恰好是当前项目时（符号链接指向自己）直接关弹窗，绝不再走删除。

### 4.7 设置导航图标（2026-11-06）：从改 DOM 换成公开插槽

0.2.2 之前内核不给外部设置分区发图标：`settings.section` 的注册只认 `{id, order, label}`，导航行的图标由
`navIcon(id)` 的封闭表决定，表里没有的 id 一律给齿轮。插件当时的做法是「按本地化标题找到那个导航按钮，打标记
`data-dsh-session-menu-settings-nav`，再用 CSS 藏掉它的 `<svg>`、用 `::before` 加自己的图标」。

0.2.2 的结构变了：图标被包进 `span.navIcon` 里（`button.navCell > [span.navIcon > svg, span.navLabel]`），
`[标记] > svg` 不再命中 → 齿轮留着、`::before` 又加一个 → 两个图标叠在一起。同时内核新增了公开插槽
`settings.section.icon`（`{kind:"list", scope:"root", inline:true}`，owner props `{size, active}`，
**注册 id 必须等于设置分区的 id**，没有注册时才退回 `navIcon(id)` 的默认齿轮）。

现在的实现：`client.js` 注册 `{name:"settings.section.icon", id:"session-menu", order:30}` →
`SettingsNavIcon({size})` 渲染 `span.dsm-settings-nav-glyph`（mask 图标，`size` 缺省 16）；
标记、`::before`、`markSettingsNav` 全部删掉。注意注册顺序：`settings.section` 必须排在前面，
否则测试里按 id 找第一条会先命中图标。

兼容：旧内核（0.2.0-rc.2 / 0.2.1-rc.x）根本没有这个插槽，`slots.inject` 对「还没人声明的键」是等待而不是报错，
所以回调不会执行、导航行保持内置齿轮 —— 丢的只是自定义图标，菜单项照常。`test/compat.test.mjs` 用
`OPTIONAL_SLOTS` 白名单表达这件事：可选插槽要求「至少一个内核里声明过」，必需插槽仍旧要求每个内核都有。

另注：同类叠图标还出现在 专家（`@michengai/dsh-agency-agents`）、技能（`@michengai/dsh-skills-manager`）、
插件市场（`dshmarket`）、通用设置侧（`dsh-better-sidebar`）——它们装的是同一个旧写法（`data-aag-nav-icon` /
`data-dssm-nav-icon` / `data-dsh-market-nav-icon` / `data-dsh-better-sidebar-settings-nav` + `> svg{display:none}`），
不在本插件范围内，要各自修。

### 4.8 置顶区（2026-11-06）：为什么只能 DOM 注入

- 侧边栏插槽仍是那五个（`sidebar.workspaces`、`sidebar.workspaces.directoryFlow`、`sidebar.workspaces.session.menu.item`、
  `sidebar.workspaces.session.row.action`、`sidebar.session.row.leading/hover`），没有「分区级」插槽，
  装不出「置顶 / 工作区」两段结构。
- 0.2.2 的侧边栏：唯一 `[class*="sectionHeader"]` 是工作区表头（搜索 / 视图 / 新建），父节点是浏览器 root；
  root 里 `[role="tree"]` 的每个孩子是一个 `[class*="groupSection"]`，包着项目行与会话行 —— 隐藏整个项目 = 隐藏这个容器。
- 表头里没有折叠控件，所以折叠「工作区」= 插件在 `[class*="sectionLabel"]` 之后插一个 16×18 的箭头按钮（默认 `opacity:0`，表头 `:hover`/`:focus-within` 才显示），并把表头后面的 `[class*="listArea"]` 收起；置顶表头同理，箭头排在「置顶」文字右边。
- 置顶区用命令式 DOM 渲染（seed 包里没有 portal）：`shelfSignature` 只含折叠位 + 项目/会话 id + 展开位，
  避免 MutationObserver 因为自己插入节点而反复重建；同步整体包 try/catch，侧边栏改结构也不能把插件其它功能带崩。
- 打开置顶里的会话优先走 `ctx.get("uiWorkspace").openSession(id)`（`UiWorkspaceService`），拿不到服务时退回点内核隐藏行。
- 置顶区项目行的 DOM 与尺寸照抄内核 `ProjectRowItem`（`span.slot` 16×20、`height:34px`、`padding:0 8px`、`gap:6px`）：
  平时 folder 显示、chevron `display:none`；`:hover` 时 folder 隐藏、chevron 显示（展开态 rotate 90°），展开时 folder 用 `state-business-primary`；
  ⋯ 也只在 hover / focus-within 时出现，和内核的 `rowActions` 一致，不额外画常驻背景块。
- 工作区里被藏起来的那份行够不着，所以置顶区自己带操作：项目行悬停出现 ⋯（复用 `openProjectMenu`，含取消置顶），
  单独置顶的会话行悬停出现「取消置顶」（`workspaces.unpinSession`）。行结构因此是 row wrapper > main button + action button，
  标题、时间、按钮各占自己的盒，长标题只在标题盒里省略，不会压到时间。
- 置顶区会话行的状态位读外壳自己的实时状态源：`ctx.get("uiSession").sessionStatus`（`{getSnapshot(), subscribe}`
  的 `Map<sessionId, {running, pendingInteraction, completionUnread}>`）。会话列表摘要只在列表刷新时跟着变，
  光看摘要会漏掉「刚开始跑」的瞬间；`useSessionStatus` 是插槽的 standardProps，拿不到，只有这个服务可读。
  优先级照内核 `sessionStatuses()`：等你回应 → warning、在跑 → ongoing、未读完成 → done，之后才是本插件自己的
  报错/未读点（与内核 `showStatus` 只在非 idle 时自绘的规则不冲突，同一个位置不抢）。
- 状态的画法照抄 `StateDot`：`ongoing` 是 14px 的 svg 双圆（track `opacity:.25`、arc `stroke-dasharray:12 150`、
  1.5s 旋转 + dash，`prefers-reduced-motion` 下停动画），其余是 10px 圆点（`::after` inset 20%，颜色走
  `--dsw-alias-state-{success,warn,error,idle}-primary`）。
- 测试替身：`setAttribute("class", …)` 要同步 `className`（真实 DOM 的反射行为），否则 SVG 的类名选不中。
- 调试踩到的坑：假 DOM 里 `document.querySelector('[data-session-menu-shelf]')` 必须能找到旧节点，否则每次 sync 都插一个新的
  置顶区，测试里表现为「置顶区里没有项目，只有单独钉住的会话」。

**2026-11-06 v8：从「自绘一段」改成「复用内核行」**
- 位置从「工作区表头之前」改成「表头之后、`listArea` 之前」（`anchor.root.insertBefore(shelf, header.nextElementSibling)`），
  工作区内部再分「置顶」与「项目」：末尾一节灰字小节头 + 内核自己的项目列表，和 Codex 的分组一致。
- 类名与图标不写死：`shelfNativeParts()` 从 live tree 的 `[data-row-key^="workspace:"]` 按后缀读
  （`_folder` / `_chevron` / `_projectText` / `_title` / `_rowActions`），会话行读 `_slot` / `_title` / `_rowResting` / `_time`；
  图标用内核 sprite（`<use href="#dsw-icon-folder-open-regular">` 等），拿不到时退回 `dsm-shelf-*` 自有 markup。
  这样内核改版时样式跟着内核走，不出现「两套项目行」。
- 会话数据兜底：内核只保留挂载过的项目的会话行（`orderedWorkspaces` 用 `orderByRecency(memberIds, list.byId)` 丢掉未挂载成员），
  所以 `view.sessionIds` 可能是 0。此时读 `ctx.get("remote.session").list({})` 缓存到 `shelfRemoteRows`（30 秒节流），
  按 `samePath(row.cwd, view.path)` 归组；触发条件是 `ids.length === 0 || ids.some(缺 && !缓存)`（空数组上 `.some` 恒 false，曾经因此不发请求）。
- ⋯ 在内核的 `rowActions` 里（hover 才 `display:inline-flex`），脚本 / 键盘触发时 `getBoundingClientRect()` 是 0；
  菜单锚点退回按行盒（`shelfAnchorBox(button, row)`），否则面板会跑到左上角。
- 侧边栏「工作区」折叠时把置顶区一起 `display:none`，避免收起分组后置顶行还挂在外面。
- 验证坑：headless Chrome 窗口 900px 宽时侧边栏自动折叠成 36px 轨道（项目行根本不渲染），要用 ≥1400px；
  `Input.dispatchMouseEvent` 不触发 `:hover`，要用 `CSS.forcePseudoState({forcedPseudoClasses:["hover"]})`。

## 5. 分期与验收

| 阶段 | 内容 | 验收 | 状态 |
|---|---|---|---|
| P1 | 骨架插件 + 菜单项（未读切换、复制 ID）+ 未读蓝点 | `plugin_manager install_bundle` 成功；GUI 里出现 2 个菜单项；点「标记为未读」后行首出现蓝点；刷新后仍在 | ✅ 已装进 desktop profile，**待目视验收** |
| P2 | 宿主投影 + 报错红点（悬浮卡未做） | 制造一次失败回合（如断网/坏模型），会话空闲后行首出现红点 | ✅ 代码落盘；冷会话需重新落盘投影缓存，**待重启后验收** |
| P3 | 永久删除会话（菜单项 + 归档行一键删除按钮） | 菜单最后一项红色；弹窗确认后会话消失、日志目录被清、列表不再出现；归档的会话也能删 | ✅ 代码落盘；**待重启后验收**（宿主半需要重启才加载） |
| P1.5 | 三个新项的快捷键 | 菜单右侧出现快捷键提示，按下生效 | ⏳ 未开工（可选） |

每阶段用 `dsh-client-modules` 的 HMR 就地重载验证（改 `client.js` 后刷新页面即生效）；改 `index.js`（宿主半）或 `package.json` 后需要**重启 DSH 应用**。

---

## 6. 证据索引

| 事实 | 证据 |
|---|---|
| 四个插槽声明与内置 order（100/200/300/400） | `@deepseek-ai/dsh-client-ui-workspace/lib/client.js:4299-4330`、`:4331-4360` |
| 行首座位渲染分支（非 idle 不渲染） | 同文件 `:1621-1624`，`showStatus` 定义 `:1577` |
| 状态机无 error 分支 | 同文件 `:1386-1435` |
| `StateDot` 支持 error | `@deepseek-ai/dsh-client-ui-primitives/lib/index.js:3040-3095` + `StateDot.module.css` |
| `MenuItemButton`（danger/separatorBefore） | 同文件 `:3830-3863` |
| 未读是内存 Set、刷新即丢 | `@deepseek-ai/dsh-client-ui-session/lib/client.js:141`、`:314-341` |
| 宿主无删除 API | `R2-host-api.md`（三处反证）；archive-manager 自造 | 
| 删除九步实现 | `@michengai/dsh-archive-manager/lib/workspace.js:915-961` |
| `turn/end` 的 `reason.kind==="error"` | `@deepseek-ai/dsh-agent-loop/lib/index.js:1018-1029` |
| `session/projections` 给出切点（`asOfSeq` / `kind:"sequenced"`） | `@deepseek-ai/dsh-api-session-controller/lib/typert.remote-client.js:1749` |
| `session/page` 的请求/结果形状（`throughSeq` / `beforeSeq` / `maxMessages` → `records` + `hasMore`） | 同文件 `:1716` |
| `uiConversation` 是公开 Cordis 服务（第 4 项的**备用**方案：勾选改在导出弹窗后，落地代码不再用它） | `@deepseek-ai/dsh-client-ui-conversation/lib/client.js:4041`（`super(ctx, "uiConversation")`，无 `isolate`） |
| 消息行的行键（`data-chat-node-key` / `data-chat-flow-kind`） | `@deepseek-ai/dsh-client-ui-chat/lib/client.js:3808`、`:3810` |
| 逐行座位只能覆盖不能追加（keyed `conversation.chat.node`） | `research/R4-message-export.md` |
| typert FACE 描述符形状 | `@michengai/dsh-archive-manager/lib/workspace.js:188-208` |
| 客户端 bundle 形态与 9 个可 require 基线 | `@deepseek-ai/dsh-client-modules/lib/client.js:122`、`dsh-web-frontend/dist/assets/index-5SrrfWpU.js:126` |
| 手写 Remote 标记真被协议接受（非替身推断） | `test/real-protocol.test.mjs`（真 cordis 4.0.4 + 真 `dsh-typert-protocol` 0.2.0-rc.2 实跑，见 `test/README.md`） |
