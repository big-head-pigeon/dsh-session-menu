# R5 会话数据本体调研：磁盘构成、消息级操作、附件与压缩

> 环境：DSH `@deepseek-ai/dsh-desktop-runtime@0.2.1-rc.2`（运行中的 `DeepSeek Harness.app`），asar 归档
> `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar`，`DSH_HOME=$HOME/.dsh`，profile=`desktop`。
> 同一台机器还装着 `DSH Desktop.app`（`@deepseek-ai/dsh@0.2.0-rc.2`），包集合相同但**行号会漂移**
> （例：`locate()` 在 0.2.0-rc.2 是 `research/R2-host-api.md:64` 记的 `:2416`，在 0.2.1-rc.2 是 `:2450`）。
> 本文行号一律指 **0.2.1-rc.2**；下文用 `asar:/dsh/...` 表示 asar 内路径（不是磁盘路径），
> 可用 `test/kernel.mjs` 的 `readAsarJson()` / `scanAsar()` 复核（`test/kernel.mjs:97`, `:142`）。
>
> 结论分档：**内核支持** = 有公开 service/命令可直接用；**插件只能绕路** = 没有直接 API，需要自己在
> 宿主半拼装或触发；**做不到** = 现有内核语义下无法安全实现。

---

## 一、结论摘要

### 1.1 三档总表

| # | 想做的事 | 分档 | 依据（一句话） |
|---|---|---|---|
| 1 | 读一个会话占多少字节 | 内核支持 | `ctx.sessionPersistence.stat(id)` 返回 `sizeBytes`，= 最高世代日志文件大小 |
| 2 | 删掉一整个会话 | 内核支持（外部 rm） | 持久化 seam **没有** 删除 API，只能删目录；本插件已实现 |
| 3 | 清投影缓存（`session_projcache`） | 内核支持（外部 rm） | 日志权威、缓存落后，坏记录按 absent 处理，可重建 |
| 4 | 清图片请求缓存（`cache/attachments`） | 内核支持（外部 rm） | README 明说 "Clearing this cache between requests preserves durable attachments" |
| 5 | 压缩上下文（省 token） | 内核支持 | `ctx.compaction.compactNow/compactRegion` + `/compact` 命令 |
| 6 | 靠 compaction 省**磁盘** | 做不到 | compaction 是 append-only 的 `surfaceOp replace`，被替换内容仍留在日志里，日志只会更大 |
| 7 | 删/截断某条或某段**已落盘消息** | 做不到 | 全内核无 `deleteMessage/truncate/rewind`；seam 无改写方法，`Committed events are never rewritten` |
| 8 | 编辑一条已落盘消息 | 做不到 | 同上；仅 **inbox 未发送队列**可 edit/remove（`agent.inbox.replace/remove`） |
| 9 | 把附件字节从磁盘上清掉 | 做不到（安全地） | 附件对象是 `sha256` 去重、跨会话共享，内核明确把引用感知 GC 列为 deferred |
| 10 | 让"会话体积"覆盖附件 | 插件只能绕路 | 附件不记在会话目录，也不进 `sizeBytes`；要归因必须自建引用扫描 |

### 1.2 一句话结论

DSH 的会话日志是**只追加、永不改写**的：内核提供了 token 维度的压缩（compaction / pruner / image-offload），
但它们**全部是往日志里追加事件**来遮蔽旧内容，磁盘占用只增不减；文件级的"瘦身"在内核里没有入口，
唯一能真正回收空间的动作是**整目录物理删除**。附件是独立的、去重共享的、永不回收的对象库，
按会话清理附件既不安全也不可逆。三档里的"绕路"空间主要在两处：**清可再生的缓存类产物**、
**用 compaction 换 token 而不指望换磁盘**。

---

## 二、证据

### 2.1 一个会话在磁盘上由什么组成

内核组合里，会话日志根目录写死为 `dshHomePath('sessions')`：

- `asar:/dsh/node_modules/@deepseek-ai/dsh-base/cordis.patch.yml:138-141` —
  `session-persistence-jsonl` 的 `config.root: !!js dshHomePath('sessions')`（`root` 必填、无默认，
  `asar:/dsh/node_modules/@deepseek-ai/dsh-session-persistence-jsonl/README.md:43`）。
- 目录形状（`.../dsh-session-persistence-jsonl/README.md:57`, `:60-73`）：`<root>/<project-dir>/<session-dir>/session.vN.jsonl.zstd`；
  session id 会被转义成**单一路径段**，保证无穿越、无碰撞（同上 `:73`）。
- 历史世代（v0…v4）**在同一目录共存**，不会自动清理（同上 `:73`, `:164`）。

本机实测（2026-10-19）：

| 路径 | 内容 | 实测 |
|---|---|---|
| `~/.dsh/sessions/<project-key>/<session-id>/session.v4.jsonl.zstd` | 会话日志（zstd 帧串联） | 68 个 v4 文件 + 2 个旧 `session.jsonl.zstd`；单会话最大 7.9 MB；整树 52 MB |
| `~/.dsh/sessions/.../session.lock` | 排他锁文件（0 字节） | 67 个 |
| `~/.dsh/storages/session_projcache/sessions/<id>.json` | 投影缓存 checkpoint | storage-json `root: dshHomePath('storages')`（`dsh-base/cordis.patch.yml:181-185`）、缓存路径 `<root>/session_projcache/sessions/<id>.json`（`asar:/dsh/node_modules/@deepseek-ai/dsh-session-projection-cache/README.md:65`） |
| `~/.dsh/attachments/v1/objects/<sha256 前 2 位>/<sha256>` | 图片规范化对象（内容寻址） | 167 个文件 / 24 MB（`asar:/dsh/node_modules/@deepseek-ai/dsh-attachment-local/README.md:84`） |
| `~/.dsh/attachments/v1/file-objects/...` + `.../files/<digest>/<name>` | 普通文件对象 + 只读硬链接 | 同上 `:90` |
| `~/.dsh/cache/attachments/request-images/` | 按路由尺寸缓存的请求态图片 | 同上 `:88`；2.7 MB |
| `~/.dsh/storages/workspace.json` | 归档/置顶台账（域 `workspace`） | 已由插件清理（`index.js:794-804` 的 `forget()`） |

物理编码不是"一个 zstd 文件"，而是**独立帧的串联**：第一个 frame 只装 header 行，其后**每个 append 批次一个
frame**，各自带校验和，用 Node 内置 zstd、无 level 旋钮（`.../dsh-session-persistence-jsonl/README.md:111`）。
`compression: 'none'` 时才是可直接 `cat` 的 JSONL（同上 `:48`, `:166`）。

### 2.2 体积语义：什么算"会话大小"

- `ctx.sessionPersistence` 的完整方法面只有 5 个：`create` / `open(id,'write'|'read')` / `stat` / `list` / `flush`
  （`asar:/dsh/node_modules/@deepseek-ai/dsh-session-persistence/README.md:39-44`）；`stat(id)` 返回
  `header + revision`（可选 `eventCount` / `sizeBytes`）**且不读日志行**（同上 `:42`）。
- `sizeBytes` 是**被选中的最高世代文件的物理大小**：`stat`/`list` 只读最高世代 header，
  快照带该文件的 `sizeBytes`（`.../dsh-session-persistence-jsonl/README.md:87`）；
  实现层就是文件 identity：`sizeBytes: Number(identity.size)`（`.../dsh-session-persistence-jsonl/lib/index.js:2589`, `:2633`，
  注释 `:2567` "sizeBytes carries the physical artifact size"）。
- 因此**与内核语义一致的口径 = `stat(id).sizeBytes`**，它**不包含**：`session.lock`、同目录被保留的历史世代文件、
  `session_projcache` 记录、附件对象、请求态图片缓存。
- 反过来，`du` 出来的目录大小会**大于** `sizeBytes`（历史世代共存，`README.md:73`），两者不是一个口径，
  界面上必须写清"日志大小"还是"磁盘占用"。
- `ctx.sessionQuery.listSessions()` **不返回** `sizeBytes`（`asar:/dsh/node_modules/@deepseek-ai/dsh-session-query/README.md:34`
  的方法表只有 availability flags / formatStatus；实现里搜不到 `sizeBytes`）→ 想显示体积，要么逐会话 `stat`
  （有 N 次 I/O），要么自己 `fs.stat` 日志文件。

### 2.3 消息级操作：内核到底有什么

**没有的东西（全内核字符串扫描，`test/kernel.mjs:142` 的 `scanAsar`，两台内核一致）：**

| 符号 | 命中 | 说明 |
|---|---|---|
| `deleteMessage` / `removeMessage` / `editMessage` | 0（仅 devtools inspector 的 `removeMessage` 字样） | 无消息级删除/编辑 API |
| `truncateHistory` / `truncateSurface` / `rollbackTo` / `sessionDelete` | 0 | 无截断/回滚 API |
| `rewind` | 仅 echarts / `dsh-web-frontend` / regexpp | 与会话无关的前端历史栈 |

**seam 层面也没有：** `Nothing deletes session files — logs accumulate under root until removed externally; the seam
has no deletion API.`（`asar:/dsh/node_modules/@deepseek-ai/dsh-session-persistence-jsonl/README.md:167`）
handle 只有 `read` / `append` / `flush` / `close`，且 `Committed events are never rewritten.`（同上 `:49`, `:77`）。

**唯一存在的"表面变更"是 compaction 家族，且全是 append-only：**

| 能力 | 签名 / 位置 | 语义 |
|---|---|---|
| 抽象契约 | `compactIfNeeded` / `compactNow` / `compactRegion`（`asar:/dsh/node_modules/@deepseek-ai/dsh-compaction/README.md:78`） | `ctx.compaction` 服务 |
| 立即压缩 | `compactNow(agent, signal, sourceCommandId)`（`asar:/dsh/node_modules/@deepseek-ai/dsh-compaction-basic/lib/index.js:985`） | 空闲会话的单次压缩，`null` = 无可压缩的安全区间 |
| 指定区间 | `compactRegion(start, end, agent, signal)`（同上 `:971`） | `start/end` 是 **surface node seq**，闭区间 |
| 自动触发 | `pressure` / `context-overflow`（同上 `:841`, `:872`, `:914`） | turn 中被自动调用 |
| `/compact` 命令 | `compactNow(invocation.agent, invocation.signal, invocation.commandId)`（`asar:/dsh/node_modules/@deepseek-ai/dsh-command-compact/lib/index.js:55`） | 人工入口，**不接受范围参数**（`.../dsh-compaction/README.md:173`） |
| 边界校验 | `toolPairingBalancedBefore/After(session, seq)`（`.../dsh-compaction/README.md:91`） | 切点不能劈开 tool-call/result 配对 |

**关键语义：compaction 不删字节。** 它把被选区间替换成一条 `user/message`，该消息带
`surfaceOp: { op: 'replace', startSeq, endSeq }`（`.../dsh-compaction/README.md:142`），"The shadowed content stays
in the session log"（同上 `:12`），"the shadowed events stay in the raw log, so replay is deterministic"（同上 `:97`）。
同一个模式还有两个后端：tool-result-pruner 把超长 tool result 换成 head+marker+tail，**原始结果仍在日志里**
（`asar:/dsh/node_modules/@deepseek-ai/dsh-compaction-tool-result-pruner/README.md:12`, `:77`；默认阈值
`thresholdChars: 8192 / headChars: 4096 / tailChars: 1024`，`dsh-base/cordis.patch.yml:426-430`）；
image-offload 把旧图片"永久"替换成占位文本（`.../dsh-compaction-image-offload/README.md:12`, `:80`），
做法也只是**追加一条 `image/offload` 事件**，消息事件与 surface node 身份不变（同上 `:38`）。

**Remote（客户端可调）到不了这里：** 会话控制器的 Client Remote 命名空间只有 `session` / `skills` /
`fileReferences`（`asar:/dsh/node_modules/@deepseek-ai/dsh-api-session-controller/README.md:13`），
没有任何 compaction/删除端点。唯一的"编辑/删除"是**未发送的 inbox 队列**：
`agent.inbox.replace(itemId, …)` / `agent.inbox.remove(itemId)`（`.../dsh-api-session-controller/lib/index.js:1035-1045`），
对象是 `inbox.nextTurn` / `inbox.nextStep` 里的挂起消息，不是已提交的会话事件。
`dsh-session-query-sqlite` 里那个 `_deleteSession(source, id)` 只维护 SQLite 索引行
（`asar:/dsh/node_modules/@deepseek-ai/dsh-session-query-sqlite/lib/index.js:760`），
而 base 组合给它的配置是 `path: ':memory:'` + `openAt: never`（`dsh-base/cordis.patch.yml:158-161`），
本机磁盘上也确实没有任何 `*.sqlite`/`*.db` → 本 profile 默认没有可清的持久索引。

### 2.4 附件：存哪、怎么引用、单独清理会怎样

- **事件不存字节**：`Durable session events exclude browser paths, provider URLs, local storage paths, and base64.`
  （`asar:/dsh/node_modules/@deepseek-ai/dsh-attachment/README.md:12`）；图片块带 `ImageAttachmentRef`（`:69`），
  文件块带 `FileAttachmentRef`（`:71`），内容寻址、`sha256` 去重（`.../dsh-attachment-local/README.md:84`）。
- **视频/音频没有专门处理**：`audio and video have no dedicated handling`（`asar:/dsh/node_modules/@deepseek-ai/dsh-attachment/README.md:12`, `:118`）；
  视频会被当成普通文件**按字节原样**存进 `file-objects/`，模型通过只读宿主路径按需读取，不进图片的规范化/请求版本管线
  （同上 `:71`）；audio/video 的专用生命周期仍在 Future 未决（`:134-136`）。所以"清视频"在本项目里等于"清任意文件对象"。
- **读回时校验**：`the stored bytes are checked against what was recorded, so a missing, corrupted, or swapped image
  surfaces as an error rather than wrong bytes`（`.../dsh-attachment/README.md:48`）；文件流也会校验 digest 与字节数
  （`.../dsh-attachment-local/README.md:90`）。
- **删了会让会话读不出来**：`On a later read, an image that was deleted or corrupted on disk fails with a clear error.`
  （`.../dsh-attachment-local/README.md:63`）；`Later, a history read can fail if the stored image was deleted or
  corrupted on disk.`（`.../dsh-attachment/README.md:52`）。
- **为什么不能按会话清**：对象不可变且**被 resume / fork 的会话共享**，所以引用感知 GC 被推迟
  （`.../dsh-attachment/README.md:67`；Future 章节 `:130-132`）；后端结论是同一条：
  `Retention and garbage collection are deferred because resumed and forked sessions may share immutable objects`
  （`.../dsh-attachment-local/README.md:150`），且 `Images are kept forever … nothing collects unreferenced objects`（`:135`）。
- **可以安全清的只有请求态缓存**：`cache/attachments/request-images/` 是派生缓存，
  `Clearing this cache between requests preserves durable attachments, and later reads regenerate the variants.`
  （`.../dsh-attachment-local/README.md:88`）。

### 2.5 官方 GUI 的"上下文/压缩"入口调的是什么

- GUI bundle `asar:/dsh/node_modules/@deepseek-ai/dsh-web-frontend/dist/assets/index-CN7NIWNw.js`
  （191 行 / 939,867 bytes，minified，按字符偏移标注）全文 `compact` 命中**全是 UI 语义**：
  CSS 模块类 `_compact_ri079_6`（@497934）、`_compactList_4ub78_133`（@498323）、markdown `variant="compact"`（@848409）、
  图标 `IconCompactOutlineMedium`（@860858）、`copyCompactJson`（@793742）。
  **没有** compaction 按钮、没有相关 remote 调用 → GUI 侧没有独立的"压缩"入口。
- 真正的人工入口是 slash command：`command-compact` 挂 `/compact`，落到
  `ctx.compaction.compactNow(...)`（`asar:/dsh/node_modules/@deepseek-ai/dsh-command-compact/lib/index.js:55`；
  组合行 `dsh-base/cordis.patch.yml:351-357`），自动压缩则由 `compaction-basic` 在压力/溢出时触发。
- 结论：主 bundle 里**没有**任何主动压缩入口（本次只核对了 `dsh-web-frontend` 主 bundle，未穷尽
  `dsh-desktop-client-ui` 等包）；人工压缩只能走 `/compact` 命令；而无论走哪条路，落盘日志都只增不减（见 2.3）。

### 2.6 已装插件 billion-context 做了什么、能不能复用

- 本机 profile 已装 `billion-context@0.1.201`（`~/.dsh/profiles/desktop/node_modules/billion-context/package.json`），
  入口 `dist/agent/dsh-native.js`：`name = "bili-native"`，`inject = ["tools","commands","agents"]`。
- 它是**模型通道代理**，不是会话存储插件：拦截 native fetch，把模型请求路由到本地 proxy（`/__bili`、
  `webServer.register({kind:'prefix', path:'/__bili'})`），在**请求侧**改写/压缩（`installNativeFetchIntercept`），
  并注册命令 `acp` / `acp-cache`（`ctx.commands.register({name:"acp",…})`）。
- 它**主动关掉内核原生自动压缩**：bundle patch 把 `compaction-basic` 行设成 `config.auto: false`，
  并把自研策略 `biliBasicCompactionPolicy` 注入 `preset-standard/ptc/minimal/cordis`
  （`~/.dsh/profiles/desktop/node_modules/billion-context/dsh.bundle.patch.yml`）。
- 复用的可能：**压缩能力本身不可复用**（它不碰会话日志，也不提供可调用的宿主服务）。
  可借鉴的只有两点产品思路：① 请求侧压缩与落盘体积是两件事；② 若我们要避免压缩事件把日志吹大，
  可以照它的做法关掉内核 auto compaction（配置层，不属于本插件职责）。

---

## 三、路线（按破坏性从低到高）

**R0（只读，推荐）— 体积展示与诊断。**
用 `ctx.sessionPersistence.stat(id).sizeBytes` 作为"日志大小"（`.../dsh-session-persistence/README.md:42`;
`.../dsh-session-persistence-jsonl/lib/index.js:2589`），另用 `fs.stat` 汇总目录实际占用并在文案上与前者区分。
不改任何文件，无风险。

**R1（低风险，可回收）— 清可再生缓存。**
① `storages/session_projcache/sessions/<id>.json`：日志权威、缓存落后，坏/旧记录按 absent 处理，
下次 checkpoint 自愈（`.../dsh-session-projection-cache/README.md:12`, `:65`, `:85`；无淘汰接口见 `:127`）。
② `cache/attachments/request-images/`：README 明说可清且会自动重建（`.../dsh-attachment-local/README.md:88`）。
两项都不影响会话可读性；代价只是下次冷折叠/首次请求变慢。

**R2（中风险）— 用 token 压缩代替字节压缩。**
宿主半注入 `ctx.compaction`，对目标会话调 `compactNow(agent, signal, sourceCommandId)`（`:985`）或
`compactRegion(start, end, agent, signal)`（`:971`），前提是会话**空闲**且存在 tool-pair 平衡的安全区间
（`:554-557`）。效果是省 token、不改磁盘体积（`:142`），且会**让 provider 前缀缓存从第一处被遮蔽的 token 失效**
（`.../dsh-compaction/README.md:150`）。可用 `/compact` 等价替代，避免自己拿 agent 引用。

**R3（高风险但语义清晰）— 整会话物理删除。**
现状实现：`sessionPersistence.locate({id,cwd})` 拿目录（`.../dsh-session-persistence-jsonl/lib/index.js:2450`；
插件侧 `index.js:755-766`（`locate` 调用在 `:759`））→ 校验 `basename(directory) === header.id` → `rm -rf`（`index.js:730`, `:734`），
再清 `workspaceRegistry` 台账（`index.js:794-802`）。内核无删除 API（`README.md:167`），
所以这就是"外部删除"本身；**不可逆**。

**R4（不建议）— 改写日志文件瘦身。**
理论上可行、工程上不安全：帧是独立校验和边界（`README.md:111`），删中间字节必然破坏后一帧；
整文件重编码会改 `revision`（device/inode/size/nanoseconds，`README.md:107`），
使投影缓存、SQLite 索引、其他进程的读句柄全部失效，且与
`Committed events are never rewritten`（`:77`）和单写者锁语义（`:168`）直接冲突。若一定要做，
只能在**会话无 live 写者**时整文件重写 + 目录级原子替换，并接受历史世代链断裂。

**R5（不建议）— 附件清理。**
没有引用模型（`.../dsh-attachment/README.md:130-132`），对象跨会话去重共享（`:67`；`-local:84`），
删错即让**别的会话**读失败（`:52`；`-local:63`），且不可逆。要做只能自建"扫全部会话日志里的
`ImageAttachmentRef`/`FileAttachmentRef`"的引用扫描，成本高、且仍有 fork 分支与历史世代的漏网风险。

---

## 四、风险

### 4.1 破坏性与不可逆

- **删除会话目录不可逆**：内核没有事务、没有回收站语义；`~/.dsh/.archive-trash/` 存在但为空且**没有任何内核包引用它**
  （`scanAsar` 未命中相关符号），不能当作安全网。
- **压缩不是删除**：compaction / pruner / image-offload 都只追加事件，日志**变大**；image-offload 的选择
  "never return automatically"（`.../dsh-compaction-image-offload/README.md:94`）——即模型再也看不到原图，
  只能靠占位文本里的只读路径去找。这是**语义上不可逆**的，即使字节都还在。
- **附件删除既不安全也不可逆**：见 2.4；跨会话共享是核心风险。
- **删 `session.lock` 会放弃互斥**：POSIX 上 `removing the lock file forfeits that exclusion`
  （`.../dsh-session-persistence-jsonl/README.md:168`），两进程同时写同一会话会损坏日志。

### 4.2 并发与锁

写入前必须确认该会话**没有活跃写句柄**（`create`/`open('write')` 的 in-process claim，
`.../dsh-session-persistence/README.md:53`），并尊重 `session.lock` 的 `flock(2)`（`:168`）。
插件当前只做"目录删除"，不碰日志内容，天然规避了这部分；任何 R4/R5 级改动都要重新证明这一点。

### 4.3 证据可移植性

两台内核并存（`DeepSeek Harness.app` = 0.2.1-rc.2、`DSH Desktop.app` = 0.2.0-rc.2），
同一份 README 行号不同（例：`locate()` `:2416` vs `:2450`）。
本文所有 `asar:` 行号只在 **0.2.1-rc.2** 上成立；跨内核复核请用 `test/kernel.mjs:124` 的 `installedKernels()`
分别取 asar 路径，不要复用行号。

---

## 五、未知项（未验证 / 待证）

1. `~/.dsh/.archive-trash/` 由谁创建、语义是什么（全 asar 无引用）——若是某插件的回收站，删除流程可以接进去。
2. 投影缓存记录被删后，GUI 列表的具体表现（预期冷 refold，未在真 GUI 上实测）。
3. 附件对象的引用归属无法枚举：没有引用计数、没有 lineage 表，"孤儿对象"只有靠全量扫描才可能判定（且仍需处理 fork/历史世代）。
4. 若 profile 覆盖 `session-query-sqlite` 的 `openAt` 为持久库（base 层是 `:memory:`/`never`），删除会话目录后索引是否会残留脏行——需在启用内容搜索的 profile 上再验。
5. 历史世代文件的处置边界：删除**非最高**世代是否绝对安全（reader 只选最高世代，`README.md:87`），
   还是会被迁移/指纹逻辑（`:107`）读到——需要在测试副本上验证，不建议在生产 profile 上试。
6. `/compact` 之外是否存在 GUI 层（`dsh-desktop-client-ui` / web-app 包）的上下文用量面板入口，本次只核对了 `dsh-web-frontend` 主 bundle。
