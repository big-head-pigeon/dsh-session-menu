# 设计稿（README 里那些图的来源）

`prototype.html` 是一个**静态 HTML 设计稿**，照着真机 DSH 界面 1:1 摆出来的：
`assets/` 里所有 README 用图都是从它渲染的，不是实机截图。

改真机界面之后，这里要跟着改，再重新出图；两边不一致时，以**真机**为准。

## 先看它在浏览器里长什么样

```bash
open "prototype/prototype.html"                          # 全部面板竖着排
open "prototype/prototype.html?panel=menu&bare=1&lang=en" # 只看菜单面板、英文、去掉注解
```

| 参数 | 作用 |
|---|---|
| `?panel=<id>` | 只显示一块面板（见下表；不写就全部显示） |
| `?bare=1` | 去掉标题、说明段落、右侧注解、图例 —— **出图必须带**，否则图里会有不是产品界面的字 |
| `?lang=en` | 演示区文案换英文；不写或写别的值就用中文 |

面板 id：`states` `menu` `delete` `row` `hover` `plugin` `settings` `bulk`。

## 重新出图

```bash
python3 prototype/render.py                 # 全部重出，写进 ../assets
python3 prototype/render.py --only menu     # 只重出一块
python3 prototype/render.py --check         # 只渲染做对比，不覆盖（看有没有跑偏）
python3 prototype/render.py --scale 4 --out /tmp/promo   # 4 倍像素、输出到别处（做宣传图用）
```

脚本做的事：无头 Chrome 3 倍像素截图（窗口 1000×1000，透明底）→ 按角像素自动裁掉四周空白 →
写进 `../assets/<面板名>.<zh|en>.png`。

- 脚本在 `prototype/render.py`，面板与文件名的对应关系写在 `PANELS` 里；
  **改文件名要连着改三份 README 和 `assets/README.md` 的引用**。
- `--check` 报「尺寸变了」几像素是正常的：稿子里有 JS 定位的元素（菜单二级、悬浮卡），
  渲染会有微小浮动；差几十像素以上才说明真改了东西。
- 依赖：Chrome（或 Chromium/Edge）、Python 3 + Pillow。都不在的话脚本会直接报错退出。

## 改稿时的坑（都踩过）

1. **`[data-icon]` 只填充空元素**。图标要放在自己的 `<span class="ni">` 里，
   直接写在有文字的行上不会渲染。
2. **菜单二级不是 CSS 写死的位置**。`top` 由脚本按被 hover 的那一行的 `offsetTop` 算，
   别去改 CSS 里的固定值。
3. **开关的配色是量出来的，不是挑的**：开 = 白轨道 `#f7f8f9` + 深色圆钮 `#0e1014`（偏右），
   关 = 中灰轨道 `#4e4e50` + 浅灰圆钮 `#aeb4b9`（偏左）；设置对话框底色 `#2c2c2e`。
   真机改了配色，这里要重新量一遍（找张真机截图取色，别凭印象）。
4. **应用图标在 `prototype/app-icons/`**，是从真机上用 `NSWorkspace.iconForFile` 抠出来的，
   文件名对应应用路径；换机器做图时这几个图标要重新抠。
5. **在对话里发预览图要换新文件名**（比如 `preview-figs/xxx-<时间戳>.png`）：客户端按文件名缓存，
   同名文件换了内容也还是显示旧图。`preview-figs/` 已在 `.gitignore` 里。

## 做宣传素材（自媒体用）

- 想要更高清的图：`--scale 4`（甚至 `6`），配 `--out /tmp/promo`，不动 `assets/`。
- 想要某一屏单独一张：`--only <面板>`。
- 想要中文 / 英文 / 两种都要：默认两种都出；`--lang zh` 只出中文。
- **视频目前没有流水线**：这个稿子是静态 HTML，录视频要么用真机录屏，要么在浏览器里手动操作这个稿子录。
  真要做自动化视频，得单独做一轮（不在现在的待办里）。
