<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

给 DSH（DeepSeek Harness）侧边栏的会话右键菜单补上永久删除会话（单条或全部已归档）、
在文件管理器中显示、用任意已装的 IDE / 终端打开工作目录，以及带工作目录和上次报错的悬浮卡；
另外还有项目行的管理菜单和未分组会话的重链。置顶继续用 DSH 自己的「置顶会话」。

项目（工作区）行右侧的 ⋯ 菜单也扩成了四项：编辑项目（改名、换主文件夹、管理额外的源文件夹）、
在访达或资源管理器中显示、全部归档、移除项目（文件夹与会话记录都保留，可恢复）。

项目文件夹被改名后，原来的会话会落进「未分组」。插件在未分组行上加了一个链接按钮：选一个目标项目，
这些会话就回到该项目下（会话日志随头部记录的 cwd 一起搬到新文件夹，旧日志另存一份 `<日志>.cwd-backup.json`）。

> **DSH 0.3：**内核现在自带已读 / 未读状态、会话状态列、置顶、**复制 Session ID**，项目行也自带改名 / 归档 / 移除，
> 这些重复实现本版本**直接删掉了**（不是默认关）。内核的「在应用中打开」只列系统登记为「能打开文件夹」的应用
> （访达、Xcode、终端……），所以本插件保留「**其他应用打开**」，专门列 VS Code、Cursor、iTerm2 这类
> 不会去登记的 IDE 与终端。

插件界面提供**中英文**两套文案，跟随你在 DSH 里选的界面语言。

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.md) | **简体中文** | [繁體中文](README.zh-TW.md)

[界面](#界面) · [安装](#安装) · [卸载](#卸载) · [设置](#设置) · [平台支持](#平台支持)

</div>

## 界面

| 会话右键菜单（0.1.x 截图） | 行首状态点（0.1.x 截图） |
|---|---|
| ![菜单](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/02-menu.zh.png) | ![状态点](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/01-states.zh.png) |

> 截图是旧版的：0.2 删掉了标记未读、状态点和复制会话 ID（DSH 0.3 自己有了），这一版又撤掉了导出会话和
> 插件自己的置顶区（还没验收完）。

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

> **从 0.1.x 升级：**这一版删掉了标记未读、状态点和**复制 Session ID**——DSH 0.3 自己已经有了。
> **打开方式**保留，改为「**其他应用打开**」，和内核自带的「在应用中打开」并排：后者只覆盖系统登记的处理器。
> 导出会话和插件自己的置顶区还没验收完，这一版先整体撤掉；置顶回到 DSH 自带的「置顶会话」。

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

装好之后，插件在设置里多一块 **会话菜单**（`Settings → 会话菜单`），里面是 7 个开关：

复制工作目录 · 在文件管理器中显示 · 其他应用打开 · 永久删除会话 · 删除所有已归档会话 · 悬浮卡 · 项目菜单

关掉哪一项，它就**立刻**从右键菜单和会话行上消失（不用重启）。开关存在浏览器本地。

「**复制**」只复制会话的工作目录——会话 ID 在 DSH 0.3 里已经有单独的一行。

悬浮卡上的报错行右边有一个复制按钮：拷的是**完整**原文，不是卡片上截断的那句——那才是贴进 issue 的内容。

## 平台支持

| 平台 | 状态 |
|---|---|
| macOS | 已实测 |
| Windows 10/11 | 已实测 |
| Linux | 未实测 |

- **在文件管理器中显示**：macOS 走 `open -R`，Windows 走 `explorer /select,`。菜单文字跟**宿主平台**走
  （macOS「在访达中显示」/ Windows「在文件资源管理器中显示」），所以用浏览器远程连另一台机器时也不会串。
- **其他应用打开**按固定清单探测本机装了的 IDE / 编辑器 / AI 助手 / 终端（macOS 查 `/Applications` 与
  `~/Applications`；Windows 查 `%LOCALAPPDATA%`、`%PROGRAMFILES%` 等常规位置），只列真正存在的项并各自带图标。
  想换成自己的清单，在 profile 的 `cordis.patch.yml` 里写 `config.applications`（整段替换，格式见该文件里的注释）。
- 其余功能（删除、悬浮卡、项目菜单、重链）与平台无关。

## 许可

[MIT](LICENSE)
