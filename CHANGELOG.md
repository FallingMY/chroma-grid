# Changelog

All notable changes to **ChromaGrid** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-08

### Added
- **Full Internationalization (`i18n`: English + Simplified Chinese)**: Instant `中文 | EN` switching inside the top-left Brand Hub and Preferences, automatic OS/browser locale detection (`mygo-runtime` `locale()` / `onLocaleChange()`), and localized Go native file dialogs.
- **Native Multi-Core Go Export Engine (Desktop Mode)**: Pure-Go (`CGO_ENABLED=0`) disk-to-disk 3D LUT grading and encoding across a bounded multi-core worker pool with pure-Go JPEG EXIF Orientation 1–8 correction, PNG/JPEG/WebP decoding, and byte-exact straight-alpha preservation (`export_native.go`).
- **Docked Excluded Shelf (`⊘`) & Persistent `★ REF` Anchor**: Clicking `⊘` or dragging a card onto the bottom shelf parks it off-grid and skips it during batch export so poster layouts stay clean; when the active reference is shelved, an amber `Ref Only` thumbnail anchor remains visible in both the bottom dock and Inspector header.
- **Unified 2D Flat Stage & Tactile Pointer Drag Engine**:
  - Replaced nested multi-column/multi-row DOM trees with a single flat 2D coordinate layout engine (`computeStageLayout`) across Masonry, Uniform, and Justified modes — eliminating canvas remount flashes and WebGL2 redraws during layout transitions and drag operations.
  - Replaced native HTML5 card dragging with pointer-driven physical drag featuring grab-point `transformOrigin` (`scale: 1.032`), EMA-smoothed `Math.tanh` pendulum velocity tilt with idle decay, asymmetric edge auto-scroll, velocity-handoff drop landing, `Esc` cancel, and `Ctrl/⌘ + Z` undoable reordering.
  - Added frozen-frame hit-testing + visual-optimal WYSIWYG reorder solver (`findBestVisualReorder`) eliminating cross-column Masonry snap-back and oscillation.
  - Added magnetic drag-to-shelf capture (even from `0 → 1` shelved items), concurrent graded-canvas flight ghosts (`FlightGhostLayer`), and restrained zero-remount shelf catch-pulse feedback.
- **Top-Left Brand Hub (`ChromaGrid ▾`), Preferences & About Modals**: Consolidated app version, runtime status, 1-click language toggle, import/sample/preset actions, persistent Preferences (`Ctrl/⌘ + ,`), Guide & Shortcuts (`?`), Tour Replay, and About modal into a single top-left menu, decluttering the right creative toolbar.
- **Card UX Overhaul & Undoable Soft-Delete**:
  - Isolated top-right in-place two-step delete (`🗑 → Confirm?`) backed by a memory-capped (10 items / 120 MB FIFO) undoable soft-delete pool and actionable Toast `Undo` button.
  - Streamlined bottom card capsule (`★`, `👁`, `⤢`, `⊘`, `⋯`) plus full right-click context menu (`Set as Reference`, `Split Compare`, `Exclude`, `Export Image`, `Export .cube`, `Reset Card Adjustments`, `Remove`) and `Delete`/`Backspace` shortcut.
- **Desktop & Import Pipeline Upgrades**:
  - Native **macOS system menu bar** (`menu.go`) with live bidirectional i18n, checkmark, and enabled-state sync; Windows/Linux explicitly disable window menu bars (`SetMenu(nil)`) and enforce dark native chrome (`ThemeDark`).
  - Global `Ctrl/⌘ + V` clipboard image paste, Go-side recursive dropped-folder scanning (`ResolveImagePaths`) with path deduplication, multi-file import progress bar, and deterministic `ImageBitmap` / WebGL texture cleanup on unload.

### Fixed
- **Issue #1 (Mixed-Aspect Layout Gaps & Reorder Chaos)**: Eliminated vertical column-split gaps, empty trailing columns in 4-column Masonry, letterbox gaps in Justified rows, and forced `4/3` cropping in Uniform grids.
- **Web File Picker Activation**: Switched Web `<input type="file">` triggering to a synchronous check so browsers never drop transient user activation.
- **Desktop Drag-and-Drop Duplication**: Prevented DOM `onDrop` from double-importing files already handled by MyGo's native `onFileDrop`.
- **`GradedCanvas` Sizing Thrash & Exit Flash**: Fixed a `±1px` backing-store resize loop between `GradedCanvas` and `ChromaWebGLRenderer`, switched painting to `useLayoutEffect`, and guarded exiting cards with `useIsPresent()`.
- **Copywriting & Onboarding Polish**: Removed developer-facing jargon from user-facing tooltips, toasts, export copy, and tour steps; updated onboarding prompts and highlight cues to point to the top-left `ChromaGrid ▾` menu.
- **Bundle Size Optimization**: Refined Vite `manualChunks` splitting, reducing the main app bundle to ~273 kB with zero chunk warnings.

## [1.0.0] - 2026-12-07

### Added
- Initial open-source release of **ChromaGrid** (Web + `egoist/mygo` desktop wrapper).
- Deterministic Float32 Linear RGB / OKLab `33³` 3D LUT color harmonization engine with Mode A (Natural Tonal-Zone Alignment: PCHIP, 3-zone tint with endpoint roll-off, one-way Chroma Ceiling, Soft OKLab 2D MKL) and Mode B (Weighted Palette Refactoring: $n_i^{0.35}$ K-Means++, Hungarian pairing, positive-definite 3D TPS with neutral-axis anchoring).
- Single shared offscreen WebGL2 renderer with dual `33³` LUT chaining (`LUT_A` + shared global `LUT_G`) for 60fps grading and strict straight-alpha PNG preservation.
- Focus Split Curtain & Side-by-Side Comparison modal, 0ms `Space`/`\` original compare, 50-step Undo/Redo, JSON presets, standard Adobe 33³ `.cube` LUT export, and Web Worker full-resolution folder/ZIP export.
- Interactive 5-step first-visit spotlight onboarding tour, shortcuts guide, and GitHub Actions CI & Release pipelines.
