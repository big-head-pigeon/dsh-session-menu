<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

给 DSH（DeepSeek Harness）侧边栏的会话右键菜单补上标记未读、复制会话信息、导出会话（Markdown / HTML / 打印成 PDF）、
在访达中显示或换 IDE 打开、永久删除会话；每行会话还加了状态点、悬浮卡信息和归档后的一键删除。

插件界面提供**中英文**两套文案，跟随你在 DSH 里选的界面语言。

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0--rc.2%2B-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.md) | **简体中文** | [繁體中文](README.zh-TW.md)

[界面](#界面) · [安装](#安装) · [卸载](#卸载) · [设置](#设置) · [配置](#配置)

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

### 方式二：让 Agent 装

把下面这句发给 DSH 里的 Agent：

```
用插件管理器安装 dsh-session-menu，装完提醒我重启 DSH 应用。
```

### 方式三：用终端装

会用命令行的话：打开 macOS 的「**终端**」应用（`⌘ + 空格` 搜「终端」），粘贴这行回车。

```sh
dsh plugin --profile desktop add dsh-session-menu
```

把 `desktop` 换成你自己的 profile 名（`ls ~/.dsh/profiles` 能看到，常见的是 `desktop` 或 `web`）。
装完同样要**重启 DSH 应用**。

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

每项按顺序取**第一个存在的路径**，命中的那个才会出现在菜单里。`config` 是**整段替换**，不是追加。改完重启 DSH。

## 许可

[MIT](LICENSE)
