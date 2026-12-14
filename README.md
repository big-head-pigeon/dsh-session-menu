<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

给 DSH（DeepSeek Harness）侧边栏的会话右键菜单补上复制工作目录、在访达或资源管理器中显示、用其他应用打开和永久删除会话，悬浮卡可查看工作目录和上次报错，归档会话可单条或批量删除，项目菜单支持为一个项目添加多个文件夹并任选一个设为主文件夹，也支持全部归档和移除项目，未分组会话可接回项目，同一个本机会话也能修改多个已授权目录里的文件。

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.en.md) | **简体中文** | [繁體中文](README.zh-TW.md)

[界面](#界面) · [项目文件夹](#项目文件夹) · [安装](#安装) · [卸载](#卸载) · [设置](#设置) · [配置](#配置)

</div>

## 界面

### 会话右键菜单

<table width="100%">
  <tr>
    <th width="50%">DSH 原生菜单</th>
    <th width="50%">启用「会话菜单」后</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/11-menu-native.zh.png" width="148" alt="DSH 原生会话右键菜单"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/11-menu-enabled.zh.png" width="148" alt="启用插件后新增复制工作目录、在访达中显示、其他应用打开和永久删除会话"></td>
  </tr>
</table>

按 DSH 0.3 界面重绘。插件补上复制工作目录、在文件管理器中显示、其他应用打开和永久删除会话。

### 设置面板

<p align="center"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/08-settings.zh.png" width="440" alt="会话菜单的设置面板"></p>

<table width="100%">
  <tr>
    <th width="50%">悬浮卡</th>
    <th width="50%">归档行一键删除 + 批量入口</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/05-hover.zh.png" width="400" alt="悬浮卡"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/06-bulk.zh.png" width="400" alt="归档行一键删除和批量入口"></td>
  </tr>
  <tr>
    <th>永久删除的二次确认</th>
    <th>归档行的右键菜单</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/03-delete.zh.png" width="400" alt="永久删除的二次确认"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/04-row.zh.png" width="400" alt="归档行的右键菜单"></td>
  </tr>
  <tr>
    <th>编辑项目</th>
    <th>插件页面</th>
  </tr>
  <tr>
    <td valign="top"><p align="center"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/09-project-folders.zh.png" width="400" alt="编辑项目弹窗"></p><p>在 <b>⋯ → 编辑项目</b> 中添加或移除文件夹，悬浮在任一附加文件夹上点 <b>设为主要</b>。保存后，新会话从主文件夹启动。</p></td>
    <td valign="top"><p align="center"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/10-installed-plugin.zh.png" width="400" alt="插件页面中的会话菜单"></p><p>在 <b>插件 → 已安装</b> 中找到「会话菜单」，可启用或停用插件。</p></td>
  </tr>
</table>

## 项目文件夹

在项目行的 **⋯ → 编辑项目** 里管理一个项目的文件夹：

- **添加文件夹**：选择本机目录，它会加入该项目，并授权项目的本机会话在「工作区内修改」模式下写入该目录。
- **设为主要**：鼠标停在任一副文件夹上，点 **设为主要**。新会话将从主文件夹启动。
- **移除文件夹**：点行尾的 × 从列表里去掉。移除主文件夹后，第一个剩下的文件夹接替为主文件夹。
- **移除本地项目**：只移除项目登记，磁盘上的文件与会话日志都保留。

改动先留在弹窗里，点 **保存** 才写入；点 **取消** 或右上角的 × 不会改动任何东西。切换主文件夹会重建项目登记，原主文件夹下的会话因此落到「未分组」，可以用重链接回。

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

装好之后，插件在设置里多一块 **会话菜单**（`Settings → 会话菜单`），里面是 7 个开关：

复制工作目录 · 在文件管理器中显示 · 其他应用打开 · 永久删除会话 · 删除所有已归档会话 · 悬浮卡 · 项目菜单

关掉哪一项，它就**立刻**从右键菜单和会话行上消失（不用重启）。开关存在浏览器本地。

## 配置

「其他应用打开」二级菜单里的应用可以自己配。在 profile 的 `cordis.patch.yml` 里加一段：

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
