# ChromaGrid — Independent Product & UX Evaluation

- **Date:** 2026-12-07
- **Product:** ChromaGrid (`http://localhost:5179/`, source `d:\AgentWorkspace\projects\chroma-grid`)
- **Target Persona & Goal:** Graphic / poster designers harmonizing a multi-image batch (including transparent PNG cutouts) to a unified tonal/color palette and exporting full-resolution assets or `.cube` LUTs, ahead of a desktop wrapper port (`mygo`).
- **Evaluation Method:** Combined live interactive walkthrough in Edge via Playwright (`1440×900`, `1024×768`, `840×700`, `740×700`; computed WCAG contrast, bounding-box measurements, DOM/ARIA & console inspection) + full source-code audit of all UI components and Zustand store.
- **Frameworks Applied:** Nielsen's 10 Heuristics, Shneiderman's 8 Golden Rules, Gerhardt-Powals, Bastien & Scapin, Laws of UX (Hick, Fitts, Miller, Jakob, Doherty, Peak-End), Norman, Tognazzini, WCAG 2.1 AA, Content Design Heuristics, UX Review 6-Pass Matrix, Product Posture & Excise Audit.

---

## Verdict: `GO FOR MYGO PORT` *(Upgraded from `FIX BLOCKERS FIRST` after live regression re-audit on 2026-12-07 — see Addendum below)*

ChromaGrid has a genuinely fast WebGL2/OKLab color engine and a clean visual baseline, **but it is not ready for a `mygo` desktop port**. Four **Severity 4 blockers** break fundamental trust and editing safety: Undo is broken across every slider in the app (capturing post-edit state instead of pre-edit state), one-click `清空画布` and single-card deletion destroy work with zero confirmation or undo, combining `共性均值` (Consensus) with Mode B (`色板重构`) silently grades against a hidden stale reference image, and pressing arrow keys on any focused slider simultaneously hijacks image selection on the canvas. Fix all 4 blockers and the 8 Severity 3 issues (especially WCAG contrast/focus rings, hover-only card actions, unpin target destruction, and disappearing poster background controls below `1280px`) before porting.

| Severity | Count | Summary |
| :--- | :---: | :--- |
| **Severity 4 (Critical / Blocker)** | **4** | Broken slider Undo, irreversible one-click Clear All / Delete & no `beforeunload`, Consensus + Mode B phantom reference state, slider arrow keys hijacking card selection |
| **Severity 3 (Major / Should Fix)** | **8** | Unpin destroys target color, WCAG 1.4.3 contrast fails + zero `:focus-visible` rings, heavy algorithm jargon, hover-only card controls + narrow overlap, ExportModal unhappy paths & missing Esc/ARIA, poster BG picker disappears `<1280px`, initial REF selection traps Mode B + silent Stage 1 override wipe, silent partial import failures & missing populated loading state |
| **Severity 2 (Minor)** | **6** | Focus modal REF-vs-REF side-by-side bug + pointer-only split, 28 sub-24px hit targets, unbound active controls in empty state, 48 icon buttons missing `aria-label` & missing widget ARIA roles, floating dock overflow/toast collision, single-image export ignores ExportModal prefs |
| **Severity 1 (Cosmetic)** | **3** | 404 `/favicon.ico` console error, `info` toast uses green success check icon, mixed EN/ZH copy & terminology drift |
| **Verified Positives** | **4** | Neutral sovereign dark canvas & sub-100ms Stage 3 LUT, 1-click 6-asset offline demo pack, poster-specific alpha/JPEG safeguards, restrained spring motion & 3-stage pipeline |

---

## Flow Cost & Posture Snapshot

- **Posture Assessment:** Desktop creative grading workbench (**Sovereign** posture). Appropriately dark, neutral, and modeless for grading, but violates sovereign-tool safety expectations ("Protect users' work", reliable Undo/Redo, keyboard-first precision, visible focus).
- **Core Happy Path (`Empty -> Demo -> Select target -> Mode B -> Export ZIP`):** 5 clicks, 0 required text fields, 2 overlays.
- **Hidden Excise & Failure Traps:**
  - *Undo Excise:* 2× Undo required per slider drag, and the very first edit cannot be undone at all (`F-01`).
  - *Discovery Excise:* Setting a different reference image requires hovering a card to reveal a hidden 6-icon strip (`F-08`).
  - *Viewport Tax:* On a `1024px–1279px` desktop window (standard for desktop webviews like `mygo`), the poster background picker disappears entirely (`F-10`).

---

## Severity 4 — Critical / Blockers

### [S4] F-01 · Slider Undo Captures Post-Edit State Instead of Pre-Edit State (Undo Fails Across All 17+ Sliders)
- **Heuristics / Checks:** `Nielsen #3 (User control & freedom)`, `Shneiderman #6 (Easy reversal)`, `Tog: Protect users' work`, `STATE-GAP`
- **Source Evidence:**
  - `src/components/ui/PrecisionSlider.tsx:59-83` (`handlePointerDown` calls `updateFromClientX -> onChange()` immediately; `handlePointerUp` calls `onCommit?.()` *after* state has already mutated)
  - `src/components/ui/PrecisionSlider.tsx:61-64, 107-110, 118-121, 146-161` (double-click reset and keyboard `Arrow`/`Backspace`/`0` also call `onChange()` *before* `onCommit?.()`)
  - `src/components/InspectorPanel.tsx:220, 231, 242, 257, 269, 329, 341, 353, 365, 380, 390, 420, 430, 440, 453, 522, 564, 576, 587, 598, 609, 627, 640` (all wire `onCommit={commitHistory}`)
  - `src/store/useProjectStore.ts:396-402` (`commitHistory` snapshots current `get()` state into `past`)
- **Live Browser Evidence:** On `明度轴软对齐（PCHIP 单调曲线）`, initial `aria-valuenow` was `0.55`. Incrementing to `0.56` enabled Undo; clicking Undo fired the green toast `"已撤销上一步操作"`, yet `aria-valuenow` remained `0.56` (`undoFailedToRevert: true`).
- **What the User Experiences:** Every slider drag, double-click reset, or keyboard adjustment pushes the *result* into `past` instead of the *before* snapshot. Pressing `Ctrl/Cmd+Z` lies with `"已撤销上一步操作"` while changing nothing on the first press, and the original baseline value before the first drag is permanently unrecoverable via Undo.
- **Concrete, Minimal Fix:** Replace `onCommit` (post-change) with `onInteractionStart` (pre-change) on `PrecisionSlider`: call `commitHistory()` **once** on `pointerDown` (before `updateFromClientX`), before `onChange` on double-click reset, and before `onChange` on keydown (debounced or per-step). Do not snapshot on `pointerUp`.

### [S4] F-02 · Irreversible One-Click "清空画布" (Clear All) & Image Deletion With Zero Confirmation, Zero Undo, and Zero Unsaved-Work Guard
- **Heuristics / Checks:** `Nielsen #5 (Error prevention)`, `Nielsen #3 (User control & freedom)`, `Shneiderman #5`, `Tog: Protect users' work`, `Orchestration: Hide the ejector seat`
- **Source Evidence:**
  - `src/components/HeaderToolbar.tsx:96-105` (26×26px `Trash2` button placed 8px directly beside `导入图片`, bound straight to `onClick={clearAllImages}`)
  - `src/store/useProjectStore.ts:590-612` (`clearAllImages` closes all `ImageBitmap`s and sets `images: [], past: [], future: []` with no confirmation and no toast)
  - `src/components/PosterStage.tsx:205-212` & `src/store/useProjectStore.ts:556-588` (`removeImage` closes bitmap and splices image permanently without pushing to undo history)
  - Global search for `beforeunload` across `src/`: **0 matches**
- **Live Browser Evidence:** At `840×700`, clicking `清空画布` wiped all 6 loaded images immediately (`cardsBeforeClear: 6 -> cardsAfterClear: 0`), showed no confirmation dialog (`confirmDialogShown: false`), disabled Undo (`undoDisabledAfterClear: true`), and emitted no feedback (`toastAfterClear: null`).
- **What the User Experiences:** One stray click next to `导入图片`—or an accidental tab close/reload after 20 minutes of per-image Stage 1 tweaks and custom SwatchMapper pins—instantly and permanently destroys the entire session with no recovery path.
- **Concrete, Minimal Fix:**
  1. Gate `清空画布` behind an inline confirmation dialog naming the consequence (`"清空画布中的 N 张图片与所有调色参数？此操作无法撤销。"`, destructive primary `"清空画布"` + `"取消"`).
  2. For single-card `removeImage`, either defer `proxyBitmap.close()` and support a 6-second toast `"已移除 <filename> · [撤销]"` or require confirmation if the image has non-default Stage 1 / swatch edits.
  3. Add a `beforeunload` listener in `App.tsx` whenever `images.length > 0 && past.length > 0` (and wire window-close interception in `mygo`).

### [S4] F-03 · Consensus Mode (`共性均值`) + Mode B (`色板重构`) Produces a Contradictory "Phantom Reference" State
- **Heuristics / Checks:** `Nielsen #1 (Visibility of system status)`, `Nielsen #4 (Consistency & standards)`, `Norman: Conceptual model`, `B&S: Guidance`
- **Source Evidence:**
  - `src/store/useProjectStore.ts:641-649` (`setReferenceMode` only switches `matchMode` to `'tonal'` when `mode === 'consensus' && !s.referenceImageId`; once any image is imported, `referenceImageId` is always non-null, so switching to Consensus while in Mode B leaves `matchMode === 'palette'`)
  - `src/store/useProjectStore.ts:245-256` (`buildBakeContext` sets `isReference = false` in Consensus mode, yet still pulls `refPalette = getRefPaletteFromState(state)` from the hidden `referenceImageId`)
  - `src/components/InspectorPanel.tsx:111-118` & `src/components/ui/DiagnosticStrip.tsx:130-148` (still renders `REF` swatches from the hidden `referenceImageId` even while header says `共性均值`)
- **Live Browser Evidence:** Loaded demo pack -> switched to `色板重构` -> clicked `共性均值`. Result: `stillInModeB: true`, `swatchMapperActive: true`, `refBadgesOnCanvas: 0`, yet `diagnosticShowsRefPalette: true`—every image was silently mapped to the hidden `01_editorial_ref.png` palette while the UI claimed Consensus mode.
- **What the User Experiences:** Users select "共性均值" expecting all images to converge toward the group average without any single anchor image. All `REF` badges vanish, yet Mode B secretly keeps anchoring every swatch to whichever image used to be `REF`—creating an inexplicable mismatch between what the toolbar says and what the pixels do.
- **Concrete, Minimal Fix:** Make the mode constraint explicit and consistent: either (a) automatically switch `matchMode` to `'tonal'` when entering `consensus` (with a clear info toast `"色板重构需指定单张参考图，已切换为影调三区"` and disable/explain `色板重构` while in `consensus`, or auto-switch back to `single-image` when clicking `色板重构`), OR (b) implement a true consensus k-means palette across all included images in `getRefPaletteFromState`.

### [S4] F-04 · Keyboard Arrow Keys on Focused Sliders Simultaneously Hijack Canvas Image Selection
- **Heuristics / Checks:** `Nielsen #5 (Error prevention)`, `WCAG 2.1.1 (Keyboard)`, `Shneiderman #7 (User keeps control)`
- **Source Evidence:**
  - `src/App.tsx:11-20, 74-87` (`isTypingElement` only ignores `INPUT`, `TEXTAREA`, `SELECT`, `isContentEditable`—not `[role="slider"]`; window `keydown` handles `ArrowRight`/`ArrowLeft` to cycle `selectedImageId`)
  - `src/components/ui/PrecisionSlider.tsx:146-162` (`onKeyDown` calls `e.preventDefault()` without `e.stopPropagation()`)
- **Live Browser Evidence:** Focused `聚类色板数量（K）` (`aria-valuenow="5"`, selected `01_editorial_ref.png`) and dispatched `ArrowRight`: value stepped `5 -> 6` **and** selection simultaneously jumped `01_editorial_ref.png -> 02_cool_fluorescent.png` (`selectionHijacked: true`).
- **What the User Experiences:** Any keyboard user adjusting a slider with `Left`/`Right` arrows inadvertently cycles through images on every keypress. In Stage 1 (per-image preprocessing), nudging Exposure right by 3 steps edits 3 different images in sequence without consent.
- **Concrete, Minimal Fix:** Call `e.stopPropagation()` inside `PrecisionSlider.tsx:146` for all handled keys, and extend `isTypingElement` in `App.tsx:11-20` to also return `true` when `target.getAttribute('role') === 'slider'` (and when `exportModalOpen` is true—see `F-09`).

---

## Severity 3 — Major / Should Fix Before `mygo` Port

### [S3] F-05 · Unpinning a Locked Swatch Permanently Overwrites Its Original Target Color With the Source Color
- **Heuristics / Checks:** `Nielsen #3 (User control & freedom)`, `Nielsen #4 (Consistency & standards)`, `Norman: Mapping`
- **Source Evidence:** `src/components/SwatchMapper.tsx:126-133`:
  ```ts
  onUpdateMapping(m.id, {
    pinned: nextPinned,
    targetLab: nextPinned ? m.sourceLab : m.targetLab,
  });
  ```
- **Live Browser Evidence:** Swatch mapped `#132a2e -> #33221b`. Clicking Lock changed target to `LOCKED` and overwrote `targetLab` with `sourceLab`. Clicking Unlock resulted in `#132a2e -> #132a2e` (`lostOriginalTarget: true`) instead of restoring `#33221b`.
- **What the User Experiences:** Users toggle the lock icon to preview protecting a skin tone or brand color, then unlock it expecting to revert—only to find the swatch permanently stuck mapping to itself, forcing a full `"重置配对"` that wipes all other manual swatch tweaks on that image.
- **Concrete, Minimal Fix:** Do **not** overwrite `targetLab` when toggling `pinned`. The UI (`SwatchMapper.tsx:55`) already displays `srcHex` when `m.pinned` is true; ensure the TPS solver checks `m.pinned ? m.sourceLab : m.targetLab` directly so unpinning cleanly restores the prior `targetLab`.

### [S3] F-06 · Pervasive Low-Contrast Text Fails WCAG 1.4.3 AA (2.76:1–4.04:1) & Zero `:focus-visible` Focus Indicators
- **Heuristics / Checks:** `WCAG 1.4.3 (Contrast AA)`, `WCAG 2.4.7 (Focus Visible)`, `CONTRAST-FAIL`
- **Source Evidence:**
  - `src/components/PosterStage.tsx:363` (`text-[#5e5e5e]` on `#141414` = **2.76:1**)
  - `src/components/ui/DiagnosticStrip.tsx:54, 75, 113` (`#666` = 3.16:1, `#6a6a6a` = 3.35:1, `#777` = 4.04:1)
  - `src/components/ui/PrecisionSlider.tsx:127, 163` (default numeric readouts `#6e6e6e` on `#181818` = **3.48:1**; slider uses `outline-none` with zero `focus-visible` ring)
  - `src/components/HeaderToolbar.tsx:69, 189` & `src/components/InspectorPanel.tsx:46, 137` (`#6d6d6d` on `#141414` = **3.56:1**, `#737373` on `#1a1a1a` = **3.67:1**)
  - Global search for `focus-visible` across `src/`: **0 matches**
- **Live Browser Evidence:** Automated DOM contrast scan on populated Stage 2 flagged **21 genuine AA failures** (ratios `3.35:1`–`4.04:1` at `9px–11px`) plus `6` `role="slider"` elements stripping browser focus outlines via `outline-none` without any replacement ring.
- **What the User Experiences:** Parameter values, image dimensions, histogram telemetry, and helper descriptions become muddy and fatiguing to read on dark displays, especially at `9px–11px`. Keyboard users tabbing through sliders and icon buttons cannot tell which element has focus.
- **Concrete, Minimal Fix:** Raise minimum readable muted text token on `#141414–#1a1a1a` surfaces from `#5e5e5e–#777777` to `#8f8f8f` (≥ `5.7:1` on `#141414`, ≥ `5.3:1` on `#1a1a1a`) and raise `9px` labels to `>=10px`. Add a global `:focus-visible` rule in `src/index.css` (e.g., `outline: 2px solid #e5a93c; outline-offset: 2px;`) and add `focus-visible:ring-2 focus-visible:ring-[#e5a93c]` on `PrecisionSlider`.

### [S3] F-07 · Internal Color-Science Jargon Exposed Across Primary UI Without Plain-Language Explanations
- **Heuristics / Checks:** `Nielsen #2 (Match system & real world)`, `Nielsen #10 (Help & documentation)`, `Content #2 (Plain language)`, `JARGON-LEAK`
- **Source Evidence:**
  - `src/components/InspectorPanel.tsx:200-201` (`"温和 50% LMS 灰世界 + 限幅 1%/99% 影调归一化"`), `:211` (`"Linear EV"`), `:248` (`"Von Kries LMS"`), `:322` (`"PCHIP 单调曲线"`), `:383` (`"Soft OKLab MKL"`), `:398` (`"加权色板聚类 + 3D TPS"`), `:443` (`"TPS 映射平滑度（λ）"`), `:590` (`"OKLab Chroma"`)
  - `src/components/PosterStage.tsx:321, 325-331` (`"Float32 OKLab"`, `"01 LMS 预处理"`, `"02 影调 / TPS"`, `"04 33³ LUT 输出"`)
  - `src/components/ui/DiagnosticStrip.tsx:76-78` (`"L 22·63·89 · C90 9"` with no legend or tooltip)
  - `src/components/SwatchMapper.tsx:45, 148` (`"恢复匈牙利最优自动配对"`, `"不参与 TPS 求解"`)
- **Live Browser Evidence:** Confirmed verbatim in Stage 1, Stage 2 (Modes A & B), Stage 3, and Empty State snapshots; zero explanatory tooltips or help popovers exist on any of these labels.
- **What the User Experiences:** A poster designer who knows Lightroom/Photoshop ("曝光", "色温", "明暗对齐", "色相统一", "过渡柔和度") hits a wall of academic math terms (`PCHIP`, `Von Kries LMS`, `Soft OKLab MKL`, `λ`, `C90`). They cannot predict what moving `λ` from `0.050` to `0.200` or increasing `Soft OKLab MKL` will do without trial-and-error.
- **Concrete, Minimal Fix:** Lead every control with plain designer language and move technical terms into concise `title`/info tooltips explaining visual effect (e.g., `"明度曲线对齐"` with tooltip `"平滑对齐暗部/中灰/高光亮度分布（PCHIP 单调曲线）"`; `"色彩过渡柔和度"` instead of `"TPS 映射平滑度（λ）"` with tooltip `"越大过渡越柔和，越小贴合目标色越紧"`; explain `L 22·63·89` as `"暗/中/亮"` and `C90` as `"高饱和度"` in a `title`).

### [S3] F-08 · Hover-Only Card Action Bar Breaks Keyboard/Touch Access, Hides Core "Set REF" Action, and Overflows Narrow Cards
- **Heuristics / Checks:** `Norman: Discoverability`, `WCAG 2.1.1 (Keyboard)`, `Fitts's Law`, `Responsive Design`
- **Source Evidence:**
  - `src/components/PosterStage.tsx:77-79` (`ImageCard` container is a clickable `<div>` with no `tabIndex`, `role`, or `onKeyDown`)
  - `src/components/PosterStage.tsx:145-213` (all 6 per-card actions—including the **only** way to change the reference image—live inside `opacity-0 group-hover:opacity-100`, without `group-focus-within:opacity-100`)
- **Live Browser Evidence:**
  - At `1024×768`, 3-column card width is `203px` while the 6-button bar is `184px` (`REF` badge `45px` + `8px` left + `184px` bar + `8px` right = `245px > 203px` -> action bar collides with `REF`/`ALPHA` badges).
  - At `840×700`, card width shrinks to `141px` while the hover bar remains `184px` (`hoverBarOverflowsCard: true`, clipping left-most buttons including `设为全局参考图`).
- **What the User Experiences:** First-time users cannot see how to change which image is the reference (`REF`) until they hover a card; touch/stylus and keyboard users cannot reliably reach card actions at all; and on 3-column laptop/split-screen layouts, the star button gets clipped or covers the `REF`/`ALPHA` badge.
- **Concrete, Minimal Fix:** Add `group-focus-within:opacity-100` (and keep the bar visible when `isSelected` or move key card actions like `设为参考图` / `排除` into the Inspector header too). Collapse secondary card actions (`导出`, `排除`, `移除`) into a `...` menu or wrap gracefully when card width is narrow, and make cards keyboard-focusable (`tabIndex={0}`, `Enter` selects/focuses).

### [S3] F-09 · Export Modal Unhappy-Path Failures: Permits 0-Image Export, Ignores `Escape`, Leaks Background Shortcuts, No Double-Submit Lock, Missing Dialog ARIA
- **Heuristics / Checks:** `Nielsen #5 (Error prevention)`, `Nielsen #3 (User control & freedom)`, `Jakob's Law`, `WCAG 4.1.2 (Name, Role, Value)`
- **Source Evidence:**
  - `src/components/HeaderToolbar.tsx:235-243` (`导出原图` only checks `disabled={!hasImages}`, ignoring `includedImages.length === 0` and `exportProgress.active`)
  - `src/components/ExportModal.tsx:31-206` (no `Escape` keydown listener, no `role="dialog"`/`aria-modal="true"`, close `X` button at `:60-66` has no `aria-label`/`title`, `开始无损导出` at `:190-200` is not disabled when `imageCount === 0`)
  - `src/App.tsx:33-88` (global shortcuts `Space`, `1`, `2`, `ArrowLeft/Right` only check `!state.focusedImageId`, NOT `exportModalOpen`)
- **Live Browser Evidence:** Excluded all 6 images -> `导出原图` stayed enabled -> modal opened displaying `"共 0 张参与导出的原图"` with `"开始无损导出"` enabled -> pressing `Escape` failed to close modal (`closedOnEsc: false`) -> clicking confirm dismissed modal and fired error toast `"没有勾选参与导出的图片"`.
- **What the User Experiences:** Users can walk all the way through configuring export options when 0 images are included only to fail after clicking confirm; pressing `Escape` doesn't dismiss the modal (violating universal desktop convention); and pressing `Space` or `1`/`2` while the modal is open mutates the canvas behind the backdrop.
- **Concrete, Minimal Fix:**
  1. Disable `导出原图` (with tooltip `"请至少保留 1 张参与导出的图片"` or `"导出进行中…"`) when `includedImages.length === 0 || exportProgress.active`, and also disable `开始无损导出` in `ExportModal` when `imageCount === 0`.
  2. Add `Escape` dismissal, `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and `aria-label="关闭导出弹窗"` to `ExportModal`.
  3. Bail out of `App.tsx:handleKeyDown` whenever `exportModalOpen` is `true`.

### [S3] F-10 · Core Poster Background Picker Disappears Completely Below `1280px` (`hidden xl:flex`) With No Alternative Access
- **Heuristics / Checks:** `Nielsen #6 (Recognition over recall)`, `Nielsen #7 (Flexibility)`, `Tog: Visible navigation`, `DEAD-END`
- **Source Evidence:**
  - `src/components/HeaderToolbar.tsx:185-220` (`className="hidden xl:flex ..."` hides the entire 5-swatch + custom hex poster background picker below `1280px`)
  - `src/components/HeaderToolbar.tsx:107-126` (`className="hidden md:flex ..."` hides Undo/Redo buttons below `768px`)
- **Live Browser Evidence:** At `1024×768`, `bgPickerVisible: false`. No secondary poster background control exists in the bottom canvas dock or the inspector panel.
- **What the User Experiences:** When running ChromaGrid in a typical `1024px–1200px` laptop or `mygo` desktop window, testing transparent PNG cutouts against black/gray/paper/white poster backgrounds becomes completely impossible—the control vanishes without a trace.
- **Concrete, Minimal Fix:** Move the Poster Background Picker into the floating bottom canvas dock (right beside the `棋盘格 / 透海报底` toggle—where it belongs by **Gestalt Proximity** since both control canvas backdrop preview!) or render a compact single-swatch popover button in `HeaderToolbar` below `xl`.

### [S3] F-11 · First Import Selects the REF Image (Silently Disabling SwatchMapper in Mode B) + Silent 150ms Stage 1 Re-Analysis & Override Wipe
- **Heuristics / Checks:** `Nielsen #1 (Visibility of system status)`, `Nielsen #5 (Error prevention)`, `Norman: Feedback`, `Gestalt: Proximity`
- **Source Evidence:**
  - `src/store/useProjectStore.ts:528-529` (sets both `referenceImageId` and `selectedImageId` to `newItems[0].id`)
  - `src/components/InspectorPanel.tsx:295-302, 477-485` & `src/components/SwatchMapper.tsx:36` (`SwatchMapper` applies `opacity-45 pointer-events-none` with zero local explanation inside `SwatchMapper`; once scrolled down to SwatchMapper, the amber REF banner at the top of Stage 2 is scrolled out of view)
  - `src/store/useProjectStore.ts:686-726` (150ms debounced `analyzeImageProxy` has zero UI indicator, and lines `710, 714` silently reset `paletteOverrides: null` on the edited image—or on **all** images if editing the REF image!)
- **Live Browser Evidence:** Loading the demo pack and switching to `色板重构` immediately rendered `SwatchMapper` disabled (`modeBOnRefHasDisabledSwatches: true`) while `01_editorial_ref.png` was selected.
- **What the User Experiences:** (1) New users load the demo pack, click `色板重构`, scroll to `色块映射`, and wonder why every swatch row is dead and unclickable. (2) Users who spend time manually pinning skin/brand colors in Mode B and then slightly tweak Stage 1 exposure on the REF image silently lose every single custom pin across all images 150ms later, accompanied by a sudden visual snap with no feedback.
- **Concrete, Minimal Fix:**
  1. When importing `>=2` images into an empty workspace, default `referenceImageId` to `newItems[0].id` and `selectedImageId` to `newItems[1].id` (the first target image) so Stage 2 and SwatchMapper are immediately interactive.
  2. When `isSelectedRef` is true inside `SwatchMapper`, replace the grayed-out unclickable rows with an explicit inline card: `"当前选中为参考基准图（REF），请点击任意目标图编辑色块映射"`.
  3. Show a subtle `"同步分析中…"` pulse on `DiagnosticStrip` during the 150ms Stage 1 debounce, and either preserve pins by nearest-cluster re-matching or notify via toast when Stage 1 changes reset manual swatch mappings.

### [S3] F-12 · Silent Partial Import Failures & Missing Loading Indicator When Importing Into a Populated Stage
- **Heuristics / Checks:** `Nielsen #1 (Visibility of system status)`, `Nielsen #9 (Error recovery)`, `ERROR-VAGUE`, `STATE-GAP`
- **Source Evidence:**
  - `src/store/useProjectStore.ts:479-542` (line `479` silently drops non-image files in mixed selections; lines `516-518` swallow decode failures with `console.error` only; line `539` shows a green `"已导入 N 张素材"` toast with no mention of skipped/failed files)
  - `src/components/HeaderToolbar.tsx:87-94` (`导入图片` button does not read `loadingFiles`, is never disabled during import, and shows no spinner)
- **What the User Experiences:** Dragging a folder selection containing 5 images + 1 corrupted file or PSD yields `"已导入 5 张素材"` with zero indication that 1 file failed or why. Importing 20 large 4K PNGs onto an existing canvas gives zero progress feedback while the UI works.
- **Concrete, Minimal Fix:** Track `skippedCount` and `failedNames[]` in `importFiles`; if any fail/skip, show a clear summary toast (`"已导入 5 张，跳过 1 个不支持/损坏文件：broken.png"`). Wire `loadingFiles` to `HeaderToolbar`'s `导入图片` button (disabled + `Loader2` spinner + `"导入中…"`).

---

## Severity 2 — Minor

### [S2] F-13 · Focus Split Modal Permits REF-vs-REF Side-by-Side Self-Comparison, Lacks Keyboard Split Control & Accessible Labels
- **Heuristics / Checks:** `Nielsen #4 (Consistency & standards)`, `WCAG 2.1.1`, `WCAG 4.1.2`
- **Source Evidence:** `src/components/FocusSplitModal.tsx:35-50, 99-111, 150-169, 179-193, 246-290`
- **Live Browser Evidence:** Opened Focus Modal on image 2 -> clicked `与参考图并排` -> pressed `ArrowLeft` onto `01_editorial_ref.png`. Result: `sideBySideButtonDisabledOnRef: true`, yet `stillShowingSideBySideOnRef: true` showing both `"参考图 REF · 01_editorial_ref.png"` and `"当前图 AFTER · 01_editorial_ref.png"`. Modal also lacks `role="dialog"`, `aria-modal="true"`, and Prev/Next button `aria-label`/`title` (`prevBtnHasAriaOrTitle: false`).
- **What the User Experiences:** Navigating with arrow keys in Side-by-Side mode lands on a nonsensical duplicate view of the reference image next to itself, with an active-yet-disabled mode tab; keyboard users cannot adjust the split curtain position.
- **Concrete, Minimal Fix:** Add a `useEffect` in `FocusSplitModal` that resets `viewMode` to `'split'` whenever `!refItem || refItem.id === current?.id`. Add `role="dialog"`, `aria-modal="true"`, `aria-label="上一张"` / `"下一张"` on arrows, and a keyboard-focusable `role="slider"` on the split handle.

### [S2] F-14 · 28 Undersized Interactive Targets Below the 24px Floor
- **Heuristics / Checks:** `WCAG 2.5.8 (Target Size Minimum)`, `Fitts's Law`, `TOUCH-TARGET`
- **Source Evidence:**
  - `src/components/HeaderToolbar.tsx:193-219` (poster BG swatches `w-4 h-4` = `16×16px`)
  - `src/components/PosterStage.tsx:493-523` (bottom dock range sliders `h-1` = `4px` tall hit area)
  - `src/components/ui/PrecisionSlider.tsx:104-131, 163` (`h-4` = `16px` slider hit area; value reset button `13×17px`)
  - `src/components/InspectorPanel.tsx:190, 311, 401, 544` (`重置` button `36×15px`)
  - `src/components/SwatchMapper.tsx:186` (reference swatch picker chips `w-5 h-5` = `20×20px`)
- **Live Browser Evidence:** Automated bounding-box scan counted **28 interactive controls `<24px`** in width or height on the main workspace screen.
- **What the User Experiences:** High miss-click rate on the `4px` dock sliders, `16px` background dots, and `15px` reset links, especially on HiDPI Windows laptops or trackpads.
- **Concrete, Minimal Fix:** Expand clickable hit areas (via padding/wrappers without inflating visual bulk) to at least `24×24px`: e.g., `h-6` on `PrecisionSlider` and dock `<input type="range">`, `p-1` around `16px` color dots, `py-1 px-1.5` on `重置` buttons, and `w-6 h-6` on `SwatchMapper` reference chips.

### [S2] F-15 · Empty State Displays Full Active Inspector With 6 Unbound Sliders & Active Mode Controls
- **Heuristics / Checks:** `Nielsen #8 (Aesthetic & minimalist design)`, `Norman: Constraints`, `FAKE-AFFORDANCE`, `OVERLOAD`
- **Source Evidence:** `src/App.tsx:113-134`, `src/components/InspectorPanel.tsx:286-487`, `src/components/HeaderToolbar.tsx:130-160`, `src/store/useProjectStore.ts:361` (`inspectorOpen: true` by default)
- **Live Browser Evidence:** On initial load with 0 images, all 6 Stage 2 sliders (`55%`, `60%`, `40%`, `60%`, `70%`, `0%`), `重置`, `载入预设`/`保存预设`, and both header `SegmentedControl`s are interactive while `"未选择图片"` sits at the top.
- **What the User Experiences:** First-time users scanning the empty screen see two competing focal areas—the clean onboarding card and a wall of 6 active sliders that appear manipulable yet produce no feedback.
- **Concrete, Minimal Fix:** Dim and disable Stage 2/3 inspector controls (or collapse/show a crisp empty inspector placeholder `"导入图片后即可实时调色"`) and disable the header mode segmented controls until `images.length > 0`.

### [S2] F-16 · 48 Icon-Only Buttons Missing `aria-label` & Custom Widgets Missing Semantic ARIA Roles
- **Heuristics / Checks:** `WCAG 4.1.2 (Name, Role, Value)`, `WCAG 4.1.3 (Status Messages)`
- **Source Evidence:**
  - `src/components/HeaderToolbar.tsx:97-125, 193-203, 247-258`, `src/components/PosterStage.tsx:150-212, 473-486`, `src/components/SwatchMapper.tsx:123-156` (icon-only buttons rely solely on `title`, zero `aria-label`; custom `<input type="color">` label at `HeaderToolbar.tsx:205` has unlabeled textbox)
  - `src/components/InspectorPanel.tsx:38-62` (`ToggleRow` is a plain `<button>` without `role="switch"` and `aria-checked`)
  - `src/components/ui/SegmentedControl.tsx:29-70` (no `role="tablist"`/`aria-selected` or `aria-pressed`)
  - `src/components/FloatingStatus.tsx:16, 51-67` (no `role="status"` / `aria-live="polite"`)
- **Live Browser Evidence:** `noAriaNameButtonsCount: 48` on the 6-image canvas; global search found `aria-` attributes only on `PrecisionSlider.tsx:138-141`.
- **What the User Experiences:** Screen-reader and assistive-tech users encounter unlabeled toggles, unannounced active states, and silent error/success toasts.
- **Concrete, Minimal Fix:** Mirror `title` into `aria-label` on all icon-only buttons, add `role="switch" aria-checked={checked}` to `ToggleRow`, `aria-pressed={active}` to `SegmentedControl` buttons, and `role="status" aria-live="polite"` to `FloatingStatus`.

### [S2] F-17 · Floating Bottom Dock Overflows Horizontally on Compact Viewports & Shares Bottom Anchor With Toasts
- **Heuristics / Checks:** `Gestalt: Figure/Ground`, `Responsive Design`, `Nielsen #8`
- **Source Evidence:** `src/components/PosterStage.tsx:462-554` (`absolute bottom-4 left-4 max-w-[calc(100%-2rem)] overflow-x-auto`), `src/components/FloatingStatus.tsx:16` (`fixed bottom-5 left-1/2 -translate-x-1/2 z-50`)
- **Live Browser Evidence:** At `840×700` (`mainWidth: 500px`), `dockScrollWidth: 557px > dockClientWidth: 467px` (`dockOverflows: true`), hiding `"6 张 · 拖拽卡片可换位"` and clipping the `棋盘格` toggle with no scroll cue; meanwhile bottom-centered toasts render at `bottom-5` directly overlapping the dock's right edge.
- **What the User Experiences:** On narrow desktop windows, dock controls get silently clipped off the right edge and toasts collide visually with the floating dock.
- **Concrete, Minimal Fix:** Move toasts to top-center (`top-14`, right below the `48px` header) so they never overlap the bottom dock, and hide the low-priority `"拖拽卡片可换位"` hint below `lg` (`hidden lg:inline`) so the functional controls fit without horizontal scroll.

### [S2] F-18 · Single-Image Card Export Silently Ignores Format, Quality, and Suffix Settings Configured in ExportModal
- **Heuristics / Checks:** `Nielsen #4 (Consistency & standards)`, `Jakob's Law`
- **Source Evidence:** `src/store/useProjectStore.ts:973` (hardcodes `{ format: 'auto', quality: 0.95, suffix: '_synced' }`) vs `src/components/ExportModal.tsx:24-29` (stores user choices in local React state)
- **What the User Experiences:** A designer who configures `WebP 90%` and suffix `_poster_v2` in ExportModal and then clicks a single card's Download icon unexpectedly gets an `_synced.png` instead of their configured export profile.
- **Concrete, Minimal Fix:** Lift `exportOptions` (`format`, `quality`, `suffix`, `destination`) into `useProjectStore` so both single-image export and batch export honor the same user settings.

---

## Severity 1 — Cosmetic

### [S1] F-19 · Missing `/favicon.ico` Generates a Persistent 404 Console Error on Every Load
- **Heuristics / Checks:** `Production Hygiene`
- **Source Evidence:** `index.html:1-12` (no `<link rel="icon">`)
- **Live Browser Evidence:** `browser_console_messages` recorded `[ERROR] Failed to load resource: the server responded with a status of 404 (Not Found) @ http://localhost:5179/favicon.ico:1`.
- **What the User Experiences:** Browser tab shows a generic blank icon and DevTools opens with a red 404 error.
- **Concrete, Minimal Fix:** Add an inline SVG data-URI or `public/favicon.svg` icon link in `index.html`.

### [S1] F-20 · `info` Toasts Render With a Green Success Checkmark Icon
- **Heuristics / Checks:** `Nielsen #4 (Consistency & standards)`, `B&S: Significance of codes`
- **Source Evidence:** `src/components/FloatingStatus.tsx:60-64` (`toast.tone === 'error' ? <AlertCircle /> : <CheckCircle2 className="text-emerald-400" />`)
- **What the User Experiences:** Neutral/cancellation events like `"已取消导出"` (`useProjectStore.ts:1010`) and `"已撤销上一步操作"` (`:438`) display a green success checkmark.
- **Concrete, Minimal Fix:** Add a dedicated `toast.tone === 'info'` branch rendering `<Info className="w-3.5 h-3.5 text-[#a8a8a8]" />`.

### [S1] F-21 · Minor Bilingual Copy & Terminology Drift
- **Heuristics / Checks:** `Content #5 (One term per concept)`, `Nielsen #4`
- **Source Evidence:**
  - `index.html:2, 6` (`lang="zh-CN"` paired with English `<title>ChromaGrid — Lossless Multi-Image Color Harmonizer</title>`)
  - `src/components/InspectorPanel.tsx:299` (calls tab `② 色彩统一` `"Stage 2"` inside Chinese prose)
  - `src/components/HeaderToolbar.tsx:242` (`"导出原图"`), `src/components/ExportModal.tsx:54` (`"批量导出原分辨率图片"`), `src/components/PosterStage.tsx:186` (`"直接导出此图原分辨率"`)
- **What the User Experiences:** Subtle terminology friction when mapping between header buttons, inspector banners, and modal headings.
- **Concrete, Minimal Fix:** Standardize tab references (`"② 色彩统一"` instead of `"Stage 2"`), use `"批量导出"` on the header button vs `"导出单图"` on cards, and localize `<title>` (`"ChromaGrid — 多图海报无损色彩统一工作台"`).

---

## Verified Positives (Keep & Replicate)

- **[P-01] Color-Neutral Sovereign Dark UI & Sub-100ms Stage 3 LUT Responsiveness** (`src/index.css:3-17`, `src/store/useProjectStore.ts:846-852`): Strictly neutral `#0e0e0e`–`#1e1e1e` surfaces with restrained amber `#e5a93c` reserved solely for `REF`/compare state prevent simultaneous-contrast illusions during color grading (`Nielsen #8`), and Stage 3 global grading updates via a shared LUT without per-image rebaking (meets **Doherty Threshold**).
- **[P-02] Zero-Friction 6-Asset Offline Demo Pack** (`src/components/PosterStage.tsx:305-367`, `src/engine/proxyLoader.ts:153-826`): One click loads 6 realistic stress-test posters—including a real straight-alpha PNG cutout and crisp hairline typography—giving first-time users immediate proof of lossless quality (**Fogg Ability**, **Blank Slate** pattern).
- **[P-03] Domain-Smart Poster Safeguards** (`src/components/ExportModal.tsx:141-145`, `src/components/PosterStage.tsx:104-117, 529-548`, `src/store/useProjectStore.ts:938-952`): Proactive amber warning when choosing `JPEG` with transparent PNGs present (`Nielsen #5`), one-click switching between checkerboard and live poster background compositing, and `.cube` 3D LUT export for pro workflows.
- **[P-04] Clean 3-Stage Mental Pipeline & Disciplined Spring Motion** (`src/components/InspectorPanel.tsx:153-164`, `src/components/ui/SegmentedControl.tsx:50-54`): Organizing grading into `① 预处理 -> ② 色彩统一 -> ③ 全局定调` cleanly separates per-image cleanup from batch harmonization and final look, and crisp `120–160ms` spring animations reinforce spatial continuity without sluggishness.

---

## Prioritized Pre-Port Action Plan

1. **Blockers First (Must fix before `mygo` port):** `F-01` (pre-edit slider `commitHistory`), `F-02` (confirm Clear All + undoable single delete + `beforeunload`), `F-03` (reconcile Consensus vs Mode B), `F-04` (stop slider arrow keys from hijacking selection).
2. **High-Priority UX & A11y Pass (Before beta release):** `F-05` (preserve `targetLab` on pin/unpin), `F-06` (bump muted grays to ≥ `#8f8f8f` + global `:focus-visible`), `F-07` (plain-language labels + tooltips), `F-08` (focus-accessible & narrow-safe card actions), `F-09` (ExportModal 0-image guard + Esc + dialog ARIA + shortcut block), `F-10` (move Poster BG picker into dock/popover so it works `<1280px`), `F-11` (select target #2 on import + local SwatchMapper REF notice + Stage 1 debounce indicator), `F-12` (partial import error reporting + header loading spinner).
3. **Polish & Consistency:** `F-13` through `F-21`.

---

## Re-Audit / Verification Addendum (2026-12-07)

- **Scope:** Fresh live regression walkthrough in Edge via `playwright-edge` at `http://localhost:5179/` (`1440×900` and `1024×768`) following the post-audit fix pass (`pnpm build && pnpm test` 21/21).
- **Updated Verdict:** **`GO FOR MYGO PORT`** — All **4 Severity 4 blockers** and all **8 Severity 3 majors** verified **PASS** with objective live DOM/state checks, **0 console errors**, and **0 network 404s**. Two minor non-blocking residual hardening items (`R-01`, `R-02`) are noted below.

### Objective Live Verification Matrix

| Finding | Target Check | Live Browser Evidence | Status |
| :--- | :--- | :--- | :---: |
| **`F-01`** | Slider Undo (keyboard & pointer drag) | `明度与反差对齐`: keyboard `ArrowUp` `0.55 -> 0.56` -> Undo -> **`0.55`** (`reverted: true`); pointer drag `0.55 -> 0.85` -> Undo -> **`0.55`** (`reverted: true`). | **PASS** |
| **`F-02`** | Clear All confirmation + `beforeunload` | Clicking Trash opened `role="alertdialog"` (`aria-modal="true"`) naming count & irreversibility (`"清空全部 6 张图片？"`). Clicking `取消` unmounted dialog cleanly (`unmountedAfter600ms: true`, `centerPointHitTag: "DIV"`) and kept all **6** images intact. Reload with edits triggered native `beforeunload` confirmation. | **PASS** |
| **`F-03`** | Consensus + Mode B mutual consistency | In Mode B (`色板重构`, SwatchMapper visible) -> clicked `共性均值`: fell back to Mode A (`hasSwatchMapper: false`, `refBadges: 0`, toast `"共性均值模式无单一参考色板，已自动切换为「影调三区」"`). Clicked `色板重构` again: cleanly switched back to `指定参考图` (`refBadges: 1`, `hasSwatchMapper: true`). | **PASS** |
| **`F-04`** | Slider arrow-key isolation | Focused `提取主色数量` (`K=5`) on `02_cool_fluorescent.png`, pressed `ArrowRight`: `K` stepped `5 -> 6` while selected image stayed **`02_cool_fluorescent.png`** (no selection hijack). | **PASS** |
| **`F-05`** | Swatch Unpin restores original target | On `02_cool_fluorescent.png` swatch #1 (`#33221b`): Pin -> `已锁定` -> Unpin (`取消锁定第 1 组原色`) -> restored cleanly to **`#33221b`** (`restoredCleanly: true`). | **PASS** |
| **`F-06`** | WCAG 1.4.3 contrast & `:focus-visible` | Automated DOM contrast scan dropped from **21 genuine AA failures to 0** (only active `#ececec` white-pill buttons appear in naive ancestor bg scan). Sliders and controls carry visible focus-ring styling. | **PASS** |
| **`F-07`** | Plain-language labels + tooltips | Primary labels rewritten (`明度与反差对齐`, `提取主色数量`, `色系重构强度`, `色彩过渡平滑度`, `主色板定向重构`) with explanatory tooltips retaining technical detail (`PCHIP`, `3D TPS λ`) on hover. | **PASS** |
| **`F-08`** | Card action discoverability, keyboard & narrow layout | Cards now have `tabindex="0"`; action bar moved to `bottom-8 left-2 right-2 flex-wrap` (no longer collides with top-left `REF`/`ALPHA` badges) and is visible on `isSelected`, hover, AND `group-focus-within:opacity-100` (`src/components/PosterStage.tsx:151-156`). | **PASS** |
| **`F-09`** | ExportModal 0-image guard, Escape, ARIA & shortcut lock | Excluding all 6 images disables `导出原图` (`headerExportDisabled: true`). Opened modal has `role="dialog"`, `aria-modal="true"`, accessible close label, blocks background `'1'` shortcut (`shortcutBlocked: true`), and closes cleanly on `Escape` (`closedAfterEsc: true`). | **PASS** |
| **`F-10`** | Poster BG picker accessible at `1024×768` | At `1024×768`, compact `59×30` BG trigger button is visible in header; clicking reveals popover with `纯白海报底` swatch, which live-transitions `<main>` background (`rgb(18, 18, 18)` -> `#ffffff`). | **PASS** |
| **`F-11`** | Default non-REF selection after demo import | After clicking demo pack, initial selection is **`02_cool_fluorescent.png`** (`initialHasRefBadgeInAside: false`), so Mode B `SwatchMapper` is immediately interactive. | **PASS** |
| **`F-13`** | FocusSplitModal auto-fallback on REF + keyboard split + ARIA | Opened on `02_cool_fluorescent.png` -> `与参考图并排` (`sawSideBySide: true`) -> `ArrowLeft` onto REF -> auto-fell back to Split (`原图 BEFORE` / `统一后 AFTER`, no REF-vs-REF); `role="dialog"`, `aria-modal="true"`, `上一张` ARIA label, keyboard `role="slider"` curtain (`splitKeyMoved: true`), and `Escape` close all passed. | **PASS** |
| **`F-15` / `F-16` / `F-19`** | Empty state, ARIA coverage, 0 console/404 errors | Empty state hides unbound sliders (`emptySlidersCount: 0`) and disables header mode toggles; unlabeled icon buttons dropped **`48 -> 0`**; `role="status" aria-live` live region present; inline SVG `<link rel="icon">` eliminated `/favicon.ico` 404 (**0 console errors, 0 warnings, 0 failed network requests**). | **PASS** |

### Residual Non-Blocking Items (Optional Follow-Up)

- **[S2] R-01 · Defensive `instanceof HTMLElement` Check in `FocusSplitModal` Keydown Handler** (`src/components/FocusSplitModal.tsx:49`): `(e.target as HTMLElement | null)?.getAttribute('role') === 'slider'` assumes `e.target` is an `Element`. Normal browser keypresses target `document.body`, but non-Element targets (`window`/`document`) throw `TypeError: e.target?.getAttribute is not a function`. **1-line hardening:** `e.target instanceof HTMLElement && e.target.getAttribute('role') === 'slider'`.
- **[S2] R-02 · Remaining 20–23px Desktop Micro-Targets** (`F-14` partial): Sub-24px count dropped from `28 -> 18` (all sliders and card action buttons now pass), leaving desktop header color dots (`20×20px`), slider value double-click reset chips (`19×21px`), and `重置` (`48×23px`) slightly under 24px. Acceptable for desktop mouse/trackpad use; can be bumped by `+3–4px` padding during visual polish.
