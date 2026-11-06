# GUI 验证：会话菜单的「打开方式」

本目录用**真实浏览器**驱动 DSH Web UI，取「打开方式」这一行的渲染证据 —— 它是不是灰的、点开有没有条目。
`docs/WINDOWS.md` 说得很清楚：Windows 上灰掉的原因是**清单为空**，不是 CSS。这条结论在离线测试里只能验到
「宿主返回了什么」，验不到「菜单里那一行到底渲染成什么样」，所以留了这一份 GUI 脚本，用来做改前 / 改后的对照。

不装任何依赖：只用 Node 22+ 内置的全局 `fetch` 与 `WebSocket` 直连 Chrome DevTools Protocol。

## 前置条件

- 一个跑起来的 DSH Web 实例（URL 带 token）。**不要**拿桌面版当靶子：脚本会右键/点开会话行、可能顺手关掉首屏提示，
  用隔离 `DSH_HOME` 起的独立实例最干净（重启、换插件都不影响用户正在用的应用）。
- Google Chrome（默认 `C:\Program Files\Google\Chrome\Application\chrome.exe`，可用 `--chrome` 或 `DSH_VERIFY_CHROME` 覆盖）。
- 本机 Node：`C:\Users\pande\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`
  （v24，自带 `fetch` / `WebSocket`；**不要**用 `npm install` / `npx`）。

## 用法

```powershell
$node = "C:\Users\pande\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
$repo = "\\192.168.5.94\leon\Z_AI_WorkSpace\01_Projects\dsh-session-menu"
$url  = "http://127.0.0.1:6817/?token=<token>"

# 改前：期望「打开方式」是灰的、没有条目
& $node "$repo\test\gui\verify-open-with.mjs" $url --label before --expect disabled

# 改后：换新端口/新 token 再跑一次，期望可展开并列出本机应用
& $node "$repo\test\gui\verify-open-with.mjs" $url --label after --expect enabled
```

每次都会新起一个无头 Chrome（`--headless=new`、独立 `--user-data-dir` 在 `%TEMP%` 下、自动挑空闲调试端口），
跑完只 `taskkill` **自己那棵** Chrome 进程树并删掉临时 profile，不碰机器上其它 Chrome / DSH 进程。

## 参数

| 参数 | 说明 |
| --- | --- |
| `<url>` | 必填，DSH Web UI 地址（带 token） |
| `--label <名字>` | 产物前缀，默认 `before` → `before-menu.png` / `before-submenu.png` |
| `--expect <enabled\|disabled>` | 断言「打开方式」的 `disabled` 状态，不符时退出码 2；不传则只看观测结果 |
| `--target <文本>` | 要看哪一行，默认 `打开方式`（中英都认）。拿 `导出会话` 跑可单独验证「已启用 + 二级菜单」这条代码路径 |
| `--out-dir <目录>` | 截图目录，默认 `test/gui/artifacts` |
| `--chrome <路径>` | Chrome 可执行文件 |
| `--port <端口>` | 固定调试端口（默认自动挑空闲端口） |
| `--debug-endpoint <url>` | 复用已开的调试端点（`http://127.0.0.1:<port>`），不新起 Chrome |
| `--timeout <毫秒>` | 等侧边栏会话行的预算，默认 60000 |
| `--click-entry <n>` | 点开二级菜单后**真点**第 n 个（1 起算）条目，并记录 UI 反应（会真的在本机起应用，只在无害目标上用） |
| `--launch-shot <文件名>` | 启动探针的截图文件名，默认 `<label>-launch.png` |
| `--post-click-wait <毫秒>` | 点击后盯「打开失败」提示的时长，默认 4000 |
| `--keep-profile` | 保留临时 Chrome profile，排错用 |

## 输出

stdout 只有一段 JSON（进度行都走 stderr，方便管道解析）：

```jsonc
{
  "openMethod": "row-ellipsis-button",       // 哪种方式真的把菜单打开了
  "attempts": [ ... ],                        // 依次试过 input-right-click / dom-contextmenu / row-ellipsis-button
  "menuItems": [ { "label": "置顶会话", "disabled": false, ... }, ... ],
  "openWith": {
    "label": "打开方式",
    "disabled": true,                         // ← 改前/改后的核心字段
    "ariaDisabled": null,
    "ariaHasPopup": "menu",
    "ariaExpanded": "false",                  // 读菜单那一刻的值（此时还没 hover）
    "ariaExpandedAfterOpen": "true",         // 悬停展开二级面板后的值
    "className": "dsm-menu-row",
    "opacity": "0.4",                         // 置灰的视觉表现
    "cursor": "not-allowed",
    "grayed": true,
    "submenuOpenedBy": null,                  // hover / click；灰的时候是 null
    "entries": [                              // 二级菜单条目（改后应有本机应用）
      {
        "label": "用 文件资源管理器 打开",
        "disabled": false,
        "className": "_item_4ub78_90",        // 原语 MenuItemButton 的哈希 class，别按它选
        "icon": { "appIcon": true, "tag": "img", "srcKind": "data-url" }  // 宿主抽出图标时是 <img class="dsm-app-icon">
      }
    ]
  },
  "screenshots": { "menu": "...\\before-menu.png", "submenu": null },
  "launch": {                                 // 只有传了 --click-entry 才有
    "launchedEntry": "用 文件资源管理器 打开",
    "index": 1,
    "errorToast": null,                       // 出现失败提示时是完整文案，例如 "打开失败：…"
    "errorToastClass": null,
    "errorToastSeenAtMs": null,
    "menuClosed": true,
    "remainingMenus": 0,
    "screenshot": "...\\after-launch-explorer.png",
    "visibleToasts": [],
    "dialogs": []
  },
  "observed": true,
  "expect": "disabled",
  "expectMatched": true,
  "diagnostics": null,                        // 失败时才有：页面 title / bodyText / 是否 ERR_CONNECTION_REFUSED
  "error": null
}
```

退出码：`0` = 观测到了「打开方式」这一行（传了 `--expect` 还要状态相符）；`1` = 页面 / 菜单 / 行都没拿到（附失败截图与 `diagnostics`）；`2` = 观测到了但 `--expect` 不符。

## 启动探针（`--click-entry <n>`）

前面几步只证明「菜单里列出了应用」；`--click-entry` 再往前一步 —— **真的点下去**，看宿主有没有把活干成。
它证明的是另外两件事：会话的 UNC 工作目录能过宿主的路径校验，以及应用是从**宿主进程**上起来的（不是顶替实现的假动作）。

```powershell
# 只点「用 文件资源管理器 打开」（第 1 条）：在用户桌面开一个资源管理器窗口，无害
& $node "$repo\test\gui\verify-open-with.mjs" $url --label after --expect enabled `
    --click-entry 1 --launch-shot after-launch-explorer.png
```

- 点完条目菜单会自己关掉（插件先 `closePanel` / `closeMenu` 再执行动作），脚本会报 `menuClosed`。
- 失败提示「打开失败：…」（宿主拒绝路径 / 启动失败）是 Toast，**会自动消失**，所以脚本在这 4 秒里每 250 ms 轮询一次，
  记下**第一次**出现的文案（`errorToast` / `errorToastSeenAtMs`），而不是等到截图那一刻才找。
- 同时也会扫 `role="dialog"`，万一失败是以对话框出现的，`dialogs[].text` 里能拿到全文。
- ⚠️ 这个开关会**真的启动本机应用**。只对无害目标用（文件资源管理器最合适）；**不要**用它点编辑器 / 终端 / Trae ——
  那会在用户桌面上开出真实的编辑器和控制台窗口。

## 实测的 CDP 坑（Windows，DSH 0.2.1-rc.3）

1. **这个内核压根没有 `contextmenu` 处理器。** `client.js` 的菜单行是通过插槽 `sidebar.workspaces.session.menu.item`
   塞进内核的「…」菜单的，而内核 `@deepseek-ai/dsh-client-ui-workspace` 的会话行只绑了
   `onClick / onPointerEnter / onPointerLeave / onDragOver / onDrop` —— 既没有 `onContextMenu`，也没有别处的右键入口。
   实测：`Input.dispatchMouseEvent` 右键（mousePressed/mouseReleased，button `right`）与 DOM
   `new MouseEvent("contextmenu", {bubbles:true, composed:true, ...})` **都不会**弹菜单。
   真正的入口是会话行 hover 后出现的「…」按钮（`aria-label` 形如 `会话"未命名"的操作`）。
2. **「…」按钮默认 `display:none`。** CSS 只在 `.sessionRow:hover` 或 `.sessionRow.menuOpen` 时把它显示出来，
   其 `getBoundingClientRect()` 在 hover 前是 `0×0`。所以必须先用 `Input.dispatchMouseEvent` 的 `mouseMoved`
   把指针移到行上（真的 hover，不能用 DOM 伪造），再量坐标、再点。
3. **先等会话行渲染。** 轮询 `[role="treeitem"][data-row-key^="session:"]`，不要按 `role="treeitem"` 一网打尽 ——
   工作区行（`workspace:` 前缀）也是 treeitem。
4. **空白会话行可能没有「…」。** `新会话` 这种空会话行只有图标 + 标题，选行时优先挑标题不是「新会话」的行。
5. **首屏「预览版说明」是全屏遮罩**（`role="presentation"`、`z-index:1000`），会吞掉 Input 事件；脚本会先点「继续」。
6. **菜单是 portal 到 `body` 的 `[role="menu"]`**；插件自绘的二级面板是 `.dsm-submenu`（`position:fixed` +
   透明桥接条，避免父菜单 `closeOnPointerLeave` 把它关掉）。二级条目是原语 `MenuItemButton`，class 是
   CSS Module 哈希（`_item_xxxx_90`），**不能按 class 选**，只能按 `role="menuitem"` + 文本。
   「打开方式」这一行则是插件手绘的 `button.dsm-menu-row`，真相看它的 `disabled` 属性。
7. **置灰是 `disabled` 造成的**：`opacity: .4` + `cursor: not-allowed` 来自 `.dsm-menu-row:disabled` 的 CSS。
   脚本同时报 `disabled` / `opacity` / `aria-expanded`，避免把「CSS 变灰」误判成「逻辑禁用」。

## 判读

- **改前（期望）**：`openWith.disabled === true`、`openWith.entries === []`、`screenshots.submenu === null`，
  截图里「打开方式」比相邻行淡、带灰色箭头、点了没反应。
- **改后（期望）**：`openWith.disabled === false`、`openWith.entries` 里是本机真实应用（编辑器 / 文件资源管理器 /
  终端等），`screenshots.submenu` 有图；`entries` 里的名字应与 `docs/WINDOWS.md` 3.1 的应用清单对得上。
- 如果改后仍然 `disabled: true` 但 `menuItems` 齐全：先分清楚是**宿主半没重启**（`index.js` / `package.json` 只在启动时加载）
  还是**清单探测没命中**（看 `entries`，以及 `test/host.test.mjs` 的探测断言）。
- **刚重启的宿主是冷的**：重启后第一次枚举应用要等宿主把清单算出来（Windows 上还要跑一次 PowerShell 抽图标），
  这一小段时间里行仍是灰的 —— 脚本会轮询 6 秒，但服务端刚起来的那一次仍可能碰上。实测过一次：重启后 27 秒
  内跑第一次还是 `disabled: true`，第二次（约 15 秒后）就正常了。
  **看到灰先别改代码**：空结果不入缓存（`loadApplications` 在 `merged.length === 0` 时删缓存，`loadDeveloperApplications`
  每次真调 Remote），但 `useApplications` 只在组件挂载时请求一次 —— 所以**关掉菜单再打开一次**（或刷新页面）就会重新请求，
  不用等 10 分钟缓存过期。本脚本每次都是全新页面，本来就等于一次新请求；同一个页面里连续跑两次才需要重开菜单。

## 已有的对照产物

| 文件 | 含义 |
| --- | --- |
| `artifacts/before-menu.png` | 改前：`打开方式` 整行置灰（opacity .4）、点不开，`entries` 为空 |
| `artifacts/after-menu.png` | 改后：`打开方式` 恢复正常字色、可聚焦 |
| `artifacts/after-launch-explorer.png` | 改后：点「用 文件资源管理器 打开」之后 4 秒（菜单已关、无失败提示） |
| `artifacts/after-submenu.png` | 改后：二级面板展开，5 个本机应用 + 各自的 32×32 图标 |

## 项目菜单（2026-11-03，手工验收）

菜单项与编辑弹窗这一轮没有留下自动化脚本：临时 web 实例（`dsh web --port 6823` 指向一份 `DSH_HOME` 副本）里，
headless Chrome 的合成鼠标事件点不中「hover 才出现」的 ⋯；用真实浏览器（Magpie）点同一份实例一次就通。
所以证据是人工跑的截图：

- `artifacts/project-menu-menu.jpg`：六项菜单（置顶 / 编辑项目… / 在访达中显示 / 全部标为已读 / 全部归档… / 移除项目…）
- `artifacts/project-menu-edit.jpg`：编辑项目弹窗（项目名称、主文件夹 + 主要徽标、添加文件夹、说明、取消 / 保存）
- `artifacts/project-menu-pinned.jpg`：点「置顶项目」后项目排到最前，行首出现蓝色图钉

下次要做自动化时：`Input.dispatchMouseEvent` 之前先把项目行 hover 起来，或者直接用 DOM `button.click()`——
插件的拦截器挂在 `document.body` 的 capture 阶段，DOM click 同样会走到。

## 未分组重新链接（2026-11-03，手工验收）

同一份临时 web 实例（6824）里手工跑的：构造一条 `cwd` 指向不存在文件夹的会话 → 打开「未分组」→ 点注入的
链接按钮 → 弹窗里选目标项目 → 确认。

- `artifacts/relink-dialog.jpg`：弹窗（「会话来源」下拉 + 待链接列表 + 「重新链接到」下拉 + 取消 / 重新链接）
- `artifacts/relink-done.jpg`：确认后的提示条，会话已出现在目标项目下

搬目录 + 改头帧之后冷启动过（`corrupt session log` 不再出现），`storages/workspace.json` 里目标项目的
`sessionIds` 含这条会话，`sessions/<新段落>/<id>/` 下有 `<日志>.cwd-backup.json`。

## 设置导航图标（2026-11-06，无头 Chrome 自动核）

这次是脚本化的：新建一份 `DSH_HOME`（`profiles/web` 里 `link:` 本仓库、`cordis.patch.yml` 打开插件）→
`dsh web --no-open --port 6827` → headless Chrome（`--headless=new --no-sandbox --remote-debugging-port`）通过 CDP
打开 token 链接 → 关掉首启弹窗 → 点「账号菜单 → 设置」→ 读 `button` 里含「会话菜单」的那一行。

断言（实际返回）：`navIcon` 里只有一个 `span.dsm-settings-nav-glyph`（16px、`display: block`），整行 `<svg>` 数量为 0。
截图：`artifacts/settings-nav-glyph.png`（设置面板左侧，`会话菜单` 行只有列表图标，齿轮不再叠加）。
脚本是一次性的，没有入库；要重跑就照上面五步。

## 置顶区（2026-11-06，无头 Chrome 自动核）

和「设置导航图标」同一套做法：新建一份 `DSH_HOME`（`profiles/web` 里 `link:` 本仓库、`cordis.patch.yml` 打开插件，
把 `~/.dsh/storages`、`~/.dsh/sessions` 拷进去）→ `dsh web --no-open --port 6830` → headless Chrome 经 CDP 打开 token 链接
→ 关首启弹窗 → 点项目行 ⋯（`.dsm-project-menu`）→「置顶项目」。

断言（实际返回）：置顶区 `[data-session-menu-shelf]` 出现在**工作区表头之后**、`listArea` 之前
（`shelf.nextElementSibling.className` 含 `listArea`）、`hiddenSections = 1`、置顶表头箭头 `data-open=true`、
「工作区」表头箭头 `data-session-menu-section-fold` 的 `aria-label` 是「折叠工作区」；点置顶表头折叠后只剩表头 +
「项目」小节头 2 个子节点、再点展开；会话行菜单里点「置顶会话」后，置顶区多出一行、`hiddenSessions = 1`；
最后取消置顶，置顶区消失、section 复原。置顶项目行量到 `JoiKIa_projectRow`（34px / padding 9px / font 14），
folder 用 `dsw-icon-folder-open-regular`，shelf x=8 与工作区表头同列；「项目」小节头文字完整（不被 flex 压扁）。

分组标题的折叠箭头（2026-11-06 补）：表头左边**不再**有三角。静止时 `header` 里没有可见箭头（工作区箭头按钮
`opacity=0`）；用 `CSS.forcePseudoState` 强制 `[class*="sectionHeader"]:hover` 后，箭头按钮 `opacity=1`，
它排在 `[class*="sectionLabel"]` 之后（实测 x=66，紧跟「工作区」二字）；置顶表头同理，强制 `.dsm-shelf-head:hover`
后箭头 `opacity=1`、`transform` 是 45°（展开态 `⌄`）。注意 headless 下 `Input.dispatchMouseEvent` 不会触发 `:hover`，
必须用 `CSS.forcePseudoState`。

状态位（2026-11-06 补）：钉住项目后读 `.dsm-shelf-session .dsm-shelf-status`——每条会话行行首都有一格 16×20，
有历史错误的会话显示红点且 `aria-label` 是「上次运行出错」，与内核行首的 `sidebar.session.row.leading` 一致。
「运行中 → 转圈」「等你批准 → 黄点」两种状态由离线用例覆盖（临时实例跑不出模型回合，见 `docs/STATUS.md`）。

截图：`artifacts/pinned-shelf-rest.png`（静止态：工作区表头 → 置顶 → 置顶项目行 → 项目小节头 → 原生项目列表）、
`artifacts/project-pinned-shelf.png`（悬停态：底色变浅、箭头替换文件夹、右边 ⋯）、
`artifacts/pinned-shelf-menu.png`（⋯ 打开的六项菜单，紧贴按钮下方）、
`artifacts/pinned-session.png`（单独钉住的会话行）、
`artifacts/section-fold-rest.png`（静止：工作区/置顶左边没有三角）、
`artifacts/section-fold-hover.png`（悬停「工作区」：文字右边出现 `⌄`）、
`artifacts/shelf-head-hover.png`（悬停「置顶」：文字右边出现 `⌄`，下面就是置顶项目行）。
