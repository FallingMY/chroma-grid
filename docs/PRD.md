# 产品需求文档（PRD）：多图海报无损色彩统一工作台（ChromaGrid / PaletteSync）

**文档用途**：面向研发与 AI Coding Agent 的可执行规格说明书

**核心定位**：纯本地离线运行的现代 Web 图形化色彩统一工具。专为平面海报、多图拼贴与视觉排版设计，通过纯数学色彩空间变换实现多张异源照片的影调与色系对齐，**严禁任何像素级内容重绘或清晰度损耗**。

---

## 1. 产品目标与边界

### 1.1 核心痛点与目标

在单张海报中并置多张不同拍摄环境、光照或来源的图片时，画面违和感主要源于四个维度：**黑/白位不齐、对比度跨度大、暗/亮部环境色偏冲突、主色相与饱和度打架**。本工具提供“**单图基准预处理 → 双模式色彩对齐（影调三区 / 色板 TPS 重构）→ 全局风格定调 → 原分辨率 / 3D LUT 导出**”的一体化可视化工作流，让用户在海报底色语境下实时比对多图并排观感。

### 1.2 明确的非目标（Non-Goals）

* **不做像素重绘与生成式 AI**：不引入扩散模型、重打光或局部修补，所有像素变换必须为确定性的 $\mathbb{R}^3 \to \mathbb{R}^3$ 颜色映射，确保 100% 保留文字、线稿与高频细节。
* **不做全功能修图软件**：不提供画笔蒙版、液化、降噪、锐化、局部选区或图层混合排版功能。
* **不做云端服务**：所有图像解码、统计计算与导出均在本地浏览器完成，零数据上传。

---

## 2. 系统架构与技术约束

### 2.1 推荐技术栈（纯前端离线架构）

* **应用框架**：Vite + React 18+ + TypeScript（严格模式）+ Tailwind CSS + Zustand（状态管理）。
* **核心算法层（`src/core/color/`）**：纯 TypeScript 无 DOM 依赖模块，独立可测。所有色彩运算统一在 **Float32 Linear RGB / OKLab** 空间执行，严禁阶段间截断回 8-bit sRGB。
* **实时渲染引擎**：WebGL2（利用原生 `RGBA16F` 3D Texture 实现硬件三线性插值），将完整调色管线实时烘焙为 **$33 \times 33 \times 33$ 3D LUT**，确保同屏 20+ 张图片拖拽滑块保持 60fps。
* **并发与大文件处理**：
  * **代理图机制（Proxy）**：导入图片时立即生成长边不超过 `1024px` 的 Canvas/ImageBitmap 代理图用于实时预览与颜色统计；原始文件以 `File` / `Blob` 引用暂存，不常驻显存。
  * **原分辨率导出**：通过 Web Worker **串行逐张**解码原图，使用 CPU Float32 三线性插值应用同一张 $33^3$ LUT，生成输出 Blob 后立即释放内存，规避 WebGL 最大纹理尺寸限制与 OOM。

### 2.2 透明通道（Alpha）铁律

海报素材常包含透明底 PNG 抠图：

1. **统计隔离**：Stage 1 自动分析、Stage 2 分位统计与 K-Means++ 聚类必须跳过 `alpha <= 0.05` 的透明像素，防止透明底色（常见为预乘黑或白）污染色板与影调。
2. **无损透传**：渲染与导出全程在非预乘（Straight Alpha）空间变换 RGB，保持原始 Alpha 通道 100% 不变。

---

## 3. 核心色彩管线与算法规格

整条管线由四个串联阶段组成，最终统一烘焙为每张图片独立的 $33^3$ 3D LUT：

```text
Input sRGB (0..1)
  ──► [Decode to Linear RGB & OKLab Float32]
  ──► Stage 1: 单图基准归一化 (Per-Image Pre-Normalize)
  ──► Stage 2: 双模式核心对齐引擎 (Tonal-Zone / Palette-TPS)
  ──► Stage 3: 全局风格定调 (Global Master Grade)
  ──► Stage 4: OKLab 保色相色域软回缩 (Gamut Soft-Clip)
  ──► [Encode to sRGB (0..1)]
```

> **依赖刷新规则**：Stage 2 的所有图像统计（影调分位、三区均值、K-Means 聚类色板）**必须基于 Stage 1 处理后的代理图像素**计算。修改某张图的 Stage 1 参数时，需防抖（如 150ms）重算该图的 Stage 2 统计；若该图被设为全局参考图，则触发所有目标图的 Stage 2 重映射。

### 3.1 基础色彩空间转换

严格遵循 Björn Ottosson 标准 **OKLab** 规范（sRGB 分段 Gamma 解码 → Linear sRGB → LMS → 立方根 $l', m', s'$ → OKLab $L \in [0,1], a, b$）。

---

### 3.2 Stage 1：单图基准归一化（Per-Image Pre-Normalize）

用于在色彩匹配前消除单张图片的极端曝光或白平衡硬伤。

* **手工微调参数**（每张图独立）：
  * `exposure`（$-2.0 \sim +2.0$ EV）：在 Linear RGB 空间执行 $C \leftarrow C \cdot 2^{\text{exposure}}$。
  * `blacks` / `whites`（$-0.5 \sim +0.5$）：在 OKLab $L$ 轴对暗部与亮部端点进行平滑曲线重映射。
  * `temp` / `tint`（$-1.0 \sim +1.0$）：在 OKLab $b$（黄蓝）与 $a$（绿品）轴施加轻度白平衡偏移（或在 Linear LMS 空间做 Bradford/Von Kries 缩放，推荐 LMS 缩放以保护高光自然度）。

* **一键“自动预拉齐（Auto Pre-Normalize）”开关**：
  * 仅在用户开启时叠加计算：① 温和灰世界（Gray-World，限制最大修正幅度以防单色主体误伤，仅对齐 50% 偏移量）；② 将有效像素 $L$ 的 1% 与 99% 分位轻度拉向合理工作区间（如 $[0.03, 0.97]$，最大增益受限，避免强行拉爆低对比氛围图）。

---

### 3.3 参考基准源（Reference Source）

支持两种参考基准模式：

1. **指定参考图（Single Reference）**：指定画布内某一张图（或单独上传的风格参考图）作为目标分布。
2. **全图共性均值（Collective Consensus）**：无需指定单张参考图。系统自动计算所有已勾选参与对齐的图片在 Stage 1 之后的**影调分位中位数**与**三区色偏中位数**作为虚拟参考，让所有图片向“平均干净状态”收敛，随后完全交由 Stage 3 统一推风格。*(注：Mode B 色板重构仅在存在显式参考图或用户手选目标色板时启用。)*

---

### 3.4 Stage 2A：模式 A — 影调三区匹配（Natural Tonal-Zone）

针对“内容跨度极大的多图混排，优先保证自然不毁肤色”的核心默认模式。

1. **明度轴（$L$）软对齐**：
   * 分别统计参考图与目标图有效像素在 $L$ 轴的 $2\%$（黑点 $L_{02}$）、$50\%$（中灰 $L_{50}$）、$98\%$（白点 $L_{98}$）分位。
   * 构造单调平滑映射曲线（如单调三次样条或三段式分段幂函数），将目标图的 $(L_{02}, L_{50}, L_{98})$ 向参考图靠拢，再按滑块 `lumaStrength`（$0 \sim 1$）与原 $L$ 线性插值。
   * **防极端拉扯护栏**：单张图的黑/白位拉伸斜率限制在 $[0.65, 1.5]$ 内，防止把夜景硬拉成白昼或把白底图拉灰。

2. **三区平滑权重切分**：
   对于任意像素明度 $L \in [0, 1]$，定义平滑过渡权重（满足 $w_S + w_M + w_H = 1$）：

   $$w_S(L) = \text{smoothstep}(0.55, 0.05, L), \quad w_H(L) = \text{smoothstep}(0.45, 0.95, L), \quad w_M(L) = 1 - w_S(L) - w_H(L)$$

3. **三区色偏对齐**：
   * 统计参考图与目标图时，**排除死黑与过曝像素**（仅统计 $0.03 \le L \le 0.97$）。
   * 按权重 $w_S, w_M, w_H$ 分别计算两图在阴影、中间调、高光区的加权均值色度 $(\bar{a}_k, \bar{b}_k)$，得到偏移量 $\Delta \mathbf{c}_k = \bar{\mathbf{c}}_{k,\text{ref}} - \bar{\mathbf{c}}_{k,\text{src}}$（$k \in \{S, M, H\}$）。
   * 应用时按当前像素权重混合偏移，并分别乘以独立强度 `shadowTintStrength`、`midtoneTintStrength`、`highlightTintStrength`（默认 $0.6, 0.4, 0.6$）。

4. **饱和度上限压齐（Chroma Ceiling）**：
   * 计算色度 $C = \sqrt{a^2 + b^2}$。统计参考图与目标图有效像素的 $90\%$ 分位色度 $C_{90,\text{ref}}$ 与 $C_{90,\text{src}}$。
   * 仅当 $C_{90,\text{src}} \gt C_{90,\text{ref}}$ 时，对目标图超出柔和膝点（如 $0.6 \cdot C_{90,\text{ref}}$）的高饱和像素执行软压缩（Reinhard/Tanh 软拐点曲线），按 `chromaCeilingStrength`（默认 $0.7$）控制。**只压高、不硬拔低饱和图片**。

---

### 3.5 Stage 2B：模式 B — 色板聚类与正则化 TPS 重构（Deep Palette Refactoring）

针对“希望打破面积比例限制、定向统一多图主色系并手动保护局部色彩（如肤色）”的进阶模式。

1. **前置影调可选开关**：默认复用 Stage 2A 的明度轴对齐（`preLumaStrength`，默认 $0.5$），确保明暗结构先对齐再做色系重构。
2. **防面积霸权的色板提取（K-Means++）**：
   * 将代理图有效像素量化至 $32 \times 32 \times 32$ 颜色网格，统计每格像素频次 $n_i$，赋予幂次衰减权重 $w_i = n_i^{0.35}$（压低大面积纯色背景的话语权）。
   * 在 OKLab 空间执行加权 **K-Means++**，提取 $K$ 个主色簇（$K \in [3, 8]$，默认 $5$）。

3. **最优二分自动配对（Hungarian Algorithm）**：
   * 在源色板 $\{s_i\}$ 与参考色板 $\{t_j\}$ 之间构造代价矩阵，**加大明度权重以防明暗倒挂**：

     $$D_{ij} = \sqrt{2.0\,(L_{s_i} - L_{t_j})^2 + (a_{s_i} - a_{t_j})^2 + (b_{s_i} - b_{t_j})^2}$$

   * 使用匈牙利算法求解最小总代价匹配作为默认连线。

4. **用户交互干预（核心防翻车机制）**：
   * **锁定（Pin）**：用户点击源色块上的锁图标，将该控制点目标强制设为自身（$t_i = s_i$），实现零 AI 模型的肤色/品牌色精准保护。
   * **重连 / 改色**：支持将源色块拖拽指向参考色板中的任意色块，或直接弹出拾色器自定义目标色。
   * **禁用（Mute）**：移除该对控制点，不参与样条拟合。

5. **带固定锚点的 3D 正则化薄板样条（Regularized 3D TPS）**：
   * 为防止中性灰漂移和空间震荡，在有效控制点集合中**自动追加固定边界锚点**（位移 $\Delta = 0$）：纯黑 $[0,0,0]$、纯白 $[1,0,0]$；提供「锁定中性灰轴」开关（默认开启，额外在 $[0.25,0,0], [0.5,0,0], [0.75,0,0]$ 插入轻权重零位移锚点）。
   * 采用**残差位移形式**（$f(\mathbf{x}) = \mathbf{x} + \mathbf{g}(\mathbf{x})$，令目标 $\mathbf{Y}_i = \mathbf{t}_i - \mathbf{s}_i$），使用 3D 双调和核 $\phi(r) = r = \Vert{}\mathbf{x}_i - \mathbf{x}_j\Vert{}_2$，求解线性方程组：

     $$\begin{bmatrix} K + \lambda I & P \\ P^T & 0 \end{bmatrix} \begin{bmatrix} W \\ A \end{bmatrix} = \begin{bmatrix} Y \\ 0 \end{bmatrix}$$

     其中 $P_i = [1, L_i, a_i, b_i]$，$\lambda \in [0.005, 0.5]$ 为界面暴露的「映射平滑度（Smoothness）」滑块（严禁为 0）。矩阵维度仅约 $12 \times 12$，高斯消元/LU 分解在 JS 主线程耗时小于 0.1ms。
   * 最终输出按 `paletteStrength`（$0 \sim 1$）与前置结果混合，并支持开启「仅迁移色度（Luma Preserve）」选项（仅应用 $\Delta a, \Delta b$，忽略 $\Delta L$）。

---

### 3.6 Stage 3：全局风格定调（Global Master Grade）

所有图片完成各自对齐后，同步叠加的全局调色层：

* **全局色温 / 色调偏移**（`globalTemp`, `globalTint`）：在 OKLab $(b, a)$ 轴统一注入冷暖倾向。
* **双色调（Split Toning）**：分别指定阴影倾向色（Hue + Strength）与高光倾向色（Hue + Strength），按平滑明度权重注入。
* **全局黑位抬升（Matte / Fade）**（$0 \sim 0.15$）：将暗部最低 $L$ 平滑抬升至指定灰阶，极速统一不同材质照片的暗部观感。
* **全局对比度（Contrast）**与**全局饱和度（Saturation）**：围绕中灰 $L=0.5$ 的 S 曲线对比度，以及色度半径缩放。

---

### 3.7 Stage 4：保色相色域软回缩与 `.cube` 导出规范

1. **OKLab 色域软裁剪**：转回 Linear sRGB 时，若任一通道超出 $[0, 1]$，采用 Björn Ottosson 解析色域边界算法，**保持 $L$ 与色相角 $h = \text{atan2}(b, a)$ 不变**，将色度 $C$ 柔和压缩至当前 $L$ 切面的合法 sRGB 边界内，杜绝高光荧光黄或蓝色发紫。
2. **Adobe `.cube` 3D LUT 导出规范**：
   * 支持为当前选中图片导出完整管线烘焙后的标准 33 点 `.cube` 文件（兼容 PS / Affinity Photo / AE / DaVinci）。
   * **必须严格遵守 R-fastest 循环顺序**（外层 `b = 0..32`，中层 `g = 0..32`，内层 `r = 0..32`），头部包含 `TITLE`、`LUT_3D_SIZE 33`、`DOMAIN_MIN 0.0 0.0 0.0`、`DOMAIN_MAX 1.0 1.0 1.0`，数值保留 6 位小数。

---

## 4. 核心数据模型（TypeScript Schema）

```typescript
export type MatchMode = 'tonal' | 'palette';
export type ReferenceMode = 'single-image' | 'consensus';

export interface Vec3 {
  0: number; // L (0..1) or R
  1: number; // a or G
  2: number; // b or B
}

export interface Stage1Params {
  autoPreNormalize: boolean;
  exposure: number; // -2.0 ~ 2.0
  blacks: number;   // -0.5 ~ 0.5
  whites: number;   // -0.5 ~ 0.5
  temp: number;     // -1.0 ~ 1.0
  tint: number;     // -1.0 ~ 1.0
}

export interface TonalMatchParams {
  lumaStrength: number;          // 0 ~ 1, default 0.5
  shadowTintStrength: number;    // 0 ~ 1, default 0.6
  midtoneTintStrength: number;   // 0 ~ 1, default 0.4
  highlightTintStrength: number; // 0 ~ 1, default 0.6
  chromaCeilingStrength: number; // 0 ~ 1, default 0.7
}

export interface SwatchMapping {
  id: string;
  sourceLab: Vec3;
  targetLab: Vec3;       // 自动匹配或用户指定
  refSwatchIndex: number | null; // null 表示自定义色或已锁定
  pinned: boolean;       // true 时强制 targetLab = sourceLab
  enabled: boolean;      // false 时不参与 TPS 求解
}

export interface PaletteMatchParams {
  kCount: number;           // 3 ~ 8, default 5
  preLumaStrength: number;  // 0 ~ 1, default 0.5 (复用 2A 明度对齐)
  smoothnessLambda: number; // 0.005 ~ 0.5, default 0.05
  preserveNeutralAxis: boolean; // default true
  chromaOnly: boolean;      // default false
  strength: number;         // 0 ~ 1, default 0.8
  mappings: SwatchMapping[];
}

export interface GlobalGradeParams {
  temp: number;              // -1.0 ~ 1.0
  tint: number;              // -1.0 ~ 1.0
  contrast: number;          // -1.0 ~ 1.0
  saturation: number;        // -1.0 ~ 1.0
  matteFade: number;         // 0 ~ 0.15
  splitShadowHue: number;    // 0 ~ 360
  splitShadowStrength: number; // 0 ~ 0.3
  splitHighlightHue: number; // 0 ~ 360
  splitHighlightStrength: number; // 0 ~ 0.3
}

export interface ImageItem {
  id: string;
  name: string;
  file: File;                // 原始文件引用，仅导出时解码
  naturalWidth: number;
  naturalHeight: number;
  hasAlpha: boolean;
  proxyBitmap: ImageBitmap;  // 长边 <= 1024px，用于渲染与统计
  includedInMatch: boolean;  // 是否参与匹配与导出
  stage1: Stage1Params;
  // 单图可覆盖全局 Stage 2 强度的乘数或独立参数
  matchStrengthOverride: number | null; // null 表示跟随全局
  paletteOverrides: SwatchMapping[] | null; // 针对该图的色块微调
}

export interface ProjectState {
  images: ImageItem[];
  selectedImageId: string | null;
  referenceMode: ReferenceMode;
  referenceImageId: string | null;
  matchMode: MatchMode;
  tonalParams: TonalMatchParams;
  paletteParams: Omit<PaletteMatchParams, 'mappings'>;
  globalGrade: GlobalGradeParams;
  canvasSettings: {
    bgColor: string;         // 海报底色预览，默认 #18181B，支持任意 Hex 拾色
    gridColumns: number;     // 2 ~ 6 或自适应瀑布流
    gapPx: number;           // 0 ~ 48px
    showOriginalHold: boolean;
  };
}
```

---

## 5. 界面布局与核心交互设计

整体采用**现代暗色中性灰工业风 UI**（中性灰底色 `#121214` / `#1A1A1E`，避免界面自身带色偏干扰肉眼判断色彩）。

### 5.1 三栏式工作台布局

* **顶部工具栏（Header，48px）**：
  * 左侧：导入图片按钮（支持多选/拖拽）、清空画布。
  * 中部：参考源切换（`指定参考图` / `全图共性均值`）、核心模式切换分段器（`影调三区` / `色板重构`）。
  * 右侧：按住对比原图按钮（快捷键 `Space` 或 `\`）、**海报底色拾色器**（预设黑/白/中性灰 + 自定义 Hex）、网格列数与间距调节、导出按钮组（`批量导出原图 ZIP` / `导出选中图 .cube LUT`）。

* **中央画布区（Poster Grid Stage）**：
  * **核心视图（海报网格拼贴视图）**：以用户设定的海报底色为背景，将所有图片按可控间距并排渲染，直接模拟放进海报后的视觉融合度。
  * **卡片交互**：
    * 悬停卡片右上角显示快捷操作：`设为参考图（星标）`、`单图原图对比`、`聚焦放大`、`删除`。
    * 参考图卡片边缘带醒目标签（`REF`），点击任意卡片即选中为当前焦点图（右侧 Stage 1 与色块映射自动切换至该图）。
  * **聚焦对比视图（Focus View）**：双击任意卡片进入单图大图模式，支持左右卷帘（Before / After Split Slider）及原图与参考图并排对照。

* **右侧控制面板（Inspector，340px，可折叠）**：
  采用清晰的三段式手风琴或顶部分段导航，严格映射管线顺序：
  1. **① 单图预处理（作用于当前选中图）**：一键“自动预拉齐”开关 + 曝光/黑位/白位/色温/色调滑块 + `应用到全部` / `重置单图` 按钮。
  2. **② 色彩统一（Stage 2）**：
     * 处于**影调三区模式**时：展示明度对齐、暗/中/亮三区色偏、饱和度上限压齐 5 个核心滑块，以及“单图总强度覆盖”滑块。
     * 处于**色板重构模式**时：
       * 顶部展示「色板数量 $K$」、前置明度强度、平滑度 $\lambda$、锁定中性灰轴、仅迁移色度、总强度滑块。
       * **核心组件：交互式色块映射表（Swatch Mapper）**：左列为当前选中图的提取色块，右列为映射的目标色块，中间以连线/箭头表示。每行提供三个极简动作：**点击锁图标锁定原色（Pin）**、**点击右侧色块切换参考色或自选色**、**开关禁用该色块**。底部提供 `重置自动配对` 按钮。
  3. **③ 全局定调（Stage 3，作用于全部图片）**：全局色温/色调、对比度、饱和度、黑位抬升（Fade）、双色调（阴影/高光色轮或色相条 + 强度）+ `重置全局` 按钮。

---

## 6. 性能、异常处理与边界条件

| 边界场景 | 必须执行的兜底处理 |
| --- | --- |
| **纯色图 / 极低对比图** | 统计 $L_{98} - L_{02} \lt 0.01$ 时跳过明度拉伸（避免除零产生 `NaN`）；K-Means 有效聚类数不足 $K$ 时自动降级实际簇数，不抛出异常。 |
| **纯黑白灰度图** | 检测到 $C_{90,\text{src}} \lt 0.01$ 时，默认不强行在 Mode A 注入剧烈色偏（仅保留 Stage 3 全局双色调与黑位对齐），或允许用户显式调高色偏强度上色。 |
| **TPS 矩阵病态 / 重复控制点** | 构建 TPS 矩阵前，对距离小于 `1e-4` 的重合控制点执行去重合并；强制保证 $\lambda \ge 0.005$，LU 分解检测主元接近 0 时自动增大 $\lambda$ 重试并回退至平滑解。 |
| **批量导出 30 张 4K 大图** | 导出前展示进度条（`正在处理 4/30...`），Web Worker 串行处理单张图，每张编码为 PNG/JPEG（可选格式与质量）写入流式 ZIP（如 `fflate`）后显式释放 `ImageBitmap.close()` 与临时 `TypedArray`。 |
| **EXIF 方向与色域** | 使用 `createImageBitmap(file, { imageOrientation: 'from-image' })` 避免竖拍手机照片倒置；显式提示输入按 sRGB 解码。 |
| **WebGL2 上下文丢失** | 监听 `webglcontextlost` 并自动重建 LUT 纹理，或在不支持 WebGL2 的极端环境降级至 OffscreenCanvas CPU 渲染代理图。 |

---

## 7. 分阶段实施路线与验收标准

建议按以下三个里程碑拆解给开发任务，**严禁在 M1 数学核未验收前堆砌复杂 UI**：

### Milestone 1：核心数学引擎 + 基础工作台闭环（MVP）

* **交付内容**：
  * `src/core/color/`：OKLab 双向变换、Stage 1、Stage 2A（影调三区 + 饱和度上限压齐）、Stage 3、Stage 4 色域软回缩、$33^3$ 3D LUT 生成器与单元测试。
  * WebGL2 3D LUT 实时渲染组件与代理图加载器。
  * 基础三栏 UI（拖入多图、指定参考图、海报底色切换、网格并排对比、按住看原图）。
  * Web Worker 原分辨率批量导出（支持保持 PNG 透明通道）。

* **验收标准（AC）**：
  1. OKLab 往返转换误差（`sRGB → OKLab → sRGB`）全色域最大绝对误差小于 `1e-5`。
  2. 导入 10 张 4K 照片（含 2 张透明底 PNG 抠图），拖拽任意全局/单图滑块帧率稳定在 55fps 以上，透明区域无黑边/白边渗色。
  3. 导出原图与原始图片分辨率 100% 一致，透明 PNG 保持透明通道，高频文字边缘无模糊重绘。

### Milestone 2：模式 B（色板聚类 + 正则化 TPS）与交互式色块映射

* **交付内容**：
  * 频次幂次加权 K-Means++ 色板提取器、明度加权匈牙利匹配器、带边界锚点的残差 3D TPS 求解器。
  * 右侧面板交互式色块映射组件（锁定 Pin、重连参考色、自定义目标色、禁用、重置）。

* **验收标准（AC）**：
  1. 在包含大面积纯蓝背景的参考图与室内人像目标图之间切换至 Mode B：默认开启「锁定中性灰轴」时，纯白/纯黑/灰卡区域无肉眼可见偏色。
  2. 锁定人像目标图中的肤色色块后，大幅改变其他色块的目标色，肤色区域保持自然稳定且与周围过渡无色带断层。
  3. 拖动平滑度 $\lambda$ 从 `0.005` 到 `0.5` 时画面连续平滑变化，绝不出现 `NaN` 黑块或花屏。

### Milestone 3：专业工作流增强与工程打磨

* **交付内容**：
  * 「全图共性均值（Collective Consensus）」无参考图收敛模式。
  * 单图双击聚焦视图 + 左右卷帘（Before/After Split）对比。
  * 标准 33 点 `.cube` 3D LUT 导出（R-fastest 排序）。
  * 预设参数保存/导入（JSON 格式）与操作重置。

* **验收标准（AC）**：
  1. 导出的 `.cube` 文件导入 Photoshop（颜色查找调整层）或 Affinity Photo（LUT 调整层）后，与本工具内预览色彩视觉完全一致（无 R/B 通道互换或网格错乱）。
  ---

## 8. v1.1 工程与算法修订决议（执行基准）

以下修订高于前文草案，作为研发实现的最终契约：

1. **交付架构（Web-First + `HostBridge` 抽象）**：
   * 首发以纯本地离线 Web 应用（Vite + React 18 + TS Strict）交付，并通过 `src/bridge/hostBridge.ts` 抽象所有文件读写/目录选择逻辑。
   * Chromium/Edge 浏览器通过 File System Access API（`showDirectoryPicker`）实现**直接写入本地文件夹**，同时提供单图即点即存与 `fflate` ZIP 兜底；后续可零改造套入 `egoist/mygo`（WebView2 + Go 原生对话框与并发导出）。
2. **核心数学引擎加固**：
   * **Stage 1 白平衡**：严格采用 Linear LMS（Von Kries）对角增益缩放，保护高光中性白。
   * **Stage 2A 明度映射**：采用 **Fritsch–Carlson 单调三次 Hermite 样条（PCHIP）** 并钳制斜率于 `[0.65, 1.5]`，杜绝过冲反相。
   * **Stage 2A 三区色偏端点衰减**：乘以 `smoothstep(0.0, 0.06, L) * smoothstep(1.0, 0.94, L)`，确保纯白底/纯黑文字不被染脏；新增可选「色相收束（`huePullStrength`, 默认 0）」基于软正则化 2D OKLab 色度协方差对齐（Soft MKL Chroma Rotation）。
   * **Stage 2B 正定 3D TPS 与确定性聚类**：3D 双调和核采用 $K_{ij} = -r_{ij}$ 配合对角正则化 $K + \text{diag}(\lambda_i)$（确保正定收敛，中性灰锚点使用 $4\lambda$ 轻权重）；K-Means++ 确定性初始化并按 `(L, hue)` 稳定排序；OKLab 距离 `< 0.04` 的过近控制点自动合并防止振铃过冲。
   * **参考图恒等规则**：「指定参考图」模式下，参考图自身跳过 Stage 2（恒等通过），仅应用 Stage 1 与 Stage 3。
3. **单共享 WebGL2 渲染分层与 Straight Alpha 零渗色**：
   * 全应用共用 **1 个离屏共享 WebGL2 上下文**，将渲染结果拷贝至各可见卡片的轻型 2D Canvas，彻底免疫浏览器 WebGL 上下文数量上限。
   * `Stage 1 + Stage 2` 烘焙为逐图 $33^3$ LUT（半纹素采样 `(rgb * 32.0 + 0.5) / 33.0`）；`Stage 3 + Stage 4` 在共享片元着色器中实时执行，拖动全局调色滑块 0 重烘焙开销；原分辨率导出与 `.cube` 导出合并为单张完整 $33^3$ LUT。
   * 代理图采用 `createImageBitmap(file, { imageOrientation: 'from-image', premultiplyAlpha: 'none' })`；片元在 Straight RGB 上查表，输出前手乘 Alpha 写入预乘画布，杜绝透明抠图白边/黑边。
4. **零色偏 UI 与克制 Motion 纪律**：
   * UI 底色采用严格无色度纯中性灰（`#0E0E0E` / `#161616` / `#1E1E1E` / `#2A2A2A`），避免 Tailwind `zinc`/`slate` 冷蓝偏色干扰色彩判断。
   * **色彩变化 0ms 硬切**（滑块拖拽、按住 `Space` 对比原图、切参考图严禁淡入淡出）；结构性过渡（网格 ↔ 聚焦卷帘视图、拖拽排序、模式胶囊切换、Swatch 连线）采用弹簧物理动效。

