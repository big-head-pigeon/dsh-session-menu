<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

Permanently delete DSH sessions, reveal a session's folder in the file manager, open its working directory in an
installed IDE or terminal, and read the working directory and last error from a hover card. The project row menu
edits, archives and removes projects, and sessions stranded in Ungrouped can be relinked.

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

**English** | [简体中文](README.md) | [繁體中文](README.zh-TW.md)

[Features](#features) · [Install](#install) · [Uninstall](#uninstall) · [Settings](#settings) · [Platform support](#platform-support)

</div>

## Features

### Session menu

![Session menu](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/02-menu.zh.png)

- **Copy working directory** puts the session's working directory on the clipboard.
- **Show in Finder** opens the folder in the file manager and selects it; on Windows it shows in File Explorer.
- **Open with another app** lists the IDEs, editors and terminals installed on this machine (VS Code, Cursor,
  iTerm2, Warp, Xcode, …) and opens the session folder there, each with its own icon.
- **Delete session** removes the session log and its child sessions after confirmation. This cannot be undone.
- **Delete all archived sessions** clears them in one go from the archived view.
- **Hover card** shows the working directory and last error; the error line copies the full message.

### Project menu

The ⋯ menu on a project row:

- **Edit project**: rename, switch the primary folder, add or remove extra source folders.
- **Show in file manager**.
- **Archive all**: archive every session under the project.
- **Remove project**: drops the registration only. The folder and session logs stay, and adding the folder back restores it.

### Relink for Ungrouped sessions

When a project folder is renamed, its sessions fall into Ungrouped. The link button on that row moves them back to a
target project: the session log moves to the new folder, its cwd header is rewritten, and the old log is kept as
`<log>.cwd-backup.json`.

## Install

All three ways install the `dsh-session-menu` package from npm.

### Option 1 — install it inside DSH (recommended)

1. Open DSH and click **Plugins** in the left sidebar
2. Click **Add plugin** in the top right
3. Type `dsh-session-menu` and click **Install**
4. **Restart the DSH app**

### Option 2 — let the Agent install it

Send this to the Agent inside DSH:

```
Install the plugin dsh-session-menu with the plugin manager, then remind me to restart DSH.
```

### Option 3 — from a terminal

Open Terminal on macOS (or Windows PowerShell) and run:

```sh
dsh plugin --profile desktop add dsh-session-menu
```

Replace `desktop` with your profile name (list them with `ls ~/.dsh/profiles` on macOS, `dir %USERPROFILE%\.dsh\profiles` on Windows; `desktop` and `web` are the common ones). Restart the DSH app afterwards.

The `dsh` command must be on your `PATH`; otherwise call the CLI from the folder where DSH is installed.

## Uninstall

**Settings → Plugins → Installed**, click the trash icon on the `dsh-session-menu` row and confirm.

## Settings

The **Session menu** section has 7 switches:

Copy working directory · Show in file manager · Open with another app · Delete session · Delete all archived sessions · Hover card · Project menu

Turning one off hides it from the menu and the rows immediately; no restart. The switches are stored in this browser.

## Platform support

| Platform | Status |
|---|---|
| macOS | tested |
| Windows 10/11 | tested |
| Linux | not tested |

- **Show in file manager** uses `open -R` on macOS and `explorer /select,` on Windows. The wording follows the host platform, so a remote session stays correct.
- **Open with another app** probes a fixed catalog of installed applications (`/Applications` and `~/Applications` on macOS; `%LOCALAPPDATA%`, `%PROGRAMFILES%` and similar on Windows) and lists only what exists. To use your own list, set `config.applications` in the profile's `cordis.patch.yml`; the format is documented in that file.
- Delete, hover card, project menu and relink are platform independent.

## License

[MIT](LICENSE)
