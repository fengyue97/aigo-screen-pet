# 主题说明

所有主题都按 AIGO 1.5.8 的 `store.json` 主题结构制作，尺寸 1480×720（比例 37:18），编辑器画布 592×288。

## 收录主题

| 目录 | 主题名 | 背景来源 | 控件数 |
|---|---|---|---|
| `neon/` | 赛博霓虹 | 原创 PNG 背景 `bg_neon.png` | 50 |
| `wisteria/` | 紫藤花信 | `{AIGO_DIR}` 下的原版动态背景 `2025-12-22_12-45-07-181.mp4` | 23 |
| `maid/` | 女仆终端 | `{AIGO_DIR}` 下的原版动态背景 `2025-12-22_14-00-47-888.mp4` | 16 |
| `starlight/` | 星月魔法阵 | 原创 PNG 背景 `bg_starlight.png` | 24 |
| `neon-summer/` | 霓虹夏日 | 原创 PNG 背景 `bg_neon_summer.png` | 25 |

## 安装方式

推荐使用仓库根目录的安装脚本（先完全退出 AIGO）：

```powershell
node tools/install_themes.mjs --aigo "D:\sotfware\AIGO"
```

安装脚本会：

1. 备份 `%APPDATA%\aigo\store.json` 为 `store.json.bak-时间戳`
2. 复制本仓库自制背景图到 `%APPDATA%\aigo\media\theme\`
3. 把主题追加到 `customizationTheme`（按主题 `id` 更新，不影响原有主题）
4. 可选 `--apply "赛博霓虹"` 直接切换当前主题（否则在 AIGO 主题列表里手动选择）

重新打开 AIGO 后，在主题/我的主题列表中选择新主题并点击“应用主题”即可。

## 主题内文件

- `theme.json`：AIGO 主题配置（含 OSD 控件、预览图 base64）
- `bg_*.png / bg_*.svg`：原创主题背景图及 SVG 源
- `osd_*.png`：592×288 OSD 预览叠加层
- `anime/build_anime_themes.mjs`：四套二次元主题的生成脚本（依赖 `sharp`）
- `neon/build_theme.mjs`：赛博霓虹的生成脚本（依赖 `sharp`）

## 说明

- `wisteria` 和 `maid` 的背景指向 AIGO 安装目录中的原版动态视频，仓库不包含原版视频文件；请确保本机安装了 AIGO 1.5.8。
- `theme.json` 中的 `{AIGO_DIR}` 占位符由 `tools/install_themes.mjs` 自动替换为你的 AIGO 安装路径。
- 自制主题背景（赛博霓虹、星月魔法阵、霓虹夏日）由本仓库脚本原创生成。
