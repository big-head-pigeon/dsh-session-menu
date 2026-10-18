# R6 — 多项目文件夹 / 会话筛选归档 / 批量选择：可行面取证

调研对象：`dsh-session-menu` 的三条候选需求 ——
① **添加多个项目文件夹**；② **按 7 天 / 30 天筛选整理会话（归档或删除）**；③ **会话行多选批量操作**。

证据源：

- 内核 asar：`/Applications/DeepSeek Harness.app/Contents/Resources/app.asar`，内含 `dsh/package.json` 版本 **0.2.1-rc.2**（`/dsh/package.json:4`）。下文所有内核行号都是**当前这台机器上的 asar 实测值**。
- 本机已装社区插件：`~/.dsh/profiles/desktop/node_modules/dsh-better-sidebar`（v0.28.0，`package.json:3`，MIT），**只读**。
- 仓库工作树：`git status` 当前是 ` M client.js` / ` M index.js`（未提交），仓库行号按**当前工作树**实测。

> ⚠️ **先说一条会坑到全队的发现**：`research/R1-client-slots.md` 与 `DESIGN.md` 里 ui-workspace 的行号已经**过期**（内核升过版，bundle 变长，偏移约 +680 ~ +920）。例如
> - `sidebar.session.row.leading` 的渲染点：R1 §3.2 写 `W:1622`，当前是 **`W:2306`**；
> - `sidebar.workspaces` 的插槽声明块：`DESIGN.md:218` 写 `W:4299-4330`，当前是 **`W:5220-5251`**。
>
> 本文所有引用都是**重新测量**的。引用旧行号前请复核。

---

## 0. 缩写表（本文引用的内核成员路径）

| 缩写 | asar 内完整成员路径 |
|---|---|
| `W` | `/dsh/node_modules/@deepseek-ai/dsh-client-ui-workspace/lib/client.js` |
| `WREADME` | `/dsh/node_modules/@deepseek-ai/dsh-client-ui-workspace/README.md` |
| `WC` | `/dsh/node_modules/@deepseek-ai/dsh-api-workspace-controller/lib/typert.host.js` |
| `WCT` | `/dsh/node_modules/@deepseek-ai/dsh-api-workspace-controller/lib/types/index.js` |
| `WR` | `/dsh/node_modules/@deepseek-ai/dsh-workspace/lib/types/index.js` |
| `WE` | `/dsh/node_modules/@deepseek-ai/dsh-workspace/lib/types/entity.js` |
| `SC` | `/dsh/node_modules/@deepseek-ai/dsh-api-session-controller/lib/typert.host.js` |
| `SCI` | `/dsh/node_modules/@deepseek-ai/dsh-api-session-controller/lib/index.js` |
| `SCL` | `/dsh/node_modules/@deepseek-ai/dsh-api-session-controller/lib/client.js` |
| `SQ` | `/dsh/node_modules/@deepseek-ai/dsh-session-query/lib/index.js` |
| `BROWSE` | `/dsh/node_modules/@deepseek-ai/dsh-client-ui-directory-picker-browse/lib/client.js` |
| `NATIVE` | `/dsh/node_modules/@deepseek-ai/dsh-client-ui-directory-picker-native/lib/client.js` |
| `BS/…` | `~/.dsh/profiles/desktop/node_modules/dsh-better-sidebar/…` |

读写 asar 用的是仓库自带的思路 + 一个临时只读脚本（`/tmp/dsm-r6/asar.py`），**没有往仓库里写任何东西**（本文件是本次任务唯一写入）。

---

## 1. 结论摘要（三档）

### 1.1 内核原生（不需要插件就能做到 / 内核已经这么干）

| # | 结论 | 关键证据 |
|---|---|---|
| N1 | **工作区（Workspace）= 一个注册记录 + 单个绝对路径**。投影给客户端的 `WorkspaceView` 就是 `{ workspaceId, path, title, sessionIds, createdAt, updatedAt }`，`path` 是**一个 string** | `WC:890-891` |
| N2 | 宿主实体 `WorkspaceEntity` 同样只有一个 path | `WE:39-41` |
| N3 | **会话靠 header 的 `cwd` 挂靠工作区，判定是"路径全等"**：`candidateMatches: (id, path) => this.sessionPaths.get(id) === path \|\| this.missingSessionPaths.has(id)`；不是前缀匹配，所以**子目录里的会话不算该工作区的成员** | `WR:106`（同源副本 `/dsh/node_modules/@deepseek-ai/dsh-workspace/lib/index.js:367`） |
| N4 | 追加挂靠时的校验：读存储 header → 没有 `cwd` 抛错 → `realpathNormalize(header.cwd)` → 必须是目录 → **`cwd !== record.path` 直接抛错** | `WE:62-84`（抛错在 `:80-83`） |
| N5 | `cwd` 匹配不到任何工作区的会话**不会消失**，落进 `Ungrouped` 分组（`buildGroup("", …)`），行内仍显示 `row.cwd` | `W:1043-1044`、`W:1952`、`W:2226`、`W:4753`/`W:4875`（`group.ungrouped` 中英文案） |
| N6 | 侧边栏分组：`Group by` 默认 **WorkSpace**（同级 section），可切 **Workspace Tree**（按"最近的已注册祖先"嵌套，父在子后） | `WREADME:44`、`W:1027` |
| N7 | 归档筛选是内核私有的三态 `archivedFilter`：`"default"`（不显示归档）/`"show"`/`"only"` | `W:964-973`、`W:967-970` |
| N8 | 排序默认按"最近活动"：`orderByRecency` 用 `summary.updatedAt` 降序，id 做稳定 tie-break | `W:886-897`、`:1268-1269`（默认 `groupBy:"workspace"`, `orderBy:"updated"`） |
| N9 | **官方"添加工作区"= 选一个目录 → 建一个 workspace → 立刻开会话**，一次一个目录 | `W:2604-2606`、`W:3936-3938`、`WREADME:44` |
| N10 | 目录选择流程是**单选**的（browse 弹窗里 "The folder a create or Open acts on: the selection"） | `BROWSE:564` |
| N11 | 归档（archive）是**注册表全局 Set**，可逆，**不动 workspace 记账**：归档后仍占着 `sessionIds` 槽位，取消归档就回到原位 | `WR:256-261`（文档注释）、`WR:282-305`、`WR:316-328` |
| N12 | 归档与置顶互斥（同一次写入里把 id 从 `pinnedSessionIds` 过滤掉） | `WR:296-301` |
| N13 | 官方**没有** session 永久删除 API：工作区控制器的 remote 只有 `pick/list/createDirectory/create/initializeDefault/rename/delete/insertBefore/insertSessionBefore/archiveSession/unarchiveSession/pinSession/unpinSession/follow`，其中 `delete` 删的是**工作区注册**（"retaining its directory and every session log"） | `WC:687-798`（签名逐条）、`WR:219-229`（delete 语义） |
| N14 | 会话查询有宿主侧引擎：`listSessions/readSession/filterSessions`，过滤器 kind 只有 `id`/`cwd`/`created-at`（区间）/`parent`/`availability`（`live`\|`persisted`） | `SQ:676-704`、`SQ:1072-1096` |
| N15 | 客户端会话摘要 `SessionSummary` 带 `updatedAt`/`running`/`blank`/`cwd`/`origin`/`parentSessionId`，`updatedAt` 被客户端**重算**成 `Math.max(summary.updatedAt, metadata?.lastPromptAt ?? 0)`，宿主侧同式 `Math.max(header.createdAt, metadata?.lastPromptAt ?? 0)` | `SC:2967`、`SCL:3594`、`SCI:2124-2125` |
| N16 | 会话创建可显式带 cwd 或 workspaceId：`SessionCreateRequest { workspaceId?, cwd?, sessionId?, agentPreset? }` | `SC:2791` |
| N17 | 客户端服务层已经暴露归档/取消归档：`uiWorkspace.archiveSession(sessionId, options)` → `this.workspaces.archiveSession(...)`；`unarchiveSession(sessionId)` | `W:1541-1547` |

### 1.2 插件可绕（内核没有，但用官方 API / 插槽 / DOM 注入能实现）

| # | 做法 | 依据 |
|---|---|---|
| W1 | **"一次添加多个项目文件夹"**：循环调 remote `workspace create({path})`，每个文件夹建一个 workspace（`create(path, title?)` 幂等，`resolveByPath` 可复用已注册的），侧边栏自然变成多个 section。**这不是"一个工作区多根"，是"一次操作建多个单根工作区"** | `WC:728`（remote）、`WC:826`（`WorkspaceCreateRequest { path: string }`）、`WR:155`（`async create(path, title)`）、`WR:419`（`resolveByPath`） |
| W2 | **接管目录选择流程**：`sidebar.workspaces.directoryFlow` 是 `kind:"single"` 的座位，注册进去就拿到 owner `{ open, busy, onPicked(path), onCancel(), onError(message) }`；官方 `Add workspace…` 按钮**只在该座位被占用时渲染** | `W:5223-5226`、`W:2629-2646`（flowOwner 定义）、`W:2581-2590`、`W:3907-3923`、`WREADME:100` |
| W3 | 但官方 owner 回调**只有单路径**：`onPicked(path) → adoptDirectory(path) → createWorkspace({path}).then(w => onPick(w.workspaceId))`。想"选 N 个目录"要么自己画多选 UI 后**多次** `onPicked`（会被 `pickingFolder` busy 态挡住），要么不占用该座位、把"批量添加"做成自己的入口再循环 `create` | `W:2604-2611`、`W:2632-2637` |
| W4 | **按时间筛选 + 批量归档**：客户端拿 `SessionSummary.updatedAt`（已是 `max(updatedAt, lastPromptAt)`）+ workspace 快照的 `archivedSessionIds`，自己算 7/30 天集合，再逐个调 `archiveSession(id, {stopActivity:true})`。宿主侧也能用 `sessionQuery.filterSessions([{kind:"created-at", from, to}])`，但那只是**创建时间** | `SCL:3594`、`SC:2967`、`WR:262`、`SQ:688`、`SQ:757-760` |
| W5 | **会话行多选**：官方没有任何多选实现（当前 bundle 里 `shiftKey`/`multiSelect`/`checkbox` 零命中，`selectedIds` 唯一一处在 `W:2949` 且是 `ViewOptionsMenu` 的只读入参）。可行做法是**照本插件已有的 DOM 注入套路**给每行挂 checkbox：行元素有稳定锚点 `data-row-key="session:<id>"` | `W:2949`、`W:2275`、`W:3163`（rowKeys 生成）、仓库 `client.js:2714`（`installRowCheckboxes`，已实现的消息级多选）、`client.js:1854`（`installHeaderButton`，同一套 observer 套路） |
| W6 | 行内还有一个正式座位可用：`sidebar.session.row.action`（hover 按钮，order 100 归档 / 200 置顶），props `{sessionId, displayTitle}`，容器已 `stopPropagation` | `W:2323-2351`、`W:2348-2351` |
| W7 | 归属不清的会话（cwd 不匹配任何 workspace）照样能列出来操作；"某个文件夹下所有会话"可以靠 `cwd` 前缀自己在客户端筛（内核侧没有这个 filter） | `W:1043-1044`、`SQ:684-687`（只有全等 `cwd`） |

### 1.3 做不到（内核模型决定，或官方明确没开口）

| # | 做不到 | 依据 |
|---|---|---|
| X1 | **一个 workspace 记录挂多个文件夹（多根 workspace）**：记录里 `path` 就是单个 string，没有数组/多路径概念 | `WE:39-41`、`WC:890-891` |
| X2 | **一次会话同时属于多个工作区**：成员判定是 `sessionPaths.get(id) === workspace.path` 全等比较，且 `attachSession` 在 `cwd !== record.path` 时抛错 | `WR:106`、`WE:80-83` |
| X3 | **把子目录会话算进工作区**：等值比较，不做前缀；内核也没有 `additionalDirectories` / `/add-dir` 那种"附加工作目录"概念 | `WR:106`；已用 `grepall` 在 `dsh-working-directory` / `dsh-tool-working-directory` / `dsh-session` / `dsh-agent` / `dsh-api-session-controller` / `dsh-api-workspace-controller` 里搜 `additional working`/`additionalDirectories`/`extraDirectories` → **零命中** |
| X4 | **侧边栏标题行加正式插槽**：`sidebar.workspaces` 只声明 5 个子座位，标题行的搜索/筛选/新建工作区是组件内硬编码 | `W:5220-5251`、`DESIGN.md:54-61` |
| X5 | **会话永久删除走官方 API**：官方只有归档；仓库的物理删除是自己实现的（九步流程） | `WC:687-798`（无 delete session）、`DESIGN.md:50` |
| X6 | **行首座位放东西**（含 checkbox）在会话非空闲时不可用：渲染是三元表达式 `showStatus ? <SessionStatusDots/> : renderSlot("sidebar.session.row.leading")`，且归档行/空白行整格不渲染 | `W:2306`、`W:2260`（`showStatus = primaryStatus.state !== "idle"`）、`WREADME:70`、`DESIGN.md:44-47` |
| X7 | **内核自动按时间归档**：归档只有 per-session 的手动调用，没有 TTL / 定时 / 规则 | `WR:282-305` |
| X8 | **按运行状态筛选会话**：宿主没有 status filter；只有 `availability: live|persisted`（"有没有日志"），`running` 只是摘要字段 | `SQ:693-699`、`SC:2967` |

---

## 2. 证据

### 2.1 工作区模型：单根 + cwd 全等归属

- 传给客户端的投影形状（**单路径**）：

  ```
  export interface WorkspaceView {
      readonly workspaceId: WorkspaceId;
      readonly path: string;
      readonly title: string;
      readonly sessionIds: readonly SessionId[];
      readonly createdAt: string;
      readonly updatedAt: string;
  }
  ```
  → `WC:890-891`

- 宿主实体：`get path() { return this.record.path; }`（`WE:39-41`），`get sessionIds()` 会用 `candidateMatches` 现算（`WE:51-53`）。

- 成员判定（**等值，不是前缀**）：`WR:106`
  ```js
  candidateMatches: (id, path) => this.sessionPaths.get(id) === path || this.missingSessionPaths.has(id),
  ```

- 追加挂靠的完整校验链 `WE:62-84`：header 无 `cwd` → 抛错（`:64-67`）；`realpathNormalize` 失败 → 抛错（`:72-75`）；不是目录 → 抛错（`:76-79`）；**`cwd !== this.record.path` → 抛错**（`:80-83`）。

- 注册表：`class WorkspaceRegistry extends Service`（`WR:93`），`async create(path, title)`（`WR:155`，路径先 `realpathNormalize`），`resolveByPath(path)`（`WR:419`），`get/list/delete/insertBefore`（`WR:201/210/227/237`），`initializeDefault`（`WR:174`）。

- 会话创建时 cwd 的来源：`SessionCreateRequest { workspaceId?, cwd?, sessionId?, agentPreset? }`（`SC:2791`）；客户端 `connectWorkspace` 走 `this.sessions.create({ workspaceId })`（`W:1406`），点工作区 `+` 走 `startSession(workspaceId)`（`W:1499`、`W:3236`）。

**结论**：多根 workspace **不存在**。需求①只能落成"一次操作添加多个单根工作区"，而**不是**"一个工作区挂多个文件夹"。这一点必须写进 README，否则用户会以为能像 VS Code 一样多根。

### 2.2 `sidebar.workspaces.*` 插槽（当前内核实测）

声明块 `W:5220-5251`：

```js
ctx.slots.inject("sidebar.workspaces", () => ctx.slots.register({
    name: "sidebar.workspaces",
    children: {
        "sidebar.workspaces.directoryFlow":        { kind: "single", scope: "root" },
        "sidebar.workspaces.session.menu.item":    { kind: "list", scope: "root", inject: { hooks: { menuOpenState, shortcuts } } },
        "sidebar.workspaces.session.row.action":   { kind: "list", scope: "root" },
        "sidebar.session.row.leading":             { kind: "list", scope: "root" },
        "sidebar.session.row.hover":               { kind: "list", scope: "root" }
    },
    store: viewStore,
    inject: browserInjected,
    locale: NS
}, WorkspaceBrowser));
```
→ `W:5220-5251`；`browserInjected`（`W:5204-5215`）里有 `createWorkspace: (input) => workspaces.create(input)`、`requestAddWorkspace`、`hooks.directoryFlow = browserFlowSource`（`W:5053-5057`：`getSnapshot: () => ctx.slots.entries(hole).length > 0`）。

座位语义与 props（**当前行号**）：

| 座位 | kind | 渲染点 | 收到的 props |
|---|---|---|---|
| `sidebar.workspaces.directoryFlow` | single | `renderDirectoryFlow: (owner) => renderSlot("sidebar.workspaces.directoryFlow", owner)`（`W:3932`） | owner = `{ open, busy, onPicked(path), onCancel(), onError(message) }`（`W:2629-2646`） |
| `sidebar.workspaces.session.menu.item` | list | `W:2344-2347` | `{ sessionId, displayTitle }` + hookContext `menuOpenState` |
| `sidebar.workspaces.session.row.action` | list | `W:2348-2351` | `{ sessionId, displayTitle }`（容器 `W:2323-2327` 已 `stopPropagation`） |
| `sidebar.session.row.leading` | list | `W:2304-2307` | **只有** `{ sessionId: node.id }`；条件是 `!row.archived && !row.blank && (showStatus ? <SessionStatusDots/> : renderSlot(…))` |
| `sidebar.session.row.hover` | list | 悬浮卡内 | 只有 `{ sessionId }`（`WREADME:94`"Both take the row's Session identity and nothing else"） |

`Add workspace…` 按钮的渲染条件：`directoryFlowAvailable && <Tooltip><button … onClick: requestAddWorkspace /></Tooltip>`（`W:3907-3923`），`directoryFlowAvailable = useDirectoryFlow((occupied) => occupied)`（对应的 flow 源见 `W:5053-5057`）——**座位被占用它才出现**（`WREADME:100`）。

目录选择器实现（两个官方后端，都是"占座 + 注入 pick"）：

- `NATIVE:63-75`：`const pick = desktop === void 0 ? () => ctx.uiWorkspace.pickDirectory() : () => desktop.pick();` 然后 `ctx.slots.inject("conversation.hero.workspace.directoryFlow", () => ctx.slots.inject("sidebar.workspaces.directoryFlow", function* () { yield ctx.slots.register({name: …, inject: injected}, NativeDirectoryFlow); … }))`。
- `BROWSE:1022-1036`：同形，注入 `{ listDirectory, createDirectory, t }`；弹窗是两栏浏览，**单选**（`BROWSE:564`）。

### 2.3 `workspacePathApplications` 能拿到什么

- 卡片 schema：入参 `z.object({ 'path': z.string().readonly() })`，返回
  ```js
  z.array(z.object({
    'id': z.string().readonly().describe('OS application identifier; callers must revalidate it against the file\'s current handlers before opening.'),
    'name': z.string().readonly(),
    'default': z.boolean().readonly(),
    'icon': z.union([z.literal(null), z.string()]).readonly().describe('PNG or SVG data URL, or null when the desktop supplies no icon.'),
  }))
  ```
  → `SC:1206-1215`
- 宿主实现：`if (!this.canOpenPath()) return []; const path = await this.verifyDesktopPath(request.path, signal); return await this.fileApplications(path, signal);`（`SCI:3170-3180`；`verifyDesktopPath` 在 `:3181-3190`，路径不可信时抛 `RemoteError('gateway/bad-request', 'Path has no verified Host path')`）。

**结论**：它回答的是"**这个路径能用哪些 OS 应用打开**"（Finder 的 Open With 列表），**完全不含**工作区/文件夹结构信息。不要指望用它拿多根信息。

> 注意区分：仓库 `index.js:483` 自己的 `workspaceApplications()` 返回的是开发者应用（`{id,name,kind,icon}`），与官方这个 remote 只是重名，没有关系（`DESIGN.md:91-95` 的"打开方式"用的就是自建那个）。

### 2.4 侧边栏分组 / 排序 / 筛选（可复用面）

- 分组：`groupByWorkspace(list, workspaces, archived, archivedFilter, ungroupedOrder)`（`W:1027`），未归属会话走 `buildGroup("", …)` 的 Ungrouped 桶（`W:1043-1044`）。
- 可见性（**私有的**）：`sessionVisible(session, current, archived, archivedFilter)` —— `origin === "subagent"` 直接不可见；`blank` 会话只显示当前那个；归档三态见 `W:967-970`（`W:964-973`）。
- 排序：`orderByRecency` 用 `summary.updatedAt`（`W:886-897`）；手动排序 `reconcileManualOrder`（`W:908-947`，置顶 → 手动序 → 普通 → 归档）。
- 视图默认值：`groupBy:"workspace"`、`orderBy:"updated"`（`W:1268-1269`），状态在私有 `viewStore` 里（`DESIGN.md:56-58` 已说明没有对外接口）。

**结论**：这些状态全部关在组件/私有 store 里，**插件拿不到**；要用只能自建（自建 UI + 用 `SessionSummary` 自己算）。

### 2.5 会话列表 / 归档 / 删除的方法与签名（含仓库现状核对）

**宿主侧 remote（`workspace` 命名空间，`WCT:98` `super(ctx,'workspaceController',{namespace:'workspace'})`，`static inject = ['remoteAccess','typert','workspaceRegistry']` `WCT:85`）**

| 方法 | 签名（`WC`） |
|---|---|
| `pick` | `@Remote('pick') async pick(signal): Promise<string \| null>` — `:687` |
| `list` | `@Remote('list') async list(path: string \| undefined, signal): Promise<DirectoryListing>` — `:694` |
| `createDirectory` | `@Remote('createDirectory') async createDirectory(path, name): Promise<string>` — `:701` |
| `create` | `@Remote('create') create(request: WorkspaceCreateRequest): Promise<WorkspaceCreateValue>` — `:728`；`WorkspaceCreateRequest { path: string }` — `:826` |
| `initializeDefault` | `:735` |
| `rename` | `@Remote('rename')`，`WorkspaceRenameRequest { workspaceId, title }` — `:742` / `:874` |
| `delete` | `@Remote('delete')`，`WorkspaceDeleteRequest { workspaceId }`，`WorkspaceDeleteValue { deleted: true }` — `:749` / `:834` / `:838` |
| `insertBefore` | `:756` |
| `insertSessionBefore` | `@Remote('insertSessionBefore')`，请求 `{ workspaceId, sessionId, beforeSessionId? }` — `:763` / `:858` |
| `archiveSession` | `@Remote('archiveSession')`，`WorkspaceArchiveSessionRequest { sessionId, stopActivity? }` — `:770` / `:814` |
| `unarchiveSession` | `@Remote('unarchiveSession')` — `:777` |
| `pinSession` / `unpinSession` | `:784` / `:791` |
| `follow` | `@Remote({ mode: 'stream' }) async *follow(signal): AsyncIterable<WorkspaceFollowFrame>` — `:798` |

控制器方法本身是薄转发：`archiveSession(request) { return this.commands.archiveSession(request); }`（`WCT:171-172`）、`unarchiveSession`（`WCT:179-180`）。

**注册表实现（`WR`）**：`archiveSession(sessionId, options = {})`（`:282-305`，先写 `archivedSessionIds` 并从 `pinnedSessionIds` 移除；`stopActivity` 时才问 `workspace/session-stop`）、`unarchiveSession(sessionId)`（`:316-328`，**可逆**，不校验会话是否存在）、`pinSession/unpinSession`（`:344/371`）、`archivedSessionIds`（`:262`）、`pinnedSessionIds`（`:334`）。

**会话查询（`SQ`）**：`listSessions`（`:1072`）、`readSession`（`:1081`）、`filterSessions`（`:1096`）、`readTitle`（`:1106`）；过滤器 kind 集合 `id`/`cwd`/`created-at`/`parent`/`availability`（`SQ:676-704`），`availability` 只允许 `live`/`persisted`（`:693-699`）。

**客户端摘要（`SC`/`SCL`/`SCI`）**：`SessionSummary`（`SC:2967`）含 `updatedAt`/`running`/`blank`/`cwd`/`origin`/`parentSessionId`；`SessionListValue { items: readonly SessionSummary[] }`（`SC:2855`），remote `list`（`SC:2046`）；客户端重算 `updatedAt`（`SCL:3594`），宿主同式（`SCI:2124-2125`）；`SessionListMetadata { blank, lastPromptAt }`（`SC:2847`）。

**归档 vs 永久删除的语义差别**

- 归档：注册表全局 Set（"sessions hidden from every grouping surface"），**可逆**，**不碰** workspace 记账（`WR:256-261`），与置顶互斥（`WR:296-301`）。
- 删除：官方 `delete` 删的是**工作区注册**，文档明说 "retaining its directory and every session log"（`WR:219-229`）。
- 会话永久删除：官方**没有**（`WC:687-798` 无此 remote；`DESIGN.md:50` 已记录），仓库自建：`deleteSession(sessionId)`（`index.js:369`）→ `collectSubtree`（`:417`）→ `deleteSessions`（`:451`，`BATCH_LIMIT = 500` 见 `:16`，缓存 `SESSION_LIST_CACHE_MS/LIMIT` 见 `:28`/`:31`）→ `removeSession`（`:650`）→ `stopActivity`（`:697`）/`detachLive`（`:718`）/`removeTranscript`（`:734`）。
- 仓库服务注入面：`static inject = ["sessions","sessionPersistence","sessionQuery","workspaceRegistry","sessionProjections"]`（`index.js:341`），`super(ctx,"sessionMenu")`（`:344`）——**`workspaceRegistry` 已经在手**，归档/取消归档无需新增依赖。

### 2.6 会话行座位能否承载"多选模式"

- `sidebar.session.row.leading` 的 props **只有** `sessionId`（`W:2304-2307`；`WREADME:94`），且非空闲时被状态点顶掉（`W:2260`、`W:2306`）、归档行与空白行整格不渲染。
- `sidebar.session.row.action` 是 hover 才出现的按钮条（`W:2323-2351`），适合放"选中/取消选中"按钮但**不适合**当常驻 checkbox。
- **官方没有 shift 多选**：当前 bundle 里 `shiftKey`/`multiSelect`/`checkbox` 零命中；`selectedIds` 唯一出现在 `W:2949`（`ViewOptionsMenu` 的只读菜单选中项数组，与行无关）。唯一相近的快捷键是 `register("session.archive", …, "KeyA", ["primary","shift"], ["primary","alt"], …)`（`W:176`）——**单行**归档。
- 行 DOM 有稳定锚点：`"data-row-key": \`session:${node.id}\``（`W:2275`；rowKeys 组装见 `W:3163`），这使 DOM 注入可靠。
- **本插件已有两套可照抄的实现**：
  - `installHeaderButton`（`client.js:1854`；常量 `HEADER_ANCHOR = '[class*="sectionHeader"]'` 在 `:1813`，`archivedRowsOnly` 在 `:1832`）——MutationObserver + rAF 保活的原生节点注入；
  - `installRowCheckboxes`（`client.js:2714`）——**逐行挂 checkbox**，`event.stopPropagation()`（`:2741`）、按行 key 的 `Map` 去重、切换开关时清理选择（`:2753-2760`）。这是"行内 checkbox"在**消息行**上的完整先例，迁移到会话行只需换选择器与 key 源。
- 现有批量入口（要复用的锚点）：`SessionRowDeleteButton`（`client.js:1785`，归档行内一键删除）、`openDeleteDialog`（`client.js:972`）、批量删除服务 `deleteSessions`（`index.js:451`）、插槽注册清单 `client.js:2739-2838`（`sidebar.workspaces.session.menu.item` / `.row.action`）。

### 2.7 已装插件 `dsh-better-sidebar` 盘点（只读）

| 能力 | 事实 | 证据 |
|---|---|---|
| 定位 | 右侧/底部工作台插件（文件树、编辑器、终端、Git、side chat），**不是左侧会话列表插件** | `BS/src/client/TabBar.tsx:2-9`（"tabs capped at TAB_MAX_WIDTH… + menu that opens new tabs (explorer / git)"） |
| 侧栏 tab | 是**自己面板内的文件/编辑器 tab**，与 DSH 左侧会话列表无关 | `BS/src/client/TabBar.tsx:2-9`、`:173` |
| `ctx.betterSidebar` 服务 | 客户端注册表服务（`BS/src/client/service.ts:614`），开放 `registerTab`（`:617`）、`openFile`（`:747`）、`updateTab`、`openTab/closeTab`、`getTabs`、`matchFileViewer`、`hostRouteUrl`、`subscribeState`、`getSnapshot`、`version`/`features` 等；实现在 `:912`/`:1399`，返回对象 `:1404-1432` | `BS/src/client/service.ts:614`、`:617`、`:747`、`:830`、`:1404`、`:1427` |
| 文件树多选批处理 | **有**，是"文件"的多选：选区非空时根行上方出现批处理条（复制路径 / 删除 / 清除），删除先确认再逐条执行；`shiftKey` 扩展范围、`ctrl/meta` 切换单行 | `BS/src/client/FileTree.tsx:18-19`、`:202`、`:1230`、`:1254`、`:1373-1379`、`:2443` |
| 是否碰会话行/归档插槽 | **不碰**：`sidebar.workspaces.*` / `sidebar.session.row.*` 在它的 `src/` 里零命中 | 对 `BS/src` 全量 grep `sidebar.workspaces`\|`sidebar\.session\.row` → 无命中 |
| 但它**也**用了官方的会话归档 | side chat 的线程菜单直接调工作区服务：`archiveSession?: (sessionId, options:{stopActivity:boolean}) => Promise<void>`，`await service.archiveSession(threadId, { stopActivity: true })`；归档集通过结构探测 `ctx.get('workspaces')` 读 `archivedSessionIds` | `BS/src/client/SideChatView.tsx:268-292`、`:280`、`:1195-1196` |
| 装载 | bundle patch 只插一行 `{id: better-sidebar, name: 'dsh-better-sidebar'}`，带"聚合包重复挂载"的 `!!js` 守卫（重复挂载会注册两次 `/sidebar/api` 并在 boot 期失败） | `BS/cordis.patch.yml:39-42`、`:26-38` |
| 版本 | 0.28.0 / MIT | `BS/package.json:3`、`:74` |

> 它的 `archive-tools.ts` 里的 `zip`/`tar` 是**文件系统归档**（`BS/src/archive-tools.ts:38` `export type ArchiveTool = 'zip' | 'tar'`），与会话归档同名不同义，别混。

**重叠/冲突判断**：
1. **服务不可复用**：`ctx.betterSidebar` 只服务右侧工作台；我们的三条需求（多文件夹、会话筛选归档、会话行多选）**没有一条**能靠它实现。
2. **无插槽冲突**：它不占 `sidebar.workspaces.*` / `sidebar.session.row.*`，两个插件可以并存。
3. **功能有轻微重复**：它 side chat 的线程菜单已有"归档线程"入口，我们做"批量归档会话"时体验上会撞车，但对象不同（它的 thread vs 左侧会话行），不算冲突——README 里提一句即可。
4. **可借鉴的实现**：文件树的多选 + 批处理条（`FileTree.tsx:18-19`）是"选择 → 批量操作 → 确认 → 逐条执行"的现成样板（与本插件 `installRowCheckboxes` + `deleteSessions` 同构）。

---

## 3. 路线建议（按需求给）

### 需求① 添加多个项目文件夹

- **推荐（插件可绕，改动最小）**：自建"批量添加文件夹"入口（菜单项 + 自绘多选弹窗，或复用官方 `pick` remote 逐个选），拿到路径数组后循环 `workspace create({ path })`（`WC:728`/`WC:826`），失败逐个报，成功的 **不自动开会话**（官方 `Add workspace…` 会顺手 `startSession`，批量场景不该一次弹 N 个会话）。`create` 对同一路径幂等（`WR:140-155` 附近的文档 + `resolveByPath`），重复添加安全。
- **备选（占用官方座位）**：注册 `sidebar.workspaces.directoryFlow`（`W:5223-5226`）接管"+"流程，画多选目录 UI，然后对每个选中目录调 `createWorkspace`（owner 注入里已有 `createWorkspace`，`W:5204`）。**代价**：会**替换**官方 `Add workspace…` 的交互（用户点 + 看到的是我们的 UI），且要自己处理 `busy/open/onCancel/onError`（`W:2629-2646`）；如果本机装的是 browse 后端，两个 `single` 座位同时注册的行为**未验证**（见未知项 U1）。
- **不要做**：伪装"一个工作区多根"。内核没有这个概念。

### 需求② 按 7 天 / 30 天筛选整理会话

- **归档优先（安全、可逆）**：客户端从会话列表快照取 `updatedAt`（已含 `lastPromptAt`，`SCL:3594`）与 `archivedSessionIds`（`WR:262`），本地算 `now - updatedAt > 7/30 天` 的集合 → 逐个 `uiWorkspace.archiveSession(id, { stopActivity: true })`（`W:1541-1542`；客户端服务形参名 `sessionId, options`，`WREADME`/`WCT:171-172`）。界面入口建议放菜单项（`sidebar.workspaces.session.menu.item`）+ 一个"清理"对话框（复用 `shell.overlay` 的 `Modal`）。
- **删除要谨慎**：内核无此 API，仓库已自建物理删除（`index.js:369/451/650/734`）。批量删除**必须**沿用现有强确认（`openDeleteDialog`，`client.js:972`）与 `BATCH_LIMIT = 500`（`index.js:16`）的节奏，避免"按时间自动删"这种不可逆 + 无撤销的组合。
- **不要用** `created-at` 过滤器冒充时间筛选：那是创建时间（`SQ:688`），与"最近活动"（`updatedAt`）不是一回事。

### 需求③ 会话行多选

- 官方无多选（§2.6），建议**照 `installRowCheckboxes`（`client.js:2714`）的既有套路**做 DOM 注入：
  1. 用 `[data-row-key^="session:"]`（`W:2275`/`:3163`）找行；
  2. 进入"选择模式"时才挂 checkbox（避免长期污染官方行 DOM），`event.stopPropagation()` 防止误开会话（`client.js:2741` 的先例）；
  3. 选择集按 session id 存，配一个批处理条（归档 / 取消归档 / 删除）；
  4. 切会话/切工作区/关闭模式时清理选择（`client.js:2753-2760` 的先例）。
- 若不想碰 DOM，退而求其次：在 `sidebar.session.row.action` 放一个"选中"按钮（`W:2348-2351`），或用菜单项做"选择模式"开关 —— 但**行内 checkbox** 只能走 DOM 注入。
- 行首座位（`sidebar.session.row.leading`）**可以**放 checkbox，但非空闲时会被状态点顶掉（`W:2306`），归档行/空白行干脆不渲染 → 不建议作多选主入口。

---

## 4. 风险

| # | 风险 | 说明 / 缓解 |
|---|---|---|
| R1 | **"多文件夹"预期落空** | 内核多根不存在（`WE:39-41`、`WR:106`）。README 必须写清"一次添加多个，但每个是独立工作区"，否则用户会以为一个文件夹组。 |
| R2 | **`directoryFlow` 座位是 `single`，与官方 picker 抢位** | 占用即替换官方 "+" 交互；若同机还装了 browse/native 后端，多方 `single` 注册的仲裁行为未验证（U1）。缓解：默认不占座，走自建入口。 |
| R3 | **`data-row-key` 是 DOM 契约，不是公开插槽** | 与 `sectionHeader`（`DESIGN.md:59-60`）同级别的风险：内核改版可能改名。缓解：找不到锚点就静默降级（现有代码已有此习惯），并写进"已知限制"。 |
| R4 | **行首座位在运行中被状态点占据** | 多选 checkbox 别放行首（`W:2260`/`W:2306`）。 |
| R5 | **按时间批量归档可能归档"正在跑"的会话** | `archiveSession` 不带 `stopActivity` 时会问 `workspace/session-activity` 瀑布并抛 `WorkspaceActiveSessionError`（`WR:291-295`）。要静默归档就显式 `{stopActivity:true}`，但那会**打断正在运行的任务**，必须二次确认。 |
| R6 | **归档/置顶互斥** | `archiveSession` 会把 id 从 `pinnedSessionIds` 里剔除（`WR:296-301`）。批量归档会**静默丢掉用户的置顶**，确认文案要说明（取消归档也不会自动恢复置顶）。 |
| R7 | **时间口径混淆** | `updatedAt` 是 `max(header.createdAt, lastPromptAt)` 的派生值（`SCL:3594`、`SCI:2124-2125`）；它不等于"最后一次事件时间"。UI 文案别写"最后活动于…"这种绝对表述，或明确说明口径。 |
| R8 | **批量删除不可逆** | 物理删除、无撤销（`DESIGN.md:50-51`）；任何"按时间自动删"的设计都要挡在强确认后面。 |
| R9 | **与 better-sidebar 的行为重复但不冲突** | 它在 side chat 里也有归档线程入口（`BS/src/client/SideChatView.tsx:1195-1196`）。两边都归档同一个 id 是幂等的（`WR:286-287`）。 |
| R10 | **旧文档行号已漂移** | R1/DESIGN 的 ui-workspace 行号过期（见文首警告）。引用前必须按当前 asar 重测，否则评审会被误导。 |

---

## 5. 未知项（未验证 / 需要实验）

| # | 未知 | 怎么验 |
|---|---|---|
| U1 | 当 `sidebar.workspaces.directoryFlow` 已被 browse/native 后端占用时，再注册一个 `single` entry 会怎样（覆盖 / 并列 / 报错 / 谁赢） | 在本机 profile 里装一个最小客户端插件试注册，观察 `ctx.slots.entries("sidebar.workspaces.directoryFlow")` 与 `+` 按钮行为 |
| U2 | `workspaceController.create` 在客户端是否可直接调（`ctx.remote.workspace.create`？还是必须经 `uiWorkspace.createWorkspace`） | 读 `W:5204` 的 `createWorkspace: (input) => workspaces.create(input)` 上游（`workspaces` 是哪个服务、remote 还是本地 store），再做一次真协议调用 |
| U3 | `DELETE` 工作区（`WC:749`）后其会话去哪：变 Ungrouped 还是从列表消失 | 调 `delete` 后看会话列表与 `Group by: WorkSpace` 分组（可先在测试 profile 里试） |
| U4 | 归档行在"归档视图"里能否被多选批处理（`archivedFilter` 三态由私有 store 控制，插件读不到） | 用 DOM 探针读当前可见行 `data-row-key`，与 `archivedSessionIds` 求交 |
| U5 | `sessionQuery.filterSessions` 的 `created-at` 边界语义（含端点？时区？）与 `availability: "persisted"` 的判定成本 | 读 `SQ` 里 `copyRange`/`sessionPredicate` 实现（`SQ:753-764`）再写单测 |
| U6 | 批量 `create` 的失败模式（路径不存在 / 无权限 / 已是工作区）会不会中途半成功 | 用一个临时 profile 跑 N 个路径（含 1 个非法），看返回与侧边栏状态 |
| U7 | `cwd` 前缀筛选的边界（`/a/b` 与 `/a/bc` 必须区分） | 客户端按 `path.sep` 规范化后比较，写单测（`SQ:684-687` 只有全等 filter，前缀逻辑要自己保证） |

---

*报告完。所有内核引用均为 app.asar（内核 0.2.1-rc.2）当前实测；仓库引用为当前工作树（`client.js`/`index.js` 有未提交改动）。*
