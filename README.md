<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

**English** | [简体中文](README.zh.md) | [繁體中文](README.zh-TW.md)

Adds mark-unread, copy session info, export a session (Markdown / HTML / print to PDF), reveal the session in
your file manager (Finder on macOS, File Explorer on Windows) or open the folder with your IDE, and permanent
delete to the DSH (DeepSeek Harness) sidebar session menu — plus status dots, hover-card details and one-click
delete for archived rows.

The project (workspace) row's ⋯ menu grows from two items to six: pin / unpin, edit the project (rename, switch the
primary folder, keep extra source folders), reveal it in the file manager, mark all as read, archive all, and remove
the project (its folder and session logs are kept, so it can be added back).

Sessions stranded in Ungrouped after their project folder was renamed get a relink button on that row: pick a
target project and they move back under it (the session log moves to the new folder and a
`<log>.cwd-backup.json` copy keeps the previous location).

Workspaces now start with a **Pinned** group (before the project list, like Codex's sidebar): `Pin project` in the
project row's ⋯ menu and `Pin session` in the session menu both collect there, while the pinned rows are folded away
from the project list below. Pinned rows reuse the shell's own project row, folder and chevron icons and only reveal
their ⋯ on hover; the Pinned and Workspaces groups collapse separately, and the state is remembered on this machine. Each pinned session row also keeps the shell's status
column: a spinner while it runs, a warning dot while it waits for you, red after a failed run, blue when unread.

The interface ships in **English and Chinese** and follows the language you set in DSH.

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0--rc.2%2B-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[UI](#ui) · [Install](#install) · [Uninstall](#uninstall) · [Settings](#settings) · [Platform support](#platform-support) · [Configuration](#configuration)

</div>

## UI

| Session menu | Status dots |
|---|---|
| ![session menu](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/02-menu.en.png) | ![status dots](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/01-states.en.png) |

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

> **Windows, before the next npm release:** `0.1.2` on npm predates Windows support. Install
> from a local checkout instead: **Plugins → Add plugin**, paste the absolute path of this
> repository (a local absolute path is a supported install spec), install, then restart. The
> dependency stays a `link:`, so later source edits apply after a restart.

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

Once installed, the plugin adds a **Session menu** section under Settings with 9 switches:

Mark as unread · Copy · Export session · Show in file manager · Open with · Delete session · Delete all archived sessions · Status dots · Hover card

Turning one off hides it from the context menu and the session rows **immediately** — no restart. The
switches live in this browser.

The triangle next to **Copy** and **Open with** expands them, so every sub-item can be switched on its
own; turning a parent off greys its children out.

**Copy Session ID** is newer than this plugin in the kernel itself: when the kernel already ships that row, our
identical sub-item starts switched off and **Copy** collapses into a single row. Switch it back on to keep both.

**Export session** has two ways in:

- **Select messages in the conversation…** arms selection mode: every message row in the chat pane grows a checkbox
  on its left, and a bar floats at the bottom — `2 / 12 selected · Select all · Select none · Select to here ·
  Copy as Markdown / Markdown / HTML / Print · Choose folder · Export 2 · Exit selection`. The file holds exactly
  the ticked rows. It covers what is loaded: rows you scrolled past and paged in are there, deeper history is not.
  A successful export closes the mode and reports the outcome (a clipboard toast, or the exact path with
  **Reveal in Finder**); a failure keeps the bar and the ticks. Escape, or switching sessions, leaves the mode.
- The four entries (**Copy as Markdown**, **Markdown**, **HTML**, **Print**) open the preview dialog: the whole
  conversation as one row per message with **All · Last 10 · 30 · 50 · None** shortcuts, a destination
  (**Choose folder…**; the default is `~/Downloads`) and the format. If writing fails the dialog stays open with
  the reason, so a selection you spent time on is never thrown away.

Rows with no text (tool calls) keep the left gutter but get no checkbox, so the bubbles stay on one left edge and a
tick can never promise a line that would not appear.

What ends up in the file is the conversation itself: what you wrote and what the agent answered. Tool calls,
thinking blocks, job and todo rows, and the context the platform injects into a turn are dropped — the preview
shows exactly those messages. Markdown keeps a small header (session id, working directory, export time, message
count) and one heading per message. HTML is a self-contained transcript in a chat layout — you on the right, the
agent on the left — with a timestamp and a copy button on every message, and prints to PDF through the system
print dialog (the client half may not bundle a PDF library). After a file is written, the dialog shows the exact
path with a **Reveal in Finder** button.

The error row of the hover card carries a copy button: it copies the **whole** message, not the part the card
truncated — that text is what you paste into a bug report.

> Running a community build that already ships some of these? Turn the duplicates off here.

## Platform support

| Platform | Status | What **Open with ›** contains |
|---|---|---|
| macOS | tested, behavior unchanged | apps probed in `/Applications` and `~/Applications` (IDEs, editors, AI apps, Terminal), plus the entries the system reports as able to open a folder |
| Windows 10/11 | tested | apps probed at their usual install locations (`%LOCALAPPDATA%`, `%PROGRAMFILES%`, `%SYSTEMROOT%`): File Explorer, VS Code / Insiders, Cursor, Windsurf, Zed, Trae / Trae CN, IntelliJ IDEA, Android Studio, Sublime Text, Notepad++, ChatGPT, Claude, Windows Terminal, Windows PowerShell, cmd, Git Bash, WezTerm, Alacritty — **only the ones actually installed** |
| Linux | not tested | nothing built in: only what the DSH kernel itself reports (often nothing), so the row may well stay disabled |

- **What "open with" does per platform.** Editors and IDEs get the session's working directory as
  their argument; File Explorer opens it; Windows Terminal opens it with `-d`; Windows PowerShell,
  cmd and Git Bash start a new **visible** console with that folder as its working directory. On
  macOS every entry still goes through `open -a`.
- **Icons.** macOS asks the system for display names and 32×32 icons in one JXA batch; Windows
  extracts each executable's icon with one PowerShell batch (same 32×32 PNG). Both cache the
  result for 10 minutes. If PowerShell is missing or blocked, the Windows list still works — only
  the icons fall back to the generic arrow.
- **Reveal** uses Finder on macOS (`open -R`) and `explorer /select,` on Windows. The menu wording
  follows the **host** platform — "Reveal in Finder" on macOS, "Show in File Explorer" on Windows —
  so it stays right when you drive a remote DSH from another system.
- **Windows also skips the kernel's own list on purpose.** On Windows that list is built from file
  extension handlers, and a folder has no extension — it would either come back empty (disabled
  row) or, for a folder whose name ends in a dot, list unrelated handlers such as Notepad. The
  plugin's own catalog drives the submenu there instead.
- **Cold start.** Like every host half the catalog is built at startup, and the first enumeration
  after a restart runs PowerShell once for the icons, so the row can be briefly grey — open the
  menu once more (or refresh) and it fills in.

## Configuration

The apps inside the **Open with ›** submenu are configurable. Add a block to your profile's
`cordis.patch.yml`:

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

On Windows the same block takes absolute `.exe` paths or `%VAR%` templates, expanded when probing:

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

Each entry takes the **first path that exists**, and only the matching one shows up in the menu.
`config` **replaces the whole list**, it does not append — on every platform, so a macOS-only
configuration simply matches nothing on Windows (and the other way round); keep one block per
machine in its own profile. `kind` also selects the Windows launch strategy: `fileManager` opens
the folder with Explorer, `terminal` opens a console / terminal in it, `editor` and `ai` pass the
folder to the app. Restart DSH after editing.

## License

[MIT](LICENSE)
