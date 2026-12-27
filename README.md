# AIGO Screen Pet

> 为 AIGO 水冷/机箱小屏定制的主题合集与独立桌面宠物。

本项目围绕 AIGO 桌面控制软件（AIGO.exe，1480×720 / 37:18 小屏）做了两部分扩展：

1. **自定义小屏主题**：在不修改 AIGO 原有主题的前提下，新增多套 1480×720 动态 HUD 主题，包含实时时间、日期、CPU/GPU 温度、占用率、功耗、频率、内存、存储、水泵/风扇转速、网速、历史曲线等控件。
2. **独立桌面宠物**：复用 AIGO 原版角色动画素材，重新实现一个轻量桌宠，加入“长时间没互动自动说话气泡”和“每小时饥饿 / 回收站投喂”玩法。

## 主题列表

  | 主题 | 预览 | 风格 |
  |---|---|---|
  | 赛博霓虹 | <img src="docs/screenshots/theme-neon.png" width="460"> | 赛博朋克 HUD |
  | 紫藤花信 | <img src="docs/screenshots/theme-wisteria.png" width="460"> | 粉紫唯美 |
  | 星月魔法阵 | <img src="docs/screenshots/theme-starlight.png" width="460"> | 魔法少女 |
  | 霓虹夏日 | <img src="docs/screenshots/theme-neon-summer.png" width="460"> | 蒸汽波 / 复古动画 |


所有主题均为追加式安装，不覆盖原主题，可在 AIGO 主题列表中随时切换和回退。


## 桌面宠物

- 基于 AIGO 原版 18 套 APNG 动作（开心、眨眼、委屈、睡觉、走路等）
- 5 分钟没有互动 → 头顶弹出随机说话气泡，文案可自定义
- 10 分钟没有互动 → 进入睡觉状态，点击唤醒
- 每 1 小时进入饥饿状态：
  - 回收站非空 → “正在吃饭”（开心动画 + 饭团动画 + 气泡）
  - 回收站被清空 → 回到饥饿状态
- 把文件或文件夹拖到桌宠身上 → 移入回收站（可恢复）并立即投喂
- 右键菜单：查看状态、重置饥饿计时、编辑说话文案、退出
- 支持 Windows 开机自启

## 适配环境

- AIGO 桌面端：AIGO.exe 1.5.8（Electron）
- 小屏分辨率：1480×720（比例 37:18）
- 桌宠运行环境：Windows 10 / 11，.NET Framework 4.x（WPF）

## 技术栈

- 主题：AIGO `store.json` 主题数据结构（OSD 控件 + 背景素材）、Node.js + sharp 生成背景与预览
- 桌宠：C# WPF（.NET Framework 4.x），APNG 逐帧播放、Win32 API、`SHQueryRecycleBin`、`Microsoft.VisualBasic.FileIO` 回收站操作


## 声明

- 本项目仅用于个人学习与设备定制。
- AIGO 软件名称、原版角色 APNG 动画和原版背景素材的版权归 AIGO 所有；
- 使用主题或桌宠前请自行备份 AIGO 的配置（`%APPDATA%\aigo\store.json`）。
