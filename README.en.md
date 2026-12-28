<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

Extends the DSH (DeepSeek Harness) sidebar session menu so you can copy the working directory, reveal it in Finder or File Explorer, open it with another app, or permanently delete the session. Hover over a session to see its working directory and last error, or delete archived sessions individually or in bulk. In the sidebar, **Add workspace** opens **Create project**, where you can choose one or more source folders and set the primary folder. Removing a project asks for confirmation and keeps local files and session history intact.

Right-click a session, hover over **Move to project**, and select the destination. DSH 0.4 supports moving between projects as well as moving an ungrouped session into a project. The move changes sidebar membership, not the working directory or log. Use the link button next to **Ungrouped** to move ungrouped sessions in bulk.

In the supported DSH 0.4 interface, the sidebar's **New session** starts without selecting a project. The conversation appears under **Ungrouped** unless you pick a project. Use **Choose project** to switch or select **Work without a project**. The ＋ button on a project row still starts a conversation in that project.

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x%20%7C%200.4-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

**English** | [简体中文](README.md) | [繁體中文](README.zh-TW.md)

[Interface](#interface) · [Install](#install) · [Uninstall](#uninstall) · [Configuration](#configuration)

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
