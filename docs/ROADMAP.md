# ChromaGrid Roadmap & Backlog

> Maintained alongside `v1.1.0`. Prioritized by real designer workflow impact and engineering ROI.

---

## P0 — v1.1 (Shipped)

### [x] 0. [Bugfix / Issue #1] Unified 2D Flat Stage & Zero-Gap Mixed-Aspect Layouts
- **Status**: Fixed & upgraded (`src/components/stage/stageLayout.ts`, unified flat 2D coordinate layout across Masonry / Uniform / Justified with zero canvas remounts, frozen-hit WYSIWYG reorder solver, tactile pointer drag with pendulum velocity tilt, and 27/27 frontend unit tests PASS).

### [x] 1. Full Internationalization (`i18n`: English + Simplified Chinese) & Copywriting Polish
- **Status**: Completed (`src/i18n/translations.ts`, `src/i18n/useI18n.ts`, 1-click `中文 | EN` inside Brand Hub & Preferences, `mygo-runtime` `locale()`/`onLocaleChange()`, localized Go native dialogs, developer jargon scrubbed from user-facing UI/tours/toasts).

### [x] 2. Native Multi-Core Go Export Engine & Import Pipeline (Desktop Mode)
- **Status**: Completed (`export_native.go`, `export_native_test.go`, pure-Go JPEG EXIF orientation 1–8 + PNG/JPEG/WebP decode + Straight-Alpha Float32 3D LUT trilinear interpolation + bounded multi-core worker pool; recursive dropped-folder scanning `ResolveImagePaths`; global `Ctrl/⌘+V` clipboard paste; `6/6` `CGO_ENABLED=0 go test` PASS).

### [x] 3. Docked Excluded Shelf (`⊘`), Persistent `★ REF` Anchor & Card UX Overhaul
- **Status**: Completed — replaced the redundant separate external-reference mode with a unified Docked Excluded Shelf (fanned micro-thumbnail stack, drag-to-shelf capture, concurrent graded-canvas flight ghosts) + dual persistent `Ref Only` anchors, plus top-right in-place two-step delete, memory-capped undoable soft-delete + Toast Undo, and full right-click card context menus.

### [x] 4. Brand Hub, macOS Native Menu Bar & Engineering Hardening
- **Status**: Completed (`BrandHubMenu`, `SettingsModal`, `AboutModal`, `menu.go` macOS-only native application menu with live locale/state sync, Windows `SetMenu(nil)` + `ThemeDark`, `R-02` `>= 24px` targets, Vite `manualChunks` splitting down to 273 kB main bundle).

---

## P1 — v1.2 (High-Frequency Designer Workflows)

### 5. Canvas Eyedropper Custom Control Points (Mode B)
- Allow picking any pixel directly on the canvas (e.g., skin tone or small brand logo missed by K-Means clustering) to inject a high-weight **Pinned** zero-displacement anchor into the 3D TPS solver.

### 6. Custom Poster Background Image / Paper Texture Overlay
- Beyond solid hex background colors, allow loading an actual poster layout template or paper texture behind the grid to evaluate how cutout PNGs and photos sit on the real artwork.

### 7. Display-P3 & ICC Color Management
- Parse embedded ICC profiles (e.g., iPhone Display-P3 JPEGs/HEICs and macOS screenshots) and preserve or normalize gamut cleanly on export.

### 8. Batch `.cube` LUT Export & Curated Built-in Style Presets
- One-click export of per-image `.cube` LUTs as a folder/ZIP for NLE/Photoshop workflows.
- Ship 6–8 restrained, studio-grade poster presets (e.g., Editorial Matte, Architectural Cool Gray, Warm Magazine, High-Contrast Mono).

---

## P2 — v2.0 (Persistence & Ecosystem)

### 9. Lightweight Project Files (`.chromagrid`)
- Save/reopen full workspace state (reference selection, per-image Stage 1, Swatch Pins, Stage 3 grade; desktop stores local path references for `< 20 KB` project files).

### 10. Headless CLI (`chromagrid-cli`)
- Share the exact color math kernel in a scriptable CLI for automated batch pipelines (`chromagrid sync --ref hero.jpg --in ./raw --out ./graded --mode tonal`).

### 11. Code Signing & Native Auto-Updates
- Set up Windows/macOS code signing in `release.yml` (removing SmartScreen / Gatekeeper warnings) and integrate MyGo auto-updater.
