<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

给 DSH 的会话右键菜单补上永久删除、在文件管理器中显示、用本机 IDE / 终端打开工作目录和悬浮卡，
并给项目行换上一套可编辑、可归档的菜单。界面跟随 DSH 的中英文。

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.en.md) | **简体中文** | [繁體中文](README.zh-TW.md)

</div>

![会话菜单](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/02-menu.zh.png)

- **复制工作目录**：把会话的工作目录放到剪贴板。
- **在访达中显示**：在文件管理器里定位该目录；Windows 上是文件资源管理器。
- **其他应用打开**：列出本机已装的 IDE、编辑器和终端（VS Code、Cursor、iTerm2、Warp、Xcode 等），点一下就在该应用打开会话目录。
- **永久删除会话**：确认后删除会话日志与子会话，不可撤销。
- **删除所有已归档会话**：在归档视图里一次清空。
- **悬浮卡**：鼠标停在会话行上显示工作目录和上次报错，报错可一键复制完整原文。
- **项目菜单**：编辑项目（改名、切换主文件夹、管理额外文件夹）、在文件管理器中显示、全部归档、移除项目。
- **未分组重链**：项目文件夹改名后落进未分组的会话，可以一键迁回目标项目。

## 安装

在 DSH 的 **插件 → 添加插件** 里搜索 `dsh-session-menu` 安装，然后重启 DSH。

也可以用命令行：

```sh
dsh plugin --profile desktop add dsh-session-menu
```

`desktop` 换成你的 profile 名（`~/.dsh/profiles` 下的目录）。

## 设置

设置里的 **会话菜单** 有 7 个开关：复制工作目录、在文件管理器中显示、其他应用打开、永久删除会话、
删除所有已归档会话、悬浮卡、项目菜单。关掉即生效，不需要重启。

## 平台

macOS 与 Windows 已实测，Linux 未实测。macOS 的定位走 `open -R`，Windows 走 `explorer /select,`，菜单文字跟随宿主平台。
「其他应用打开」的清单可以用 profile 的 `cordis.patch.yml` 里的 `config.applications` 替换。

## 许可

[MIT](LICENSE)
