<div align="center">
  <img src="resources/icon.png" alt="ChromaGrid 图标" width="84" height="84" />
  <h1>ChromaGrid</h1>
  <p><strong>多图海报无损色彩统一工作台（Web + 10MB 轻量桌面双栖版）</strong></p>
  <p>
    纯本地离线运行的 Float32 OKLab &amp; 33&sup3; 3D LUT 色彩对齐工具 &mdash; 零 AI 像素重绘、100% 保持文字线稿清晰度、透明底 PNG 抠图零渗色，支持纯浏览器直写本地目录及基于 <code>egoist/mygo</code> 打包的 ~10 MB 原生桌面端。
  </p>

  <p>
    <a href="https://github.com/FallingMY/chroma-grid/actions/workflows/ci.yml"><img src="https://github.com/FallingMY/chroma-grid/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
    <a href="https://github.com/FallingMY/chroma-grid/releases"><img src="https://img.shields.io/github/v/release/FallingMY/chroma-grid?include_prereleases&style=flat&color=222222" alt="Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-e5a93c?style=flat" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/OKLab-Float32%2033%C2%B3%20LUT-333333?style=flat" alt="OKLab Float32 33^3 LUT" />
    <img src="https://img.shields.io/badge/Desktop-MyGo%20(~10.6MB)-1e1e1e?style=flat" alt="MyGo Desktop" />
  </p>

  <p>
    <a href="./README.md">English</a> &middot; <strong>简体中文</strong> &middot; <a href="./CHANGELOG.md">更新日志</a>
  </p>
</div>

---

<p align="center">
  <img src="docs/assets/hero-studio.png" alt="ChromaGrid 主工作台 — 6 张异源海报素材在中性暗灰画布下实时色彩统一" width="100%" />
</p>

## 为什么做 ChromaGrid？

在单张海报中拼贴不同相机、不同光源环境拍摄的多张图片时，画面违和感来自四个明确维度：**黑白位不齐、反差跨度大、暗/亮部环境色偏冲突、主色相与饱和度打架**。

| 方案 | 保留文字与 1px 细线？ | 透明 PNG 抠图无损？ | 多图海报底色并排语境 | 导出 `.cube` 3D LUT | 本地离线与体积 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **生成式 AI 重打光** | 否（像素重绘易糊字） | 经常破坏边缘 | 单张为主 | 不支持 | 依赖云端/大显存 |
| **传统修图软件** | 需逐张手动调层 | 支持 | 来回切文档效率低 | 需手动配置 | 体积庞大 |
| **ChromaGrid** | **100% 确定性 $\mathbb{R}^3 \to \mathbb{R}^3$ 映射** | **严格 Straight-Alpha 隔离** | **实时换海报底色 &amp; 拖拽换位** | **一键标准 33&sup3; `.cube`** | **纯本地离线 (~10.6 MB)** |

---

## 核心特性

### 1. 双引擎色彩统一 + 无参考「共性均值」
* **模式 A — 影调三区自然对齐（默认主力）**：面向内容跨度极大的多图混排，优先保证自然不毁肤色。结合 **Fritsch–Carlson 单调三次样条（PCHIP）** 明度对齐（斜率锁 `[0.65, 1.5]` 防过曝反相）、**带黑白端点衰减的阴影/中间调/高光三区色偏对齐**（保护纯白底与黑字不被染脏）、**只压高不硬拔的饱和度上限软压缩**，以及可选的 **Soft OKLab 2D MKL 色相主轴收束**。
* **模式 B — 加权主色板重构（正定 3D TPS）**：通过幂次权重（$n_i^{0.35}$）确定性 K-Means++ 打破大面积纯色背景霸权，经明度加权匈牙利算法自动配对，再用**带纯黑/纯白与轻权重中性灰轴锚点的正定 3D 薄板样条（$K_{ij} = -r_{ij}$）**平滑重构整张图的主色系。
* **底部缩略图搁置栈（`⊘`）&amp; 全图共性均值**：任意图片（含参考图）点 `⊘` 或直接拖入底部搁置区即可移出海报排版并跳过批量导出；当参考图被搁置时，底部与面板顶部双端常驻琥珀色「仅作参考」缩略图锚点确保永不迷失。无参考图时亦可切「共性均值」向全组影调中位数收敛，再交由 Stage 3 统一推风格。

<p align="center">
  <img src="docs/assets/mode-b-swatch-mapper.png" alt="模式 B 交互式色块映射表与 Pin 锁定肤色/品牌色保护" width="100%" />
</p>

* **交互式色块映射（Swatch Mapper）**：点击任意色块的**锁图标（Pin）**即可零 AI 蒙版精准锁定肤色或品牌色（解锁后无损恢复原目标色）；支持重连任意参考色块、弹出拾色器自定义目标色，或停用单个控制点。

### 2. 0ms 原图对比、海报语境画布与聚焦卷帘视图
* **零延迟原图硬切**：按住 `Space` 或 `\` 瞬时对比原图（严禁淡入淡出干扰人眼色适应）。
* **真实海报拼贴语境与物理手势画布**：支持切换纯黑、暗灰、18% 中灰、纸白米色、纯白或任意 Hex 海报底色；统一 2D 扁平引擎驱动瀑布流 / 等宽网格 / 等高自适应行零黑闪无缝切换；支持抓点锚定摆锤倾角拖拽、所见即所得实时让位、拖入搁置与零色偏飞入动画、整卡右键菜单、`Ctrl/⌘+V` 剪贴板粘贴与可撤销原地二段删除。
* **透明通道铁律**：统计与聚类严格跳过 `alpha <= 0.05` 像素，渲染与导出全程非预乘直通变换，透明底 PNG 贴合任意底色零白边黑边。

<p align="center">
  <img src="docs/assets/focus-split-compare.png" alt="单图聚焦 Before / After 左右卷帘对比视图" width="100%" />
</p>

### 3. Go 多核原生并发直出、Web Worker 导出与中英双语界面
* **Go 侧多核原生导出（MyGo 桌面版）**：桌面端导入或拖入本地文件自动保留源路径，批量导出时前端仅传 430 KB 的 `33³` Float32 LUT 给 Go，Go 使用多核 Goroutine 并发解码 PNG/JPEG/WebP（含纯 Go EXIF 方向矫正）并保持 Straight-Alpha 无损直写目标目录，彻底规避大文件 Base64 传输瓶颈。
* **原生桌面整合、Brand Hub 与中英双语**：左上角 `ChromaGrid ▾` 聚合语言切换（`中文 / English`）、偏好设置、预设管理、指南与关于弹窗；macOS 提供实时双向同步的原生系统菜单栏，Windows 保持无窗口菜单栏的暗色原生窗体；支持文件夹拖入递归扫描、浏览器 File System Access 目录直写 / ZIP 兜底，以及一键 R-fastest 33&sup3; `.cube` 导出。

---

## 快速开始

### 环境要求
* **仅运行纯 Web 版**：Node.js 20+（pnpm / npm）或 [Bun](https://bun.sh/) 1.2+
* **运行与打包 MyGo 桌面版**：[Go](https://go.dev/) **1.27+** 与 [Bun](https://bun.sh/) 1.2+（Windows 11 内置 WebView2，macOS 内置 WKWebView）

### 纯 Web 浏览器模式
```bash
git clone https://github.com/FallingMY/chroma-grid.git
cd chroma-grid
bun install          # 或 pnpm install
bun run dev:web      # 启动本地服务 http://localhost:5179
```

### MyGo 轻量桌面模式与打包
```bash
bun install
go mod tidy
bun run generate     # 生成 Go -> TypeScript 类型绑定 (src/mygo.ts)
bun run dev          # 启动原生桌面窗口（热重载）
bun run build        # 编译绿色便携版 (~10.6 MB) 与 Windows 安装包 (~3.4 MB)
```

### 运行测试与校验
```bash
bun run test         # 运行 27 项色彩数学、引擎与 2D 布局单测
bun run typecheck    # TypeScript 严格类型校验
go vet ./...         # Go 后端静态检查
CGO_ENABLED=0 go test ./... # Go 原生导出与目录扫描单测
```

---

## 快捷键速查

| 快捷键 | 功能 |
| :--- | :--- |
| 按住 `Space` / `\` | 0ms 硬切对比原图 |
| `1` / `2` | 切换「影调三区」/「色板重构」 |
| `←` / `→` | 切换画布选中图或聚焦视图上下张 |
| 双击图片卡片 | 打开大图聚焦卷帘对比 &amp; 与参考图并排对照 |
| 双击任意滑块 | 瞬时重置为默认值 |
| `Shift` + 拖动滑块 | 0.25 倍高精度微调 |
| `Ctrl/Cmd + Z` / `Shift + Z` | 撤销 / 重做（支持 50 步历史） |
| `Shift + ?` | 打开帮助手册、快捷键速查与重播 5 步聚光灯引导 |

---

## 参与贡献与开源协议

欢迎提交 Issue 与 Pull Request，贡献规范见 [CONTRIBUTING.md](CONTRIBUTING.md)。

本项目基于 [MIT License](LICENSE) 开源。
