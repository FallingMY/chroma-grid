# ChromaGrid Roadmap & Backlog

> Maintained alongside `v1.0.0`. Prioritized by real designer workflow impact and engineering ROI.

---

## P0 — v1.1 (Completed)

### [x] 0. [Bugfix / Issue #1] Fix Vertical Gaps & Reorder Chaos in Poster Grid Layouts (Mixed Aspect Ratios Side-by-Side)
- **Status**: Fixed & verified via live Playwright geometry audit (`Masonry 3/4-col`: `maxAspectDiff = 0`, exact `14px` vertical gaps, 0 empty columns; `Justified`: `maxAspectDiff = 0.005`; `Uniform`: `maxAspectDiff = 0.001`; isolated card drag MIME vs OS file drops).

### [x] 1. Full Internationalization (`i18n`: English + Simplified Chinese)
- **Status**: Completed (`src/i18n/translations.ts`, `src/i18n/useI18n.ts`, live `EN / 中` toggle, `mygo-runtime` `locale()`/`onLocaleChange()`, localized Go native dialogs, 0 leaked Chinese text in EN audit, English README screenshots captured).

### [x] 2. Native Multi-Core Go Export Engine (Desktop Mode)
- **Status**: Completed (`export_native.go`, `export_native_test.go`, pure-Go JPEG EXIF orientation 1–8 + PNG/JPEG/WebP decode + Straight-Alpha Float32 3D LUT trilinear interpolation + bounded multi-core worker pool; `5/5` `CGO_ENABLED=0 go test` PASS; MyGo `onFileDrop` & native picker wired).

### [x] 3. Dedicated External Style Reference Slot
- **Status**: Completed (`externalReference` store lifecycle, 3-way header switcher, `ExternalReferenceCard` in Inspector, off-grid & never exported, supported in Mode A / Mode B SwatchMapper / Focus Side-by-Side).

### [x] 4. Engineering Polish & Verification Hardening
- **Status**: Completed (`R-02` controls raised to `>= 24px`, Vite `manualChunks` splitting eliminated `> 500 kB` chunk warning, full MyGo Windows build verified).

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
