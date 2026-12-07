<div align="center">
  <img src="resources/icon.png" alt="ChromaGrid Logo" width="84" height="84" />
  <h1>ChromaGrid</h1>
  <p><strong>Lossless Multi-Image Color Harmonization Studio for Posters &amp; Visual Collages</strong></p>
  <p>
    Pure deterministic Float32 OKLab &amp; 33&sup3; 3D LUT color unification &mdash; zero generative AI redrawing, 100% sharp typography, straight-alpha PNG preservation, running both offline in the browser and as a ~10 MB native desktop app via <code>egoist/mygo</code>.
  </p>

  <p>
    <a href="https://github.com/FallingMY/chroma-grid/actions/workflows/ci.yml"><img src="https://github.com/FallingMY/chroma-grid/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
    <a href="https://github.com/FallingMY/chroma-grid/releases"><img src="https://img.shields.io/github/v/release/FallingMY/chroma-grid?include_prereleases&style=flat&color=222222" alt="Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-e5a93c?style=flat" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/OKLab-Float32%2033%C2%B3%20LUT-333333?style=flat" alt="OKLab Float32 33^3 LUT" />
    <img src="https://img.shields.io/badge/Desktop-MyGo%20(~10.6MB)-1e1e1e?style=flat" alt="MyGo Desktop" />
  </p>

  <p>
    <strong>English</strong> &middot; <a href="./README.zh-CN.md">简体中文</a>
  </p>
</div>

---

<p align="center">
  <img src="docs/assets/hero-studio.png" alt="ChromaGrid Studio Overview — 6 heterogeneous poster assets harmonized on a neutral dark canvas" width="100%" />
</p>

## Why ChromaGrid?

When placing photos from different cameras, lighting environments, and stock sources onto a single poster or editorial layout, visual discordance comes from four concrete dimensions: **mismatched black/white points, diverging contrast ratios, conflicting shadow/highlight color casts, and clashing dominant hues/saturation**.

| Approach | Preserves Typography &amp; 1px Lines? | Preserves Transparent PNG Cutouts? | Multi-Image Poster Context | Reusable `.cube` LUT | Offline &amp; Zero Upload |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Generative AI Relighting** | No (pixel redraw &amp; blur) | Usually degraded | Single image | No | Cloud / heavy GPU |
| **Full Photo Editors** | Manual layer-by-layer | Yes | Tedious per-file switching | Manual | Heavy suite |
| **ChromaGrid** | **100% deterministic $\mathbb{R}^3 \to \mathbb{R}^3$** | **Strict Straight-Alpha isolation** | **Live side-by-side on poster BG** | **1-click Adobe 33&sup3; `.cube`** | **100% local (~10.6 MB)** |

---

## Core Features

### 1. Dual-Engine Color Harmonization + Collective Consensus
* **Mode A — Natural Tonal-Zone Alignment**: Built for heterogeneous real-world photos where skin tones and natural lighting must never break. Combines **Fritsch–Carlson monotone cubic PCHIP** lightness alignment (with `[0.65, 1.5]` slope guardrails), **endpoint-rolled-off three-zone tint matching** (shadows / midtones / highlights, protecting pure white backgrounds and black text), **one-way Chroma Ceiling compression** (softly tames neon oversaturation without forcing muted images), and optional **Soft OKLab 2D MKL hue-axis convergence**.
* **Mode B — Weighted Palette Refactoring (3D TPS)**: Breaks area-dominance bias via power-weighted ($n_i^{0.35}$) deterministic K-Means++ clustering, lightness-weighted Hungarian pairing, and a **positive-definite regularized 3D Thin Plate Spline** ($K_{ij} = -r_{ij}$ with fixed black/white &amp; soft neutral-axis anchors).
* **Collective Consensus Mode**: No reference photo? Converge all included images toward their component-wise tonal &amp; tint median first, then push unified aesthetics globally in Stage 3.

<p align="center">
  <img src="docs/assets/mode-b-swatch-mapper.png" alt="Mode B Swatch Mapper with Pinned Skin/Brand Color Protection" width="100%" />
</p>

* **Interactive Swatch Mapper**: Click the lock icon (**Pin**) on any extracted swatch to protect skin tones or brand colors with zero AI masking (unpinning losslessly restores the original target color), reconnect any swatch to a different reference swatch or custom hex color, or mute individual control points.

### 2. Instant 0ms Comparison, Poster Background Context &amp; Focus Split View
* **Zero-Latency Before/After**: Hold `Space` or `\` for a strict 0ms hard cut to originals (no crossfade that corrupts human chromatic adaptation).
* **Poster Background Simulation**: Switch between pure black, dark charcoal, 18% neutral gray, paper cream, pure white, or any custom hex color; drag cards to reorder neighbors and inspect boundary seams in Masonry, Uniform Grid, or Justified rows.
* **Straight-Alpha PNG Iron Rule**: Pixels with `alpha <= 0.05` are excluded from all tonal/palette statistics and passed through untouched during both WebGL2 compositing and full-resolution export — zero black or white halo fringes on cutouts.

<p align="center">
  <img src="docs/assets/focus-split-compare.png" alt="Focus Split Curtain Comparison Modal — Before vs After" width="100%" />
</p>

### 3. Full-Resolution Worker Export &amp; Standard Adobe `.cube` 3D LUT
* **Direct Folder Export or Zero-Compression ZIP**: Original files stay untouched on disk until export. A dedicated Web Worker decodes each image serially at full original resolution (`imageOrientation: 'from-image'`, `premultiplyAlpha: 'none'`), applies Float32 trilinear interpolation of the unified 33&sup3; LUT, and frees memory immediately.
* **Dual Runtime HostBridge**:
  * Inside the **MyGo Desktop App**, exports invoke native OS folder/save dialogs (`mygo.Dialog`) and write directly to disk via Go.
  * Inside **Chromium / Edge browsers**, exports use the File System Access API (`showDirectoryPicker`) for direct folder writes, with an automatic store-mode ZIP fallback everywhere else.
* **Industry-Standard `.cube` Export**: R-fastest `33 × 33 × 33` 3D LUT ready for Photoshop, Affinity Photo, After Effects, and DaVinci Resolve.

---

## Color Science &amp; Rendering Architecture

```mermaid
flowchart LR
  A["Input sRGB (Straight Alpha)"] --> B["Linear RGB & OKLab Float32"]
  B --> C["Stage 1: Per-Image Pre-Normalize\n(Exposure EV + Von Kries LMS WB + Blacks/Whites)"]
  C --> D{"Stage 2: Core Engine"}
  D -->|Mode A| D1["PCHIP Luma + 3-Zone Tint\n+ Chroma Ceiling + Soft MKL"]
  D -->|Mode B| D2["Weighted K-Means++ + Hungarian\n+ Positive-Definite 3D TPS"]
  D1 --> E["Per-Image 33^3 GPU LUT_A"]
  D2 --> E
  E --> F["Shared Global 33^3 GPU LUT_G\n(Stage 3 Master Grade + Stage 4 Ottosson Gamut Clip)"]
  F --> G["Single Shared WebGL2 Engine\n(60fps Multi-Card Zero-Fringe Render)"]
  D1 -.->|Exact Export / .cube| H["Merged Single-Pass 33^3 LUT\n-> Web Worker Full-Res / .cube"]
  D2 -.->|Exact Export / .cube| H
```

* **Zero WebGL Context Exhaustion**: A single shared offscreen WebGL2 context renders all cards (immune to the browser's 8–16 WebGL context limit) with `RGBA16F` 3D textures (automatic `RGBA8` fallback) and exact half-texel sampling `(rgb * 32.0 + 0.5) / 33.0`.
* **Zero Re-Bake Global Grading**: Splitting `Stage 1 + Stage 2` (per-image `LUT_A`) from `Stage 3 + Stage 4` (single shared global `LUT_G`, baked in `< 0.8 ms`) keeps global grading sliders locked at 60–120fps across 20+ images. Full-resolution exports and `.cube` LUTs merge all four stages into a single exact 33&sup3; pass.
* **Neutral Zero-Chroma UI**: Strictly achromatic `#0E0E0E` / `#141414` / `#1E1E1E` surfaces eliminate blue-tinted gray illusions while judging subtle color casts.

---

## Quick Start

### Prerequisites
* **Web Mode Only**: [Node.js](https://nodejs.org/) 20+ (with `pnpm` or `npm`) or [Bun](https://bun.sh/) 1.2+
* **Desktop Mode (`egoist/mygo`)**: [Go](https://go.dev/) **1.27+** and [Bun](https://bun.sh/) 1.2+ (WebView2 is built into Windows 11; WKWebView on macOS)

### Run in Browser (Web Mode)
```bash
git clone https://github.com/FallingMY/chroma-grid.git
cd chroma-grid
bun install          # or: pnpm install
bun run dev:web      # opens Vite dev server on http://localhost:5179
```

### Run &amp; Package as Lightweight Desktop App (`egoist/mygo`)
```bash
bun install
go mod tidy
bun run generate     # regenerates typed Go -> TS bindings (src/mygo.ts)
bun run dev          # launches native WebView2 / WKWebView desktop window with HMR
bun run build        # builds portable executable (~10.6 MB) + Windows NSIS installer (~3.4 MB)
```

### Test &amp; Verify
```bash
bun run test         # 21 strict numerical & engine unit tests (OKLab <1e-5, PCHIP, Alpha, TPS, .cube)
bun run typecheck    # TypeScript strict mode verification
go vet ./...         # Go backend static checks
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` / `\` (Hold) | 0ms hard-cut compare with original images |
| `1` / `2` | Switch between Mode A (Tonal-Zone) &amp; Mode B (Palette TPS) |
| `←` / `→` | Navigate selected image in grid or Focus View |
| Double-click Card | Open Focus View (Before/After split curtain &amp; side-by-side vs REF) |
| Double-click Slider | Reset single parameter to default |
| `Shift` + Drag Slider | 0.25&times; high-precision fine adjustment |
| `Ctrl/Cmd + Z` / `Shift + Z` | Undo / Redo (50-step parameter history) |
| `Shift + ?` | Open interactive help, workflow guide &amp; restart spotlight tour |

---

## Project Structure

```text
chroma-grid/
├── main.go                       # MyGo desktop entrypoint & native file/dialog Go bindings
├── mygo.config.ts                # MyGo desktop bundling & WebView config
├── resources/icon.png            # 1024x1024 app icon
├── src/
│   ├── core/color/               # Pure DOM-free Float32 color math engine + Vitest suite
│   │   ├── oklab.ts              # Ottosson OKLab, LMS, & hue-preserving gamut soft-clip
│   │   ├── pchip.ts              # Fritsch-Carlson monotone cubic spline with slope bounds
│   │   ├── stage1.ts             # Linear EV exposure, Von Kries LMS WB, Auto Pre-Normalize
│   │   ├── stage2Tonal.ts        # Three-zone tint, Consensus median, Chroma Ceiling, Soft MKL
│   │   ├── stage2Palette.ts      # Deterministic weighted K-Means++, Hungarian, 3D TPS (K = -r)
│   │   ├── stage3Global.ts       # Global grade, S-curve contrast, matte fade, split toning
│   │   └── lut3d.ts              # 33^3 LUT baker, CPU trilinear sampler, R-fastest .cube export
│   ├── engine/                   # Single shared WebGL2 dual-LUT renderer, proxy loader, export Worker
│   ├── bridge/hostBridge.ts      # Runtime adapter (MyGo native dialogs <-> Web File System API)
│   ├── store/useProjectStore.ts  # Zustand state orchestration, 50-step undo/redo, JSON presets
│   └── components/               # Neutral-gray studio UI, SwatchMapper, FocusSplit, Spotlight Tour
└── .github/workflows/            # CI (Web + Go + Cross-Platform MyGo) & Tag Release pipelines
```

---

## Contributing &amp; License

Contributions, bug reports, and color-science PRs are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

Released under the [MIT License](LICENSE).
