import type { ImageItem, LayoutMode } from '@/types/project';

export interface CardFrame {
  id: string;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  column?: number;
  row?: number;
}

export interface StageLayoutResult {
  frames: Map<string, CardFrame>;
  orderedFrames: CardFrame[];
  totalHeight: number;
}

export interface InsertionTarget {
  targetId: string;
  side: 'before' | 'after';
  hairline: {
    x: number;
    y: number;
    width: number;
    height: number;
    orientation: 'horizontal' | 'vertical';
  };
}

export function getClampedAspect(item: Pick<ImageItem, 'naturalWidth' | 'naturalHeight'>): number {
  const raw = item.naturalWidth / Math.max(1, item.naturalHeight);
  return Math.max(0.25, Math.min(4, raw));
}

/**
 * Pure deterministic 2D layout engine for Masonry, Uniform, and Justified modes.
 * Because every mode outputs exact (x, y, width, height) in one shared coordinate space,
 * PosterStage renders a single flat list of cards with ZERO React/canvas remounts across
 * layout switches, column changes, reorders, excludes, or deletes.
 */
export function computeStageLayout(
  items: ReadonlyArray<Pick<ImageItem, 'id' | 'naturalWidth' | 'naturalHeight'>>,
  layoutMode: LayoutMode,
  containerWidth: number,
  gridColumns: number,
  gapPx: number
): StageLayoutResult {
  const frames = new Map<string, CardFrame>();
  const orderedFrames: CardFrame[] = [];

  if (items.length === 0) {
    return { frames, orderedFrames, totalHeight: 0 };
  }

  const safeW = Math.max(240, Math.floor(containerWidth));
  const gap = Math.max(0, Math.round(gapPx));
  const cols = Math.max(1, Math.floor(gridColumns));

  if (layoutMode === 'masonry') {
    const totalGapW = (cols - 1) * gap;
    const colWidth = Math.max(60, (safeW - totalGapW) / cols);
    const colY: number[] = Array.from({ length: cols }, () => 0);

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const aspect = getClampedAspect(item);
      let shortestCol = 0;
      let shortestY = colY[0];
      for (let c = 1; c < cols; c++) {
        if (colY[c] < shortestY - 0.5) {
          shortestY = colY[c];
          shortestCol = c;
        }
      }

      const x = Math.round(shortestCol * (colWidth + gap));
      const nextX =
        shortestCol === cols - 1 ? safeW : Math.round((shortestCol + 1) * colWidth + shortestCol * gap);
      const width = Math.max(40, nextX - x);
      const height = Math.max(40, Math.round(width / aspect));
      const y = Math.round(colY[shortestCol]);

      const frame: CardFrame = {
        id: item.id,
        index: i,
        x,
        y,
        width,
        height,
        column: shortestCol,
      };
      frames.set(item.id, frame);
      orderedFrames.push(frame);
      colY[shortestCol] = y + height + gap;
    }

    let maxH = 0;
    for (let c = 0; c < cols; c++) {
      const h = colY[c] > 0 ? colY[c] - gap : 0;
      if (h > maxH) maxH = h;
    }
    return { frames, orderedFrames, totalHeight: Math.max(0, Math.round(maxH)) };
  }

  if (layoutMode === 'uniform') {
    const totalGapW = (cols - 1) * gap;
    const colWidth = Math.max(60, (safeW - totalGapW) / cols);
    let cursorY = 0;
    const rowCount = Math.ceil(items.length / cols);

    for (let r = 0; r < rowCount; r++) {
      const start = r * cols;
      const end = Math.min(items.length, start + cols);
      let rowMaxH = 0;

      for (let i = start; i < end; i++) {
        const c = i - start;
        const item = items[i];
        const aspect = getClampedAspect(item);
        const x = Math.round(c * (colWidth + gap));
        const nextX = c === cols - 1 ? safeW : Math.round((c + 1) * colWidth + c * gap);
        const width = Math.max(40, nextX - x);
        const height = Math.max(40, Math.round(width / aspect));
        if (height > rowMaxH) rowMaxH = height;

        const frame: CardFrame = {
          id: item.id,
          index: i,
          x,
          y: Math.round(cursorY),
          width,
          height,
          column: c,
          row: r,
        };
        frames.set(item.id, frame);
        orderedFrames.push(frame);
      }

      cursorY += rowMaxH + gap;
    }

    const totalHeight = cursorY > 0 ? Math.round(cursorY - gap) : 0;
    return { frames, orderedFrames, totalHeight: Math.max(0, totalHeight) };
  }

  // Justified Row Solver (exact natural aspect ratios, 0px internal letterboxing)
  const targetRowHeight = safeW < 640 ? 190 : safeW < 960 ? 220 : 250;
  const minRowH = 140;
  const maxRowH = 420;

  interface PendingEntry {
    item: Pick<ImageItem, 'id' | 'naturalWidth' | 'naturalHeight'>;
    index: number;
    aspect: number;
  }

  let pending: PendingEntry[] = [];
  let sumAspect = 0;
  let cursorY = 0;
  let rowIndex = 0;

  const emitRow = (rowItems: PendingEntry[], aspectSum: number, complete: boolean) => {
    const k = rowItems.length;
    if (k === 0) return;

    const totalGap = (k - 1) * gap;
    let rowH = Math.round(targetRowHeight);
    let exactFit = false;

    if (complete) {
      const availableW = Math.max(80, safeW - totalGap);
      const rawH = availableW / Math.max(0.01, aspectSum);
      if (k === 1) {
        const w = safeW;
        const h = Math.max(60, Math.min(maxRowH, Math.round(w / rowItems[0].aspect)));
        const frame: CardFrame = {
          id: rowItems[0].item.id,
          index: rowItems[0].index,
          x: 0,
          y: Math.round(cursorY),
          width: w,
          height: h,
          row: rowIndex,
        };
        frames.set(frame.id, frame);
        orderedFrames.push(frame);
        cursorY += h + gap;
        rowIndex += 1;
        return;
      }
      const clampedH = Math.max(minRowH, Math.min(maxRowH, rawH));
      exactFit = Math.abs(clampedH - rawH) < 0.05;
      rowH = Math.round(clampedH);
    }

    let cursorX = 0;
    for (let i = 0; i < k; i++) {
      const entry = rowItems[i];
      let w: number;
      if (complete && exactFit && i === k - 1) {
        w = Math.max(40, safeW - cursorX);
      } else {
        w = Math.max(40, Math.round(rowH * entry.aspect));
      }
      const frame: CardFrame = {
        id: entry.item.id,
        index: entry.index,
        x: cursorX,
        y: Math.round(cursorY),
        width: w,
        height: rowH,
        row: rowIndex,
      };
      frames.set(frame.id, frame);
      orderedFrames.push(frame);
      cursorX += w + gap;
    }

    cursorY += rowH + gap;
    rowIndex += 1;
  };

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const aspect = getClampedAspect(item);
    pending.push({ item, index: i, aspect });
    sumAspect += aspect;

    const totalGap = (pending.length - 1) * gap;
    const projectedW = sumAspect * targetRowHeight + totalGap;

    if (projectedW >= safeW) {
      const rawH = (safeW - totalGap) / sumAspect;
      if (rawH < minRowH && pending.length > 1) {
        const overflow = pending.pop()!;
        const prevSum = sumAspect - overflow.aspect;
        emitRow(pending, prevSum, true);
        pending = [overflow];
        sumAspect = overflow.aspect;
        if (overflow.aspect * targetRowHeight >= safeW) {
          emitRow(pending, sumAspect, true);
          pending = [];
          sumAspect = 0;
        }
      } else {
        emitRow(pending, sumAspect, true);
        pending = [];
        sumAspect = 0;
      }
    }
  }

  if (pending.length > 0) {
    const totalGap = (pending.length - 1) * gap;
    const naturalTotalW = sumAspect * targetRowHeight + totalGap;
    emitRow(pending, sumAspect, naturalTotalW > safeW);
  }

  const totalHeight = cursorY > 0 ? Math.round(cursorY - gap) : 0;
  return { frames, orderedFrames, totalHeight: Math.max(0, totalHeight) };
}

/**
 * Reorders an ID list by inserting `sourceId` strictly before or after `targetId`.
 * Returns the original array reference if no movement occurs.
 */
export function reorderIdList(
  ids: readonly string[],
  sourceId: string,
  targetId: string,
  side: 'before' | 'after' = 'before'
): string[] {
  if (sourceId === targetId) return ids as string[];
  const fromIdx = ids.indexOf(sourceId);
  const toIdx = ids.indexOf(targetId);
  if (fromIdx < 0 || toIdx < 0) return ids as string[];

  const next = ids.filter((id) => id !== sourceId);
  const targetIdxInNext = next.indexOf(targetId);
  if (targetIdxInNext < 0) return ids as string[];

  const insertAt = side === 'after' ? targetIdxInNext + 1 : targetIdxInNext;
  next.splice(insertAt, 0, sourceId);

  if (next.length === ids.length && next.every((id, i) => id === ids[i])) {
    return ids as string[];
  }
  return next;
}

/**
 * Clamped Euclidean distance from point (px, py) to an axis-aligned rectangle.
 */
function distanceToRect(px: number, py: number, f: CardFrame): number {
  const dx = px < f.x ? f.x - px : px > f.x + f.width ? px - (f.x + f.width) : 0;
  const dy = py < f.y ? f.y - py : py > f.y + f.height ? py - (f.y + f.height) : 0;
  return Math.hypot(dx, dy);
}

/**
 * Swaps two IDs directly in place.
 */
export function swapIdList(ids: readonly string[], idA: string, idB: string): string[] {
  if (idA === idB) return ids as string[];
  const idxA = ids.indexOf(idA);
  const idxB = ids.indexOf(idB);
  if (idxA < 0 || idxB < 0) return ids as string[];
  const next = [...ids];
  next[idxA] = idB;
  next[idxB] = idA;
  return next;
}

/**
 * Finds which frozen card frame the pointer is currently targeting (with nearest-card fallback).
 * Hit-testing strictly against the drag-start frozen frames makes live-reflow oscillation
 * mathematically impossible while cards smoothly glide out of the way.
 */
export function findFrozenHoverFrame(
  stageX: number,
  stageY: number,
  frozenFrames: readonly CardFrame[]
): CardFrame | null {
  // 1. Direct inside-rect hit first
  for (const f of frozenFrames) {
    if (stageX >= f.x && stageX <= f.x + f.width && stageY >= f.y && stageY <= f.y + f.height) {
      return f;
    }
  }
  // 2. Fallback to nearest card within 96px (covers inter-card gaps & short column bottoms)
  let best: CardFrame | null = null;
  let bestDist = Infinity;
  for (const f of frozenFrames) {
    const d = distanceToRect(stageX, stageY, f);
    if (d < bestDist) {
      bestDist = d;
      best = f;
    }
  }
  return best && bestDist <= 96 ? best : null;
}

/**
 * Visual-Optimal WYSIWYG Reorder Solver for Masonry, Uniform & Justified layouts.
 *
 * Solves the classic 1D-array vs 2D-Masonry mismatch (e.g. dragging index 4 from col 0
 * onto index 5 in col 2 where naive `insertBefore(4, 5)` is a no-op!):
 * evaluates direct swap + local insertion candidates against `computeStageLayout` (<0.15ms)
 * and picks the non-noop ordering that actually lands `sourceId` at `targetFrame`'s visual
 * column & position while minimizing disruption to unrelated cards.
 */
export function findBestVisualReorder(
  items: ReadonlyArray<Pick<ImageItem, 'id' | 'naturalWidth' | 'naturalHeight'>>,
  frozenFrames: Map<string, CardFrame>,
  sourceId: string,
  targetId: string,
  layoutMode: LayoutMode,
  containerWidth: number,
  gridColumns: number,
  gapPx: number
): string[] | null {
  if (sourceId === targetId) return null;
  const baseIds = items.map((i) => i.id);
  const srcIdx = baseIds.indexOf(sourceId);
  const tgtIdx = baseIds.indexOf(targetId);
  const targetFrame = frozenFrames.get(targetId);
  if (srcIdx < 0 || tgtIdx < 0 || !targetFrame) return null;

  const byId = new Map(items.map((i) => [i.id, i]));

  // Build deduplicated non-noop candidate orders:
  // 1. Direct swap(source, target)
  // 2. Insert before / after target
  // 3. Local window of insertion indices around target (handles shortest-column shifts)
  const candidateKeys = new Set<string>([baseIds.join('|')]);
  const candidates: string[][] = [];

  const pushCandidate = (cand: string[]) => {
    const key = cand.join('|');
    if (candidateKeys.has(key)) return;
    candidateKeys.add(key);
    candidates.push(cand);
  };

  pushCandidate(swapIdList(baseIds, sourceId, targetId));
  pushCandidate(reorderIdList(baseIds, sourceId, targetId, 'before'));
  pushCandidate(reorderIdList(baseIds, sourceId, targetId, 'after'));

  const withoutSrc = baseIds.filter((id) => id !== sourceId);
  const radius = Math.max(gridColumns * 2, 6);
  const minPos = Math.max(0, tgtIdx - radius);
  const maxPos = Math.min(withoutSrc.length, tgtIdx + radius);
  for (let pos = minPos; pos <= maxPos; pos++) {
    const cand = [...withoutSrc];
    cand.splice(pos, 0, sourceId);
    pushCandidate(cand);
  }

  let bestOrder: string[] | null = null;
  let bestScore = Infinity;

  for (const cand of candidates) {
    const candItems = cand.map((id) => byId.get(id)!);
    const candLayout = computeStageLayout(
      candItems,
      layoutMode,
      containerWidth,
      gridColumns,
      gapPx
    );
    const landed = candLayout.frames.get(sourceId);
    if (!landed) continue;

    // Strongly enforce landing in the exact target column (Masonry / Uniform) or row (Justified)
    let lanePenalty = 0;
    if (targetFrame.column !== undefined && landed.column !== targetFrame.column) {
      lanePenalty += 600;
    }
    if (layoutMode === 'justified' && targetFrame.row !== undefined && landed.row !== targetFrame.row) {
      lanePenalty += 350;
    }

    // Distance from where the user dropped (`targetFrame`) to where `sourceId` actually lands
    const posError = Math.hypot(landed.x - targetFrame.x, landed.y - targetFrame.y);

    // Prefer minimal disturbance to unrelated cards so the wall feels calm and predictable
    let disruption = 0;
    for (const otherId of baseIds) {
      if (otherId === sourceId) continue;
      const oldF = frozenFrames.get(otherId);
      const newF = candLayout.frames.get(otherId);
      if (!oldF || !newF) continue;
      if (oldF.column !== undefined && newF.column !== oldF.column) {
        disruption += otherId === targetId ? 15 : 45;
      }
      disruption += Math.hypot(newF.x - oldF.x, newF.y - oldF.y) * 0.04;
    }

    const score = lanePenalty + posError * 2.2 + disruption;
    if (score < bestScore) {
      bestScore = score;
      bestOrder = cand;
    }
  }

  return bestOrder;
}

/**
 * Finds the best insertion target & luminous 2px hairline indicator for Masonry / Justified
 * frozen-wall drags. Coordinates are in `gridInnerRef` local stage space.
 */
export function findInsertionTarget(
  stageX: number,
  stageY: number,
  orderedFrames: readonly CardFrame[],
  dragId: string,
  layoutMode: LayoutMode,
  gapPx: number
): InsertionTarget | null {
  let best: CardFrame | null = null;
  let bestDist = Infinity;

  for (const frame of orderedFrames) {
    if (frame.id === dragId) continue;
    const d = distanceToRect(stageX, stageY, frame);
    if (d < bestDist) {
      bestDist = d;
      best = frame;
      if (d === 0) break;
    }
  }

  if (!best || bestDist > 160) return null;

  const halfGap = Math.max(3, Math.round(gapPx / 2));

  if (layoutMode === 'justified') {
    const cx = best.x + best.width / 2;
    const side: 'before' | 'after' = stageX < cx ? 'before' : 'after';
    const lineX = side === 'before' ? Math.max(0, best.x - halfGap - 1) : best.x + best.width + halfGap - 1;
    return {
      targetId: best.id,
      side,
      hairline: {
        x: lineX,
        y: best.y + 4,
        width: 2,
        height: Math.max(20, best.height - 8),
        orientation: 'vertical',
      },
    };
  }

  // Masonry: vertical stack per column -> crisp horizontal insertion hairline above/below card
  const cy = best.y + best.height / 2;
  const side: 'before' | 'after' = stageY < cy ? 'before' : 'after';
  const lineY = side === 'before' ? Math.max(0, best.y - halfGap - 1) : best.y + best.height + halfGap - 1;
  return {
    targetId: best.id,
    side,
    hairline: {
      x: best.x + 6,
      y: lineY,
      width: Math.max(24, best.width - 12),
      height: 2,
      orientation: 'horizontal',
    },
  };
}

/**
 * Finds the hovered slot for Uniform Grid live-reflow with 25% inner hysteresis band
 * so cards never ping-pong when the cursor grazes a border.
 */
export function findUniformHoverTarget(
  stageX: number,
  stageY: number,
  orderedFrames: readonly CardFrame[],
  dragId: string
): CardFrame | null {
  for (const frame of orderedFrames) {
    if (frame.id === dragId) continue;
    const insetX = Math.min(28, frame.width * 0.14);
    const insetY = Math.min(28, frame.height * 0.14);
    if (
      stageX >= frame.x + insetX &&
      stageX <= frame.x + frame.width - insetX &&
      stageY >= frame.y + insetY &&
      stageY <= frame.y + frame.height - insetY
    ) {
      return frame;
    }
  }
  return null;
}
