<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

**English** | [简体中文](README.zh.md) | [繁體中文](README.zh-TW.md)

Adds permanent session deletion (one session or every archived one), reveal the session folder in your file
manager, open the folder with any installed IDE or terminal, and a hover card with the working directory and
last error to the DSH (DeepSeek Harness) sidebar — plus project-row management and relink for sessions stranded
in Ungrouped. Pinning stays DSH's own: use the native **Pin session** in the session menu.

> **DSH 0.3:** the kernel now ships its own read/unread state, session status column, pinning, **Copy Session ID** and
> rename/archive/remove for project rows, so this version **deleted this plugin's copies** of those actions
> instead of defaulting them off. Its **Open in** submenu only lists applications macOS registers as folder
> handlers (Finder, Xcode, Terminal, …), so the plugin keeps **Open with another app** for the IDEs,
> editors and terminals that never register — VS Code, Cursor, iTerm2 and friends.

The project (workspace) row's ⋯ menu grows from two items to four: edit the project (rename, switch the primary
folder, keep extra source folders), reveal it in the file manager, archive all, and remove the project (its folder
and session logs are kept, so it can be added back).

Sessions stranded in Ungrouped after their project folder was renamed get a relink button on that row: pick a
target project and they move back under it (the session log moves to the new folder and a
`<log>.cwd-backup.json` copy keeps the previous location).

The interface ships in **English and Chinese** and follows the language you set in DSH.

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[UI](#ui) · [Install](#install) · [Uninstall](#uninstall) · [Settings](#settings) · [Platform support](#platform-support)

</div>

## UI

| Session menu (0.1.x screenshot) | Status dots (0.1.x screenshot) |
|---|---|
| ![session menu](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/02-menu.en.png) | ![status dots](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/01-states.en.png) |

> The screenshots predate this release: since 0.2 the plugin dropped mark-unread, status dots and Copy Session ID
> (DSH 0.3 ships them), and this release also drops session export and its own pinned shelf (not finished yet).

| Hover card | Archived rows: one-click delete + bulk entry |
|---|---|
| ![hover card](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/05-hover.en.png) | ![bulk delete](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/06-bulk.en.png) |

| Delete confirmation | Archived row menu |
|---|---|
| ![delete](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/03-delete.en.png) | ![archived row](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/04-row.en.png) |

Once installed, it looks like this under **Settings → Plugins → Installed**:

![In the plugin list](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/07-plugin.en.png)

![Session menu settings](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/08-settings.en.png)

## Install

All three ways install the `dsh-session-menu` package from npm.

### Option 1 — install it inside DSH (recommended)

1. Open DSH and click **Plugins** in the left sidebar
2. Click **Add plugin** in the top right
3. Type `dsh-session-menu` and click **Install**
4. **Restart the DSH app**

> **Upgrading from 0.1.x:** mark-unread, status dots and **Copy Session ID** are gone because DSH 0.3
> ships them itself. **Open with** stays, now labelled **Open with another app** and sitting beside the
> kernel's own **Open in** submenu, which only covers applications registered as folder handlers. Session
> export and the plugin's own pinned shelf were removed from this release — they are not finished yet — so
> pinning is DSH's native pin again.

### Option 2 — let the Agent install it

Send this to the Agent inside DSH:

```
Install the plugin dsh-session-menu with the plugin manager, then remind me to restart DSH.
```

### Option 3 — install it from the terminal

If you are comfortable with a command line: open macOS's **Terminal** app (`⌘ + Space`, search
"Terminal") or, on Windows, **Windows PowerShell**; paste this line and press Enter.

```sh
dsh plugin --profile desktop add dsh-session-menu
```

Replace `desktop` with your own profile name (`ls ~/.dsh/profiles` lists them on macOS,
`dir %USERPROFILE%\.dsh\profiles` in cmd / PowerShell; `desktop` and `web` are the common ones).
Either way, **restart the DSH app** afterwards.

This assumes the `dsh` command is on your `PATH`; if the shell does not know it, call the CLI from
the folder where DSH is installed instead.

## Uninstall

**Settings → Plugins → Installed**, click the trash icon on the `dsh-session-menu` row and confirm.

## Settings

Once installed, the plugin adds a **Session menu** section under Settings with 7 switches:

Copy working directory · Show in file manager · Open with another app · Delete session · Delete all archived sessions · Hover card · Project menu

Turning one off hides it from the context menu and the session rows **immediately** — no restart. The
switches live in this browser.

**Copy** puts the session's working directory on the clipboard — the session ID has its own row in DSH 0.3.

The error row of the hover card carries a copy button: it copies the **whole** message, not the part the card
truncated — that text is what you paste into a bug report.

## Platform support

| Platform | Status |
|---|---|
| macOS | tested |
| Windows 10/11 | tested |
| Linux | not tested |

- **Reveal** uses Finder on macOS (`open -R`) and `explorer /select,` on Windows. The menu wording
  follows the **host** platform — "Reveal in Finder" on macOS, "Show in File Explorer" on Windows —
  so it stays right when you drive a remote DSH from another system.
- **Open with another app** probes a fixed catalog of installed IDEs, editors, AI apps and terminals
  (`/Applications` and `~/Applications` on macOS; the usual `%LOCALAPPDATA%` / `%PROGRAMFILES%` locations on
  Windows) and lists only the ones actually present, each with its icon. `config.applications` in
  `cordis.patch.yml` replaces that catalog if you want your own list.
- Everything else here (delete, hover card, project menu, relink) is platform independent.

To use your own application list instead of the built-in catalog, put this in the profile's `cordis.patch.yml`
and restart DSH (`config` replaces the whole list; the format is documented in the file itself):

```yaml
- id: dsh-session-menu
  config:
    applications:
      - kind: editor
        paths:
          - /Applications/Visual Studio Code.app
      - kind: terminal
        paths:
          - /System/Applications/Utilities/Terminal.app
```

## License

[MIT](LICENSE)
