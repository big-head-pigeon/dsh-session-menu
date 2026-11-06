<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

给 DSH（DeepSeek Harness）侧边栏的会话右键菜单补上标记未读、复制会话信息、导出会话（Markdown / HTML / 打印成 PDF）、
在文件管理器中显示（macOS 是访达，Windows 是文件资源管理器）或换 IDE 打开工作目录、永久删除会话；
每行会话还加了状态点、悬浮卡信息和归档后的一键删除。

项目（工作区）行右侧的 ⋯ 菜单也扩成了六项：置顶 / 取消置顶、编辑项目（改名、换主文件夹、管理额外的源文件夹）、
在访达或资源管理器中显示、全部标为已读、全部归档、移除项目（文件夹与会话记录都保留，可恢复）。

项目文件夹被改名后，原来的会话会落进「未分组」。插件在未分组行上加了一个链接按钮：选一个目标项目，
这些会话就回到该项目下（会话日志随头部记录的 cwd 一起搬到新文件夹，旧日志另存一份 `<日志>.cwd-backup.json`）。

「工作区」里面多了一组「置顶」（在项目列表之前，和 Codex 的分组一样）：项目行 ⋯ 里的「置顶项目」和
会话行菜单里的「置顶会话」都会汇总到这里，工作区列表里对应的项目 / 会话会被收起来。置顶行、分组标题、
文件夹与三角图标都用内核自己的那一套，悬停时才出现 ⋯；「置顶」与「工作区」各自可以折叠，折叠状态记在本机。
会话行首会带上状态位：跑着的时候转圈，等你批准时是黄点，上一次失败是红点，没读的是蓝点，空闲且已读就留空。

插件界面提供**中英文**两套文案，跟随你在 DSH 里选的界面语言。

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0--rc.2%2B-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.md) | **简体中文** | [繁體中文](README.zh-TW.md)

[界面](#界面) · [安装](#安装) · [卸载](#卸载) · [设置](#设置) · [平台支持](#平台支持) · [配置](#配置)

</div>

## 界面

| 会话右键菜单 | 行首状态点 |
|---|---|
| ![菜单](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/02-menu.zh.png) | ![状态点](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/01-states.zh.png) |

| 悬浮卡 | 归档行一键删除 + 批量入口 |
|---|---|
| ![悬浮卡](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/05-hover.zh.png) | ![批量](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/06-bulk.zh.png) |

| 永久删除的二次确认 | 归档行的右键菜单 |
|---|---|
| ![删除](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/03-delete.zh.png) | ![归档行](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/04-row.zh.png) |

装好之后，在 **设置 → 插件 → 已安装** 里长这样：

![插件列表里的会话菜单](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/07-plugin.zh.png)

![会话菜单设置](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/08-settings.zh.png)

## 安装

三种方式都是从这个插件在 npm 上的包（`dsh-session-menu`）安装。

### 方式一：在 DSH 界面里装（推荐）

1. 打开 DSH，点左侧栏的 **插件**
2. 点右上角的 **添加插件**
3. 输入框里填 `dsh-session-menu`，点 **安装**
4. **重启 DSH 应用**

> **Windows：下一个 npm 版本发布之前**：npm 上的 `0.1.2` 还没有 Windows 支持。改为从本地源码安装：
> **插件 → 添加插件**，粘贴本仓库的绝对路径（本地绝对路径是支持的安装形式），安装后重启应用。
> 这样装出来的是 `link:`，以后改源码重启即生效。

### 方式二：让 Agent 装

把下面这句发给 DSH 里的 Agent：

```
用插件管理器安装 dsh-session-menu，装完提醒我重启 DSH 应用。
```

### 方式三：用终端装

会用命令行的话：打开 macOS 的「**终端**」应用（`⌘ + 空格` 搜「终端」），Windows 上则打开
**Windows PowerShell**；粘贴这行回车。

```sh
dsh plugin --profile desktop add dsh-session-menu
```

把 `desktop` 换成你自己的 profile 名（macOS 用 `ls ~/.dsh/profiles` 看，cmd / PowerShell 里用
`dir %USERPROFILE%\.dsh\profiles`；常见的是 `desktop` 或 `web`）。装完同样要**重启 DSH 应用**。

这一步默认 `dsh` 命令已经在 `PATH` 里；如果提示找不到命令，就用 DSH 安装目录里的 CLI。

## 卸载

**设置 → 插件 → 已安装**，点 `dsh-session-menu` 那一行右侧的垃圾桶图标，确认即可。

## 设置

装好之后，插件在设置里多一块 **会话菜单**（`Settings → 会话菜单`），里面是 9 个开关：

标记未读 · 复制 · 导出会话 · 在文件管理器中显示 · 打开方式 · 永久删除会话 · 删除所有已归档会话 · 状态点 · 悬浮卡

关掉哪一项，它就**立刻**从右键菜单和会话行上消失（不用重启）。开关存在浏览器本地。

其中「**复制**」和「**打开方式**」左边的三角可以展开，单独开关二级菜单里的每一项；一级关掉时二级跟着变灰。

「**复制会话 ID**」是内核后来才有的：内核已经有了这条时，我们那条同名子项默认是关的，「复制」也跟着
只剩一条；想两条都要，在设置里把它打开即可。

「**导出会话**」有两条路进：

- **在面板中选择消息…** 直接进入选择模式：对话面板里每条正文左侧长出一个勾选框，底部浮出工具栏
  「已选 N / M 条 · 全选 · 全不选 · 选到此处 · 复制为 Markdown / Markdown / HTML / 打印 · 选择文件夹 ·
  导出 N 条 · 退出选择」。**写进文件的就是勾中的那些**。只覆盖已经加载的消息——往上滚过、翻过页的都在，
  没加载的不在。导出成功后模式自动退出并给出结果（复制是「已复制」提示；落盘给确切路径 +「在访达中显示」）；
  失败就留在工具栏上说明原因，勾选不会白勾。按 Esc 或切到别的会话都会退出模式。
- 其余四条出口（**复制为 Markdown**、**Markdown**、**HTML**、**打印**）打开预览弹窗：整段对话一条一行，
  带「全选 / 最近 10 条 / 30 条 / 50 条 / 全不选」范围快捷键，再选保存位置（「选择文件夹…」，默认是
  `~/Downloads`）和格式。写盘失败时弹窗不会关，会就地说明原因，你挑过的勾选不会白挑。

工具调用这类没有正文的行只留左侧空位、不长勾选框：气泡的左边线仍然对齐，勾了也不会凭空多出一行。

文件里留下的是对话本身：你发的和 Agent 回的。工具调用、思考过程、任务与待办行、以及平台注入进每一轮的
上下文都不进文件——预览里看到的就是导出的。Markdown 带一小段头部（会话 ID、工作目录、导出时间、消息条数）
和每条消息的标题；HTML 是一份自包含的对话式文档，你在右边、Agent 在左边，每条都带时间和复制按钮，也可以
直接打印成 PDF（走系统打印对话框——客户端半边能 require 的平台包里没有 PDF 库）。写完之后弹窗给出确切
路径，并带一个「在访达中显示」。

悬浮卡上的报错行右边有一个复制按钮：拷的是**完整**原文，不是卡片上截断的那句——那才是贴进 issue 的内容。

> 如果你的 DSH 是自带同名功能的社区版，在这里把重复的几项关掉就行。

## 平台支持

| 平台 | 状态 | 「打开方式 ›」里有什么 |
|---|---|---|
| macOS | 已实测，行为不变 | 按已知安装位置探测 `/Applications` 与 `~/Applications`（IDE / 编辑器 / AI 助手 / 终端），再并入系统声明「能打开文件夹」的那些应用 |
| Windows 10/11 | 已实测 | 按已知安装位置探测（`%LOCALAPPDATA%`、`%PROGRAMFILES%`、`%SYSTEMROOT%`）：文件资源管理器、VS Code / Insiders、Cursor、Windsurf、Zed、Trae / Trae CN、IntelliJ IDEA、Android Studio、Sublime Text、Notepad++、ChatGPT、Claude、Windows 终端、Windows PowerShell、cmd、Git Bash、WezTerm、Alacritty —— **只列真正装了的** |
| Linux | 未实测 | 没有内置清单：只有内核自己报的应用（往往一个都没有），所以这一行很可能一直是灰的 |

- **各平台的打开语义**：编辑器和 IDE 收到会话的工作目录作为参数；文件资源管理器直接打开它；
  Windows 终端用 `-d <目录>` 打开；Windows PowerShell、cmd、Git Bash 会起一个**可见的新控制台**，
  工作目录已经是这个会话的目录。macOS 上所有条目仍走 `open -a`，没有改动。
- **图标**：macOS 用一次 JXA 批量问系统要显示名和 32×32 图标；Windows 用一次 PowerShell 批处理
  抽每个 exe 的图标（同样是 32×32 PNG）。两边的结果都缓存 10 分钟。PowerShell 不在或被策略拦住时
  Windows 清单照常可用，只是没有图标、退回通用箭头。
- **在文件管理器中显示**：macOS 走 `open -R`，Windows 走 `explorer /select,`。菜单文字跟**宿主平台**走
  （macOS「在访达中显示」/ Windows「在文件资源管理器中显示」），所以用浏览器远程连另一台机器时也不会串。
- **Windows 上故意不合并内核那份列表**：内核在 Windows 上是按**文件扩展名**枚举 Shell 关联的，
  而目录没有扩展名 —— 那份列表要么是空的（整行变灰），要么在「目录名最后一段带点」时放出记事本之类
  跟这个目录毫无关系的处理器。所以 Windows 上由插件自己的宿主清单撑起这个子菜单。
- **冷启动**：跟所有宿主半一样，清单在应用启动时才算；重启后第一次枚举要跑一次 PowerShell 抽图标，
  这一小段时间里那一行可能还是灰的 —— 关掉菜单再打开一次（或刷新页面）就补齐了。

## 配置

「打开方式」二级菜单里的应用可以自己配。在 profile 的 `cordis.patch.yml` 里加一段：

```yaml
config:
  applications:
    - kind: editor
      paths:
        - /Applications/Visual Studio Code.app
    - kind: terminal
      paths:
        - /System/Applications/Utilities/Terminal.app
```

Windows 上同一段换成 `.exe` 绝对路径或用 `%VAR%` 模板（探测时才展开）：

```yaml
config:
  applications:
    - kind: fileManager
      paths:
        - '%SYSTEMROOT%\explorer.exe'
    - kind: editor
      paths:
        - '%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe'
        - '%PROGRAMFILES%\Microsoft VS Code\Code.exe'
    - kind: terminal
      paths:
        - '%LOCALAPPDATA%\Microsoft\WindowsApps\wt.exe'
        - '%SYSTEMROOT%\System32\WindowsPowerShell\v1.0\powershell.exe'
```

每项按顺序取**第一个存在的路径**，命中的那个才会出现在菜单里。`config` 是**整段替换**，不是追加 ——
**每个平台都一样**，所以只写了 macOS 路径的配置在 Windows 上一项都命中不了（反过来也一样）：
一台机器一份，写在各自的 profile 里。`kind` 在 Windows 上还决定启动方式：`fileManager` 用资源管理器
打开目录，`terminal` 在其中开一个终端 / 控制台，`editor` 与 `ai` 把目录交给应用。改完重启 DSH。

## 许可

[MIT](LICENSE)
