<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

永久删除 DSH 会话、在文件管理器里定位会话目录、用本机 IDE 或终端打开工作目录、悬浮卡查看工作目录与上次报错；
项目行菜单可以直接编辑、归档和移除项目，未分组的会话也能重新挂回项目。

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.en.md) | **简体中文** | [繁體中文](README.zh-TW.md)

[功能](#功能) · [安装](#安装) · [卸载](#卸载) · [设置](#设置) · [平台支持](#平台支持)

</div>

## 功能

### 会话菜单

![会话菜单](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/02-menu.zh.png)

- **复制工作目录**：把会话的工作目录放到剪贴板。
- **在访达中显示**：在文件管理器里打开该目录并选中它；Windows 上是在文件资源管理器中显示。
- **其他应用打开**：列出本机已安装的 IDE、编辑器和终端（VS Code、Cursor、iTerm2、Warp、Xcode 等），点一下就在该应用里打开会话目录，每个应用带自己的图标。
- **永久删除会话**：确认后删除会话日志及其子会话，无法撤销。
- **删除所有已归档会话**：在归档视图里一次清空。
- **悬浮卡**：鼠标停在会话行上显示工作目录和上次报错；报错行可以一键复制完整原文。

### 项目菜单

项目行右侧的 ⋯ 菜单：

- **编辑项目**：改名、切换主文件夹、添加或移除额外的源文件夹。
- **在文件管理器中显示**。
- **全部归档**：归档该项目下的所有会话。
- **移除项目**：只从项目列表移除，文件夹和会话记录保留，重新添加即可恢复。

### 未分组重链

项目文件夹改名后，原会话会落进「未分组」。未分组行上的链接按钮可把它们迁回目标项目：会话日志随头部记录的 cwd 搬到新文件夹，旧日志另存一份 `<日志>.cwd-backup.json`，需要时可以还原。

## 安装

三种方式都安装 npm 上的 `dsh-session-menu`。

### 方式一：在 DSH 界面里装（推荐）

1. 打开 DSH，点左侧栏的 **插件**
2. 点右上角的 **添加插件**
3. 输入 `dsh-session-menu`，点 **安装**
4. **重启 DSH 应用**

### 方式二：让 Agent 装

把下面这句发给 DSH 里的 Agent：

```
用插件管理器安装 dsh-session-menu，装完提醒我重启 DSH 应用。
```

### 方式三：用终端装

打开 macOS 的「终端」（`⌘ + 空格` 搜「终端」），或 Windows 的 **Windows PowerShell**，粘贴：

```sh
dsh plugin --profile desktop add dsh-session-menu
```

把 `desktop` 换成自己的 profile 名（macOS 用 `ls ~/.dsh/profiles` 查看，Windows 用 `dir %USERPROFILE%\.dsh\profiles`；常见的是 `desktop` 或 `web`）。装完同样要**重启 DSH 应用**。

`dsh` 命令需要在 `PATH` 里；找不到时改用 DSH 安装目录里的 CLI。

## 卸载

**设置 → 插件 → 已安装**，点 `dsh-session-menu` 那一行右侧的垃圾桶图标，确认即可。

## 设置

设置里的 **会话菜单** 区块有 7 个开关：

复制工作目录 · 在文件管理器中显示 · 其他应用打开 · 永久删除会话 · 删除所有已归档会话 · 悬浮卡 · 项目菜单

关掉哪一项，它就立刻从菜单和会话行上消失，不需要重启。开关保存在浏览器本地。

## 平台支持

| 平台 | 状态 |
|---|---|
| macOS | 已实测 |
| Windows 10/11 | 已实测 |
| Linux | 未实测 |

- **在文件管理器中显示**：macOS 用 `open -R`，Windows 用 `explorer /select,`。菜单文字跟随宿主平台（在访达中显示 / 在文件资源管理器中显示），远程连接另一台机器时也一致。
- **其他应用打开**：按固定清单探测本机安装的应用（macOS 查 `/Applications` 与 `~/Applications`，Windows 查 `%LOCALAPPDATA%`、`%PROGRAMFILES%` 等位置），只列真正存在的项。想换成自己的清单，在 profile 的 `cordis.patch.yml` 里写 `config.applications`，格式见该文件里的注释。
- 删除、悬浮卡、项目菜单、重链与平台无关。

## 许可

[MIT](LICENSE)
