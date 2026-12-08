import { zipSync } from 'fflate';
import { getHostBridge } from '@/bridge/hostBridge';
import type { Lut3D } from '@/types/color';
import type {
  ExportDestination,
  ExportFormat,
  ExportOptions,
  ExportProgress,
  ImageItem,
} from '@/types/project';
import type {
  ExportWorkerRequest,
  ExportWorkerResponse,
  ExportWorkerSuccess,
} from './exportWorker';

export interface BatchExportTask {
  item: ImageItem;
  fullLut: Lut3D;
}

export interface SingleExportResult {
  fileName: string;
  width: number;
  height: number;
  byteLength: number;
  mime: string;
}

export interface BatchExportResult {
  cancelled: boolean;
  exportedCount: number;
  destination: ExportDestination;
  directoryName?: string;
  zipFileName?: string;
  usedNativeEngine?: boolean;
}

interface PendingJob {
  resolve: (value: ExportWorkerSuccess) => void;
  reject: (reason: Error) => void;
}

let sharedWorker: Worker | null = null;
let jobCounter = 0;
const pendingJobs = new Map<string, PendingJob>();

function getOrCreateExportWorker(): Worker {
  if (sharedWorker) return sharedWorker;

  const worker = new Worker(new URL('./exportWorker.ts', import.meta.url), {
    type: 'module',
  });

  worker.onmessage = (event: MessageEvent<ExportWorkerResponse>) => {
    const res = event.data;
    const job = pendingJobs.get(res.id);
    if (!job) return;
    pendingJobs.delete(res.id);

    if (res.ok) {
      job.resolve(res);
    } else {
      job.reject(new Error(res.error || 'Image export worker failed.'));
    }
  };

  worker.onerror = (event: ErrorEvent) => {
    const err = new Error(event.message || 'Export worker encountered an unexpected error.');
    for (const job of pendingJobs.values()) {
      job.reject(err);
    }
    pendingJobs.clear();
    worker.terminate();
    if (sharedWorker === worker) {
      sharedWorker = null;
    }
  };

  sharedWorker = worker;
  return worker;
}

export function disposeExportWorker(): void {
  if (sharedWorker) {
    for (const job of pendingJobs.values()) {
      job.reject(new Error('Export worker was disposed before completion.'));
    }
    pendingJobs.clear();
    sharedWorker.terminate();
    sharedWorker = null;
  }
}

function gradeImageInWorker(
  item: ImageItem,
  fullLut: Lut3D,
  format: ExportFormat,
  quality: number
): Promise<ExportWorkerSuccess> {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
    return Promise.reject(
      new Error('Full-resolution export requires Web Worker and OffscreenCanvas support.')
    );
  }

  const worker = getOrCreateExportWorker();
  const jobId = `exp_${++jobCounter}_${item.id}`;

  return new Promise<ExportWorkerSuccess>((resolve, reject) => {
    pendingJobs.set(jobId, { resolve, reject });
    const message: ExportWorkerRequest = {
      id: jobId,
      file: item.file,
      hasAlpha: item.hasAlpha,
      lutSize: fullLut.size,
      lutData: fullLut.data,
      format,
      quality,
    };
    // Intentionally clone lutData (~430KB) rather than transferring so caller's Lut3D remains intact
    worker.postMessage(message);
  });
}

function sanitizeFilenameSegment(input: string): string {
  return input
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.+$/, '');
}

/**
 * Builds a filesystem-safe output filename with optional suffix and extension,
 * deduplicating collisions case-insensitively when `usedNames` is provided.
 */
function inferTargetExtension(item: ImageItem, format: ExportFormat): string {
  if (format === 'png') return 'png';
  if (format === 'jpeg') return 'jpg';
  if (format === 'webp') return 'png'; // Go stdlib lossless fallback
  // 'auto'
  if (item.hasAlpha) return 'png';
  const lower = item.name.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'jpg';
  return 'png';
}

export function buildOutputFilename(
  originalName: string,
  suffix: string,
  ext: string,
  usedNames?: Set<string>
): string {
  const cleanExt = ext.replace(/^\.+/, '').toLowerCase() || 'png';
  const safeSuffix = sanitizeFilenameSegment(suffix);

  const normalized = originalName.trim();
  const lastDot = normalized.lastIndexOf('.');
  const rawStem = lastDot > 0 ? normalized.slice(0, lastDot) : normalized;
  const stem = sanitizeFilenameSegment(rawStem) || 'image';

  let candidate = `${stem}${safeSuffix}.${cleanExt}`;
  if (!usedNames) {
    return candidate;
  }

  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${stem}${safeSuffix}_${counter}.${cleanExt}`;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function buildZipFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `ChromaGrid_Export_${stamp}.zip`;
}

/**
 * Grades a single image at full original resolution inside the export worker
 * and saves it directly via the active HostBridge.
 */
export async function exportSingleImage(
  item: ImageItem,
  fullLut: Lut3D,
  options: Pick<ExportOptions, 'format' | 'quality' | 'suffix'>,
  onProgress?: (p: ExportProgress) => void
): Promise<SingleExportResult> {
  onProgress?.({
    active: true,
    current: 1,
    total: 1,
    currentName: item.name,
    phase: 'grading',
  });

  try {
    const result = await gradeImageInWorker(item, fullLut, options.format, options.quality);
    const fileName = buildOutputFilename(item.name, options.suffix, result.ext);

    onProgress?.({
      active: true,
      current: 1,
      total: 1,
      currentName: fileName,
      phase: 'writing',
    });

    const blob = new Blob([result.buffer], { type: result.mime });
    await getHostBridge().saveBlob(fileName, blob);

    onProgress?.({
      active: false,
      current: 1,
      total: 1,
      currentName: fileName,
      phase: 'done',
    });

    return {
      fileName,
      width: result.width,
      height: result.height,
      byteLength: result.buffer.byteLength,
      mime: result.mime,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    onProgress?.({
      active: false,
      current: 1,
      total: 1,
      currentName: item.name,
      phase: 'error',
      error: errorMsg,
    });
    throw err;
  }
}

/**
 * Exports a batch of images serially one-by-one at full original resolution to
 * keep peak memory minimal (even for 30x 4K assets).
 * Supports direct folder output via File System Access API / HostBridge or
 * zero-compression STORE-mode ZIP archive fallback via `fflate`.
 */
export async function exportBatchImages(
  tasks: BatchExportTask[],
  options: ExportOptions,
  onProgress: (p: ExportProgress) => void
): Promise<BatchExportResult> {
  const total = tasks.length;
  if (total === 0) {
    return {
      cancelled: false,
      exportedCount: 0,
      destination: options.destination,
    };
  }

  const bridge = getHostBridge();
  const useDirectory =
    options.destination === 'directory' && bridge.capabilities.canWriteDirectoryDirectly;

  if (useDirectory) {
    const dir = await bridge.pickExportDirectory();
    if (!dir) {
      return {
        cancelled: true,
        exportedCount: 0,
        destination: 'directory',
      };
    }

    const usedNames = new Set<string>();

    // Fast path inside MyGo Desktop: if all items have real local source paths,
    // delegate multi-core full-res decoding + Float32 3D LUT grading straight to Go!
    const canUseNativeEngine =
      bridge.capabilities.supportsNativeBatchExport &&
      tasks.every((t) => Boolean(t.item.sourcePath));

    if (canUseNativeEngine) {
      onProgress({
        active: true,
        current: 0,
        total,
        currentName: dir.name,
        phase: 'grading',
      });
      try {
        const nativeTasks = tasks.map(({ item, fullLut }) => {
          const ext = inferTargetExtension(item, options.format);
          const fileName = buildOutputFilename(item.name, options.suffix, ext, usedNames);
          return {
            sourcePath: item.sourcePath!,
            outputName: fileName,
            format: options.format,
            quality: Math.round(options.quality * 100),
            hasAlpha: item.hasAlpha,
            lutSize: fullLut.size,
            lutData: fullLut.data,
          };
        });
        const res = await bridge.exportBatchNative(dir, nativeTasks);
        if (res.failedCount > 0 && res.exportedCount === 0) {
          throw new Error(res.errors[0] || 'Native Go export failed');
        }
        onProgress({
          active: false,
          current: res.exportedCount,
          total,
          currentName: '',
          phase: 'done',
        });
        return {
          cancelled: false,
          exportedCount: res.exportedCount,
          destination: 'directory',
          directoryName: dir.name,
          usedNativeEngine: true,
        };
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        onProgress({
          active: false,
          current: 0,
          total,
          currentName: '',
          phase: 'error',
          error: errorMsg,
        });
        throw err;
      }
    }

    let currentIndex = 0;
    let currentName = '';

    try {
      for (let i = 0; i < total; i++) {
        const { item, fullLut } = tasks[i];
        currentIndex = i + 1;
        currentName = item.name;

        onProgress({
          active: true,
          current: currentIndex,
          total,
          currentName,
          phase: 'grading',
        });

        const result = await gradeImageInWorker(item, fullLut, options.format, options.quality);
        const fileName = buildOutputFilename(item.name, options.suffix, result.ext, usedNames);

        onProgress({
          active: true,
          current: currentIndex,
          total,
          currentName: fileName,
          phase: 'writing',
        });

        // Write straight to disk and immediately allow GC to reclaim result.buffer
        await bridge.writeBinaryToDirectory(dir, fileName, new Uint8Array(result.buffer));
      }

      onProgress({
        active: false,
        current: total,
        total,
        currentName: '',
        phase: 'done',
      });

      return {
        cancelled: false,
        exportedCount: total,
        destination: 'directory',
        directoryName: dir.name,
      };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      onProgress({
        active: false,
        current: currentIndex,
        total,
        currentName,
        phase: 'error',
        error: errorMsg,
      });
      throw err;
    }
  }

  // ZIP mode (or automatic fallback when directory picker is unavailable)
  const usedNames = new Set<string>();
  const zipEntries: Record<string, Uint8Array> = {};
  let currentIndex = 0;
  let currentName = '';

  try {
    for (let i = 0; i < total; i++) {
      const { item, fullLut } = tasks[i];
      currentIndex = i + 1;
      currentName = item.name;

      onProgress({
        active: true,
        current: currentIndex,
        total,
        currentName,
        phase: 'grading',
      });

      const result = await gradeImageInWorker(item, fullLut, options.format, options.quality);
      const fileName = buildOutputFilename(item.name, options.suffix, result.ext, usedNames);
      zipEntries[fileName] = new Uint8Array(result.buffer);
    }

    const zipFileName = buildZipFilename();
    onProgress({
      active: true,
      current: total,
      total,
      currentName: zipFileName,
      phase: 'writing',
    });

    // STORE mode (level: 0) — PNG/JPEG/WebP files are already compressed, avoiding wasted CPU
    const zipBytes = zipSync(zipEntries, { level: 0 });
    for (const key of Object.keys(zipEntries)) {
      delete zipEntries[key];
    }

    const zipBlob = new Blob([zipBytes as unknown as BlobPart], { type: 'application/zip' });
    await bridge.saveBlob(zipFileName, zipBlob);

    onProgress({
      active: false,
      current: total,
      total,
      currentName: zipFileName,
      phase: 'done',
    });

    return {
      cancelled: false,
      exportedCount: total,
      destination: 'zip',
      zipFileName,
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    onProgress({
      active: false,
      current: currentIndex,
      total,
      currentName,
      phase: 'error',
      error: errorMsg,
    });
    throw err;
  }
}
