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
    <strong>English</strong> &middot; <a href="./README.zh-CN.md">简体中文</a> &middot; <a href="./CHANGELOG.md">Changelog</a>
  </p>
</div>

---

<p align="center">
  <img src="docs/assets/hero-studio-en.png" alt="ChromaGrid Studio Overview — 6 heterogeneous poster assets harmonized on a neutral dark canvas" width="100%" />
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
* **Docked Excluded Shelf (`⊘`) &amp; Collective Consensus**: Exclude any image (including a style reference) via `⊘` or drag-to-shelf to park it in the bottom fanned-thumbnail shelf — off-grid and skipped during batch export — while a persistent amber **Ref Only** anchor keeps shelved references one click away. Or switch to **Collective Consensus** to converge all images toward their tonal median before pushing unified aesthetics in Stage 3.

<p align="center">
  <img src="docs/assets/mode-b-swatch-mapper-en.png" alt="Mode B Swatch Mapper with Pinned Skin/Brand Color Protection" width="100%" />
</p>

* **Interactive Swatch Mapper**: Click the lock icon (**Pin**) on any extracted swatch to protect skin tones or brand colors with zero AI masking (unpinning losslessly restores the original target color), reconnect any swatch to a different reference swatch or custom hex color, or mute individual control points.

### 2. Instant 0ms Comparison, Poster Background Context &amp; Focus Split View
* **Zero-Latency Before/After**: Hold `Space` or `\` for a strict 0ms hard cut to originals (no crossfade that corrupts human chromatic adaptation).
* **Tactile Poster Stage &amp; WYSIWYG Reorder**: Switch between pure black, dark charcoal, 18% neutral gray, paper cream, pure white, or any custom hex poster background; smoothly transition across Masonry, Uniform Grid, or Justified rows with zero canvas flashes, drag cards with grab-anchored pendulum velocity tilt &amp; live WYSIWYG reflow, paste images directly via `Ctrl/⌘+V`, right-click cards for quick actions, and undo removals cleanly via Toast Undo or `Ctrl/⌘+Z`.
* **Straight-Alpha PNG Iron Rule**: Pixels with `alpha <= 0.05` are excluded from all tonal/palette statistics and passed through untouched during both WebGL2 compositing and full-resolution export — zero black or white halo fringes on cutouts.

<p align="center">
  <img src="docs/assets/focus-split-compare-en.png" alt="Focus Split Curtain Comparison Modal — Before vs After" width="100%" />
</p>

### 3. Multi-Core Go Native Export, Worker Export &amp; Standard Adobe `.cube` 3D LUT
* **Native Multi-Core Go Export (Desktop Mode)**: Inside the MyGo desktop app, imported or dropped local files retain their disk paths; batch exports transmit only the compact `33³` Float32 LUT (~430 KB) to Go, which decodes full-res PNG/JPEG/WebP with pure-Go EXIF orientation correction and grades straight-alpha pixels concurrently across CPU cores directly to disk.
* **Native Desktop Integration &amp; Bilingual UI**: Full `English / 简体中文` UI switching inside the top-left `ChromaGrid ▾` Brand Hub (with persistent Preferences &amp; About modals), native macOS system menu bar with live locale/state sync (keeping Windows chrome-free in dark mode), folder drag-and-drop scanning, File System Access direct folder output with ZIP fallback, and 1-click R-fastest 33&sup3; `.cube` LUT export.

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
bun run test                # 27 numerical, engine & 2D stage layout unit tests
bun run typecheck           # TypeScript strict mode verification
go vet ./...                # Go backend static checks
CGO_ENABLED=0 go test ./... # Go native multi-core export & folder scan unit tests
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` / `\` (Hold) | 0ms hard-cut compare with original images |
| `Ctrl/Cmd + V` | Paste clipboard images directly onto the canvas |
| `Ctrl/Cmd + O` / `E` | Import local images / Open batch export modal |
| `1` / `2` | Switch between Mode A (Tonal-Zone) &amp; Mode B (Palette) |
| `←` / `→` | Navigate selected image in grid or Focus View |
| `Delete` / `Backspace` | Soft-delete selected card (100% undoable via Toast or `Ctrl/Cmd + Z`) |
| Double-click Card | Open Focus View (Before/After split curtain &amp; side-by-side vs REF) |
| Right-click Card | Open card context menu (Ref, Compare, Shelve, Export, `.cube`, Reset, Remove) |
| Double-click Slider | Reset single parameter to default |
| `Shift` + Drag Slider | 0.25&times; high-precision fine adjustment |
| `Ctrl/Cmd + Z` / `Shift + Z` | Undo / Redo (50-step history incl. reorder &amp; soft-delete) |
| `Ctrl/Cmd + ,` / `Shift + ?` | Open Preferences / Open Guide &amp; Shortcuts |

---

## Project Structure

```text
chroma-grid/
├── main.go                       # MyGo desktop entrypoint, dialogs & folder scan Go bindings
├── export_native.go              # Pure-Go (CGO_ENABLED=0) multi-core 3D LUT & EXIF export engine
├── menu.go                       # Native macOS system menu bar (live i18n/state sync) & Win32 suppression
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
│   ├── bridge/hostBridge.ts      # Runtime adapter (MyGo native dialogs/export <-> Web File System API)
│   ├── i18n/                     # Full English & Simplified Chinese localization
│   ├── store/useProjectStore.ts  # Zustand state orchestration, undoable soft-delete pool, presets
│   └── components/               # Brand Hub, Preferences/About, Unified 2D Stage, Shelf, FocusSplit, Tour
└── .github/workflows/            # CI (Web + Go + Cross-Platform MyGo) & Tag Release pipelines
```

---

## Contributing &amp; License

Contributions, bug reports, and color-science PRs are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

Released under the [MIT License](LICENSE).
