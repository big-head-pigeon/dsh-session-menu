<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

增强 DSH（DeepSeek Harness）的会话菜单与项目管理。支持复制工作目录、在访达或资源管理器中显示、用其他应用打开、永久删除会话、批量删除已归档会话，以及悬浮查看工作目录和上次报错。

支持为一个项目添加多个文件夹并指定主文件夹，将未分组会话归类到项目中，以及在不同项目之间移动会话。

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x%20%7C%200.4-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.en.md) | **简体中文** | [繁體中文](README.zh-TW.md)

[界面](#界面) · [使用](#使用) · [安装](#安装) · [卸载](#卸载) · [配置](#配置)

</div>

## 界面

<table width="100%">
  <tr>
    <th width="50%">会话右键菜单</th>
    <th width="50%">设置面板</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/11-menu-comparison.zh.png" width="400" alt="左侧是 DSH 原生菜单，右侧是启用「会话菜单」后"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/08-settings.zh.png" width="400" alt="会话菜单的设置面板"></td>
  </tr>
  <tr>
    <th>悬浮卡</th>
    <th>归档行一键删除 + 批量入口</th>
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
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/09-project-folders.zh.png" width="400" alt="编辑项目弹窗"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/10-installed-plugin.zh.png" width="400" alt="插件页面中的会话菜单"></td>
  </tr>
</table>

## 使用

- **创建项目：** 添加一个或多个文件夹，任选一个作为主文件夹。
- **会话归类：** 右键选择「移至项目」，也可通过「未分组」右侧的按钮批量归类。
- **跨项目移动：** DSH 0.4 下可以将会话移至其他项目，保留原工作目录和会话记录。
- **新建会话：** DSH 0.4 下可以不选择项目直接开始，也可以在指定项目中创建会话。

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
