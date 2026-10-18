# 截图（README 直接引用这些文件名）

这里现在是**从设计稿渲染的图**，不是实机截图。出图办法、参数、坑都在
[`../prototype/README.md`](../prototype/README.md)；一句话版本：

```bash
python3 prototype/render.py            # 全部重出
python3 prototype/render.py --check    # 只对比，不覆盖
```

| 文件名 | 截什么 | 来源面板 |
|---|---|---|
| `01-states.{zh,en}.png` | 会话行行首的状态点（跑动 / 待回复 / 完成未读 / 标记未读 / 报错 / 默认） | `?panel=states` |
| `02-menu.{zh,en}.png` | 右键菜单改造前 / 改造后（含展开的「打开方式」二级菜单） | `?panel=menu` |
| `03-delete.{zh,en}.png` | 永久删除的二次确认弹窗 | `?panel=delete` |
| `04-row.{zh,en}.png` | 归档行的一键删除 + 归档行的右键菜单 | `?panel=row` |
| `05-hover.{zh,en}.png` | 悬浮卡里的会话信息 | `?panel=hover` |
| `06-bulk.{zh,en}.png` | 「工作区」标题行的批量删除入口 | `?panel=bulk` |
| `07-plugin.{zh,en}.png` | 设置 → 插件 → 已安装 列表里的一行 | `?panel=plugin` |
| `08-settings.{zh,en}.png` | 设置页里的「会话菜单」八项开关（含二级折叠） | `?panel=settings` |

中文与繁体共用 `.zh.png`（截图里的中文对两边都成立）；英文用 `.en.png`。

## 两条必须记住的规矩

1. **三份 README 里的图片地址必须是绝对 URL**：
   `https://raw.githubusercontent.com/big-head-pigeon/dsh-session-menu/main/assets/xxx.png`。
   写成相对路径的话，GitHub 上能看，**npm 页面上全是碎图**（npm 的 tarball 里没有 `assets/`）。
2. **换图可以只推自己仓库**，不用再给插件市场提 PR —— 市场的截图有两套来源：
   优先读仓库根目录的 [`screenshots.json`](../screenshots.json)（现在声明了 6 张英文图），
   没有才从 README 里抓。所以改了 `assets/` 里的图，顺手看看 `screenshots.json` 要不要跟着换。

要换成实机截图也可以：用同名文件覆盖即可（尺寸别差太多，README 里是按宽度铺满显示的）。
