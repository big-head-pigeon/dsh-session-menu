<div align="center">

<img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/icon.svg" width="96" alt="dsh-session-menu">

# dsh-session-menu

這個外掛在 DSH（DeepSeek Harness）側邊欄的會話右鍵選單中加入複製工作目錄、在 Finder 或檔案總管中顯示、以其他應用程式開啟，以及永久刪除會話。懸浮資訊卡可顯示工作目錄和上次錯誤，已封存的會話可逐筆或批次刪除。從側邊欄「新增工作區」開啟「建立專案」，可加入多個來源資料夾並指定主要資料夾。移除專案前會先確認，不會刪除本機檔案或會話記錄。

在會話上按右鍵，將滑鼠移到「移至專案」，選擇目標即可移動。DSH 0.4 支援跨專案移動以及將未分組的會話歸類；這只會變更側邊欄的專案歸屬，不會更動會話的工作目錄或記錄。「未分組」右側的連結按鈕可批次歸類。

在支援此功能的 DSH 0.4 介面中，側邊欄的「新會話」預設不選專案，可以直接輸入，會話會放在「未分組」。從「選擇專案」可切換專案或選「不在專案中工作」；專案列右側的 ＋ 仍會在該專案中開始會話。

[![npm](https://img.shields.io/npm/v/dsh-session-menu?label=npm&color=%234D6BFE)](https://www.npmjs.com/package/dsh-session-menu)
[![license](https://img.shields.io/badge/license-MIT-%234D6BFE)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.0%2B%20%7C%200.3.x%20%7C%200.4-%234D6BFE)](https://github.com/deepseek-ai/deepseek-harness)

[English](README.en.md) | [简体中文](README.md) | **繁體中文**

[介面](#介面) · [安裝](#安裝) · [解除安裝](#解除安裝) · [自訂開啟方式](#自訂開啟方式)

</div>

## 介面

<table width="100%">
  <tr>
    <th width="50%">會話右鍵選單</th>
    <th width="50%">設定面板</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/11-menu-comparison.zh.png" width="400" alt="左側是 DSH 原生選單，右側是啟用會話選單外掛後的選單"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/08-settings.zh.png" width="400" alt="會話選單的設定面板"></td>
  </tr>
  <tr>
    <th>懸浮資訊卡</th>
    <th>逐筆和批次刪除封存會話</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/05-hover.zh.png" width="400" alt="會話懸浮資訊卡"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/06-bulk.zh.png" width="400" alt="封存會話的逐筆和批次刪除入口"></td>
  </tr>
  <tr>
    <th>永久刪除確認</th>
    <th>封存會話的操作</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/03-delete.zh.png" width="400" alt="永久刪除會話的確認視窗"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/04-row.zh.png" width="400" alt="封存會話在側邊欄的操作按鈕"></td>
  </tr>
  <tr>
    <th>編輯專案</th>
    <th>外掛程式頁面</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/09-project-folders.zh.png" width="400" alt="編輯專案的主要資料夾與其他資料夾"></td>
    <td align="center" valign="top"><img src="https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/10-installed-plugin.zh.png" width="400" alt="在已安裝外掛程式中顯示的會話選單"></td>
  </tr>
</table>

## 安裝

以下三種方式都會從 npm 安裝 `dsh-session-menu`。

### 在 DSH 介面中安裝（建議）

1. 開啟 DSH，點選側邊欄的 **外掛程式**。
2. 點選右上角的 **新增外掛程式**。
3. 輸入 `dsh-session-menu`，點選 **安裝**。
4. **重新啟動 DSH。**

### 請 Agent 安裝

在 DSH 中把下面這句傳給 Agent。

```text
請用外掛程式管理器安裝 dsh-session-menu，完成後提醒我重新啟動 DSH。
```

### 使用終端機安裝

```sh
dsh plugin --profile desktop add dsh-session-menu
```

將 `desktop` 換成你的 DSH profile 名稱，可在 `~/.dsh/profiles` 查看。安裝後請**重新啟動 DSH**。

## 解除安裝

開啟 **設定 → 外掛程式 → 已安裝**，點選 `dsh-session-menu` 旁的垃圾桶圖示並確認。

## 自訂開啟方式

要自訂「以其他應用程式開啟」的選單，可在 profile 的 `cordis.patch.yml` 加入下列設定。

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

每一項只會使用**第一個存在的路徑**。`config` 會取代整段設定。修改後請重新啟動 DSH。

## 授權條款

[MIT](LICENSE)
