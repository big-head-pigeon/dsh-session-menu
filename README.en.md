<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

Enhances session menus and project management in DSH (DeepSeek Harness). Copy working folder paths, reveal folders in Finder or File Explorer, open them in another app, permanently delete sessions, clear archived sessions in bulk, and see working folders and recent errors on hover.

Add multiple folders to a project and choose its primary folder, organize ungrouped sessions into projects, and move sessions between projects.

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x%20%7C%200.4-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

**English** | [简体中文](README.md) | [繁體中文](README.zh-TW.md)

[Interface](#interface) · [Usage](#usage) · [Install](#install) · [Uninstall](#uninstall) · [Configuration](#configuration)

</div>

## Interface

<table width="100%">
  <tr>
    <th width="50%">Session context menu</th>
    <th width="50%">Settings panel</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/11-menu-comparison.en.png" width="400" alt="Native DSH menu on the left and Session Menu enabled on the right"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/08-settings.en.png" width="400" alt="Session Menu settings panel"></td>
  </tr>
  <tr>
    <th>Hover card</th>
    <th>Single and bulk delete</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/05-hover.en.png" width="400" alt="Session hover cards"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/06-bulk.en.png" width="400" alt="Delete controls for archived sessions"></td>
  </tr>
  <tr>
    <th>Confirm deletion</th>
    <th>Archived session actions</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/03-delete.en.png" width="400" alt="Permanent delete confirmation dialog"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/04-row.en.png" width="400" alt="Actions on an archived session row"></td>
  </tr>
  <tr>
    <th>Edit project</th>
    <th>Plugins page</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/09-project-folders.en.png" width="400" alt="Edit project dialog with a primary folder and additional folders"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/10-installed-plugin.en.png" width="400" alt="Session Menu on the Installed plugins page"></td>
  </tr>
</table>

## Usage

- **Create a project:** Add one or more folders and choose the primary folder.
- **Organize sessions:** Right-click a session and select **Move to project**, or use the button next to **Ungrouped** to move several sessions at once.
- **Move between projects:** On DSH 0.4, moving a session keeps its working folder and history intact.
- **New session:** On DSH 0.4, start a session with or without a project.

## Install

All three methods install `dsh-session-menu` from npm.

### From the DSH app (recommended)

1. Open **Plugins** in the DSH sidebar.
2. Click **Add plugin** in the upper right.
3. Enter `dsh-session-menu` and click **Install**.
4. **Restart DSH.**

### Ask an agent

Send this to an agent in DSH.

```text
Install dsh-session-menu using the plugin manager, then remind me to restart DSH.
```

### From a terminal

```sh
dsh plugin --profile desktop add dsh-session-menu
```

Replace `desktop` with your DSH profile name. Profiles are listed in `~/.dsh/profiles`. **Restart DSH** after installing.

## Uninstall

In **Settings → Plugins → Installed**, click the trash icon next to `dsh-session-menu` and confirm.

## Configuration

To customize **Open with another app**, add the following to your profile's `cordis.patch.yml`.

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

Each entry uses the **first path that exists**. The `config` block replaces the whole configuration. Restart DSH to apply the change.

## License

[MIT](LICENSE)
