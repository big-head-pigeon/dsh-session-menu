<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

Extends the DSH (DeepSeek Harness) sidebar session menu with copy working directory, reveal in Finder or File
Explorer, open with another app, and permanent delete; a hover card showing the working directory and last error;
one-click and bulk delete for archived sessions; and a project menu that adds several folders to one project and
lets any of them be the primary folder, archives all its sessions, or removes the project. Sessions stranded in
Ungrouped can be relinked, and one local session can edit files in every authorized folder.

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

**English** | [简体中文](README.md) | [繁體中文](README.zh-TW.md)

</div>

![Session menu](https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/02-menu.zh.png)

- **Copy working directory** puts the session's working directory on the clipboard.
- **Show in Finder** reveals it in the file manager; File Explorer on Windows.
- **Open with another app** lists installed IDEs, editors and terminals (VS Code, Cursor, iTerm2, Warp, Xcode, …) and opens the folder there.
- **Delete session** removes the log and its child sessions after confirmation.
- **Delete all archived sessions** clears them from the archived view.
- **Hover card** shows the working directory and last error; the error copies its full text.
- **Project menu** edits a project's folders, archives all its sessions, or removes the project.
- **Relink** moves sessions stranded in Ungrouped back to a project.

## Project folders

Manage a project's folders from **⋯ → Edit project** on its row:

- **Add folder** opens the host's native chooser. The directory joins the project and grants this project's local sessions write access to it under workspace-write mode.
- **Make primary** appears when you hover a secondary folder. New sessions then start in that folder.
- **Remove folder** drops it from the list with the × on its row. Removing the primary makes the first remaining folder the primary.
- **Remove local project** removes the registration only; files and session logs stay on disk.

Everything stays in the dialog until you press **Save**; **Cancel** or the × in the corner changes nothing. Switching the primary folder re-registers the project, so its existing sessions fall into Ungrouped and can be relinked.

## Install

In DSH open **Plugins → Add plugin**, search for `dsh-session-menu`, install, then restart DSH.

Or from a terminal:

```sh
dsh plugin --profile desktop add dsh-session-menu
```

Replace `desktop` with your profile name (a directory under `~/.dsh/profiles`).

## Settings

**Session menu** has 7 switches: copy working directory, show in file manager, open with another app, delete session,
delete all archived sessions, hover card, project menu. Each takes effect immediately.

## Platform

macOS and Windows 10/11 are tested; Linux is not. Reveal uses `open -R` on macOS and `explorer /select,` on Windows,
and the wording follows the host platform. The **Open with another app** list can be replaced with `config.applications`
in the profile's `cordis.patch.yml`.

## License

[MIT](LICENSE)
