# 离线验证（不需要重启应用）

宿主半边只有应用启动时才会被加载，客户端嵌入的 bundle 也只能在浏览器里被物化 —— 所以这四份测试用替身与真包把两边都真跑一遍，
把「改完重启才发现写错」的风险提前拦掉。**它们不能替代 GUI 目视验收**，只保证逻辑与契约层面没有明显错误。

```bash
cd 01_Projects/dsh-session-menu

# 宿主半边：投影折叠 + 永久删除 / 批量删除 + 打开方式的路径边界与应用清单 + 导出写盘与路径校验
# + 重新链接（搬目录 / 改写头帧 / 刷索引 / 挂账 / 缓存 identity）
# + 0.4 项目权限迁移、原生删除与写入释放、按 ID 归类与跨项目转移、未分组会话的宿主目录 + 创建项目冲突与回滚（86 项）
node --import ./test/register.mjs test/host.test.mjs

# 客户端半边：插槽、会话菜单、删除后的视图与批量上限、悬浮卡、设置、项目创建与编辑、跨项目移动、全局新会话（74 项）
node test/client.test.mjs

# 真协议：用真 cordis + 真 @deepseek-ai/dsh-typert-protocol 启动宿主半并验证服务与 Remote 端点（8 项，缺包时自动跳过）
python3 test/extract-asar-pkgs.py            # 只需在临时目录被清理、或内核更新后重建（快照落在系统临时目录，见下）
node test/real-protocol.test.mjs             # 快照内核与当前内核不一致时直接失败，不会拿旧包跑出绿的

# 内核兼容：清单里的 dsh 要求 + 客户端插槽 / 原语（本机 0.4.0-rc.1 为 42 项；改 peerDependencies 或升级 DSH 后必跑）
node test/compat.test.mjs

# 额外检查项目目录授权边界（11 项）
node --import ./test/register.mjs --test test/project-access.test.mjs
```

## 在 Windows 上跑

命令与 macOS 完全一样，差别只在「内核装在哪、快照放哪」这两处路径（2026-10-27 在 Windows 11 + 官方版 0.2.1-rc.3 上跑通）：

- **找内核**：`test/kernel.mjs` 按 `process.platform` 分支。macOS 照旧扫 `/Applications/*.app`（用 `Info.plist` 的 bundle id 过滤）；
  Windows 扫 `%LOCALAPPDATA%\Programs`、`%PROGRAMFILES%`、`%PROGRAMFILES(X86)%` 下的 `*\resources\app.asar` ——
  这条路径没有 `Info.plist`，改用 asar 里内核包名（`dsh/package.json` 的 `name`）识别 DSH 构建。想指到测试副本：
  `$env:DSH_APP_ROOT = <安装根目录>` 或 `$env:DSH_ASAR = <...\resources\app.asar>`。
- **解快照**：默认从上面找到的 asar 读，解到系统临时目录（`tempfile.gettempdir()`），Windows 上通常是
  `%TEMP%\dsm-real\node_modules`；跟 macOS 一样放在系统临时目录，被清理掉或内核更新后重跑一次即可。
  `--asar` / `--out` 可覆盖，真协议测试可用 `DSH_TYPERT_PKGS` 指到别处。
- **真协议**：Windows 上 `node_modules` 用目录 junction（`fs.symlink(target, path, "junction")`），不需要管理员权限或开发者模式；
  macOS 仍是普通目录软链。
- **时间**：Windows 内核的 asar 是 182 MB / 约 1 万个 JS 文件，`compat.test.mjs` 要扫两遍符号，给几分钟，不是卡死。
  这台机器只有一个内核（官方版），所以内核那几项只核一个版本；macOS 上有几个就核几个。

```powershell
# Windows（PowerShell；node / python 用 PATH 里的或写成绝对路径）
node test\compat.test.mjs
python test\extract-asar-pkgs.py
node test\real-protocol.test.mjs
```

| 文件 | 作用 |
| --- | --- |
| `host.test.mjs` | 直接 import `../index.js`（真实文件，非副本），用替身 ctx 驱动投影与 `deleteSession` |
| `stub-typert-protocol.mjs` | `@deepseek-ai/dsh-typert-protocol` 的替身（只补 `TypertRemoteService` 的绑定语义） |
| `loader.mjs` + `register.mjs` | 解析钩子：让 `index.js` 里那句 peer import 指向替身，其余走 Node 原生解析 |
| `client.test.mjs` | 打桩 `window.__ModuleLoader__` / `require` / `document`，加载真实 `../client.js` 并渲染每个座位 |
| `extract-asar-pkgs.py` | 从 `app.asar` 解出真包到系统临时目录下的 `dsm-real/node_modules`，两个自有依赖（`@deepseek-ai/cosmokit`、`@standard-schema/spec`）也从同一个 asar 解出，不再软链 profile；同时写出内核版本戳 `kernel.json` |
| `real-protocol.test.mjs` | 把 `index.js` 复制到临时目录后用**真 cordis + 真协议**启动，验证手写的 Remote 标记真被认成端点 |
| `kernel.mjs` | 找本机的 DSH 内核、从 `app.asar` 读内核版本、在 asar 里扫字符串（compat 与真协议共用） |
| `compat.test.mjs` | 把 `package.json` 里的内核要求喂给本机每个内核版本（含未来的 patch/minor/major），并确认 `client.js` 用到的每个插槽名与 primitives 导出在新内核里还在 |

## 内核兼容自检为什么值得单开一套

内核激活插件时会用 `semver.satisfies(内核版本, range, { includePrerelease: true })` 逐条核对 `engines.dsh` 或
`@deepseek-ai/dsh*` 的 peer，任何一条不满足就往 profile 写 `disabled: true` —— 插件直接消失，且只有重启才看得到。
0.1.0 的精确值 `0.2.0-rc.2` 就是这么在内核升到 `0.2.1-rc.2` 时被禁用的。

还有**第二个匹配器**：npm 装包时用默认规则（不带 `includePrerelease`），预发布版本只有范围里出现**同一个 x.y.z** 的比较符时才认。
只写 `>=0.2.0-rc.2` 时，对着已经装好的 `0.2.1-rc.2` 会直接 `npm error code ERESOLVE`（已实测复现，退出码 1）。
所以 `package.json` 里把每个预发布分支各开一段，两条检查都跑：内核那条保「不被禁用」，npm 那条保「装得上」。

`compat.test.mjs` 因此同时管两头：**当前装着的内核**（本机有官方版和社区版两个，版本还不一样）必须都被接受，
**下一个 patch / minor / major** 也必须被接受 —— 后者才是「下次内核更新会不会又炸」的答案。
内核版本不是从 `Info.plist` 的 `CFBundleShortVersionString` 读的（社区版那是 `0.12.0`，跟内核版本无关），
而是按内核自己的做法从 `app.asar` 里的启动包 `package.json` 读 `version`。
想拿别的内核版本试：`DSH_VERSION=0.3.0 node test/compat.test.mjs`（`0.3.1-rc.1` 这种新分支的预发布版本会故意跑红，提醒去补一段范围）。

## 内核更新后插件报错的三条路径

版本范围只挡得住第一条，三条都各有测试兜住：

| 路径 | 表现 | 谁挡 |
| --- | --- | --- |
| 清单范围匹配不上新内核 | 插件被写 `disabled: true`，界面显示「异常」，重启才发现 | `compat.test.mjs` 的版本检查 |
| 我们依赖的客户端符号被改名/删掉 | 菜单少一块，或渲染时抛错 | `compat.test.mjs` 从 `client.js` 里现取插槽名与 `primitives.*`，逐个回内核里找 |
| 协议包被改名或改形状 | 宿主半加载失败 | `real-protocol.test.mjs`（版本戳保证它跑的不是旧快照） |

插槽名与 primitives 名字是**用正则从 `client.js` 现取的**，不是写死的清单：改代码时自检跟着变，不用同步。
官方版内核根本不发货 `@deepseek-ai/dsh-client-ui-primitives` 这个包（seed 表由客户端 bundle 解析），
所以原语是在 `@deepseek-ai/dsh-client-ui-*` 这一层里找的 —— 它证明的是「内核的客户端 UI 层还有人用这个名字」，
不是「导出列表签名没变」，够挡住改名和删除，挡不住语义变化。

## 真协议验证为什么值得单开一套

手写 Remote 标记（`Object.defineProperty(prototype, "@deepseek-ai/dsh-typert-protocol/remote-methods", …)`）绕开了装饰器语法，
替身测试只能证明「按我读到的规则写是对的」。这一套把真包解出来实跑，证明的是：真 cordis 能启动这个服务、
`typertRemote` 绑定满足网关 `readBinding` 的四条判据、`remoteMethods()` 真能读出手写的标记 —— 也就是重启后
`ctx.get("remote.sessionMenu").deleteSession(id)` 这条路真的能通。真包目录不存在时它打印一行跳过并返回 0，不影响 CI/日常。

## 覆盖到的行为

**宿主半边**：状态投影、Remote 端点与业务错误、单删/批删及写锁保护、项目目录权限和归属调整。两平台的默认清单与启动分支都用替身断言：macOS 的 `open -a` / `open -R`，Windows 的 UNC PowerShell 固定脚本与单次目录环境、Explorer 的原样参数和 exit 1 交接，以及 Windows 子进程环境不污染宿主。这些测试不实际打开系统窗口。

**客户端半边**：注册与插槽、双语键、复制工作目录、悬浮卡、设置、项目创建/编辑和移动、全局新会话、删除确认及部分失败。用两种宿主平台分别检验 Finder 与资源管理器用词；插件的「其他应用打开」呈现本插件的宿主清单，Windows 的 `explorer.exe` 本地化不会影响 macOS 的 `Explorer.app`。

二级菜单与悬浮卡的测试细节：替身 React 不提交 DOM，所以渲染之后会手工把元素树上的 `ref.current` 填成假节点（`getBoundingClientRect` 返回固定矩形），等价于真实 React 的提交阶段；`openSubmenu()` 先渲染外层菜单项组件、再 `renderComponent(outer.type, outer.props)` 往下渲染一层 —— 因为替身不会递归渲染子组件；点二级项则直接调用面板项 `MenuItemButton` 替身收到的 `onSelect`。

## 两个坑（写测试时踩到，改代码时别再踩）

1. 打桩的 `useEffect` **不能立刻执行清理函数** —— 组件里的 `alive` 标志会被置假，异步取回的应用列表被丢弃，测试会误报「列表为空」。
2. 嵌套组件（弹窗里的确认表单）必须走同一套 hooks 运行时（`renderComponent(host.type, host.props)`），否则 `useState` 拿不到当前组件，直接抛 `Invalid value used as weak map key`。
