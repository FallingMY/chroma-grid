import type { ExportFormat } from '@/types/project';

export interface ExportWorkerRequest {
  id: string;
  file: File;
  hasAlpha: boolean;
  lutSize: number;
  lutData: Float32Array;
  format: ExportFormat;
  quality: number;
}

export interface ExportWorkerSuccess {
  id: string;
  ok: true;
  buffer: ArrayBuffer;
  mime: string;
  ext: string;
  width: number;
  height: number;
}

export interface ExportWorkerError {
  id: string;
  ok: false;
  error: string;
}

export type ExportWorkerResponse = ExportWorkerSuccess | ExportWorkerError;

function resolveOutputFormat(
  format: ExportFormat,
  hasAlpha: boolean,
  file: File
): { mime: string; ext: string } {
  if (format === 'png') return { mime: 'image/png', ext: 'png' };
  if (format === 'jpeg') return { mime: 'image/jpeg', ext: 'jpg' };
  if (format === 'webp') return { mime: 'image/webp', ext: 'webp' };

  // 'auto': preserve transparency as PNG, otherwise retain original JPEG/WebP/PNG
  if (hasAlpha) {
    return { mime: 'image/png', ext: 'png' };
  }

  const mimeLower = (file.type || '').toLowerCase();
  const nameLower = (file.name || '').toLowerCase();

  if (mimeLower === 'image/jpeg' || mimeLower === 'image/jpg' || /\.jpe?g$/.test(nameLower)) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (mimeLower === 'image/webp' || /\.webp$/.test(nameLower)) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return { mime: 'image/png', ext: 'png' };
}

async function decodeFullResBitmap(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, {
      imageOrientation: 'from-image',
      premultiplyAlpha: 'none',
    });
  } catch {
    try {
      return await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
    } catch {
      return await createImageBitmap(file);
    }
  }
}

/**
 * Applies exact Float32 trilinear interpolation of an R-fastest N^3 LUT
 * to straight-alpha RGBA pixel data, leaving the Alpha channel 100% untouched byte-for-byte.
 */
export function applyLutTrilinearInPlace(
  pixels: Uint8ClampedArray,
  lutData: Float32Array,
  lutSize: number
): void {
  const maxIdx = lutSize - 1;
  const inv255Scale = maxIdx / 255;
  const strideG = lutSize * 3;
  const strideB = lutSize * lutSize * 3;
  const len = pixels.length;

  for (let i = 0; i < len; i += 4) {
    // Keep fully transparent pixels untouched; alpha byte is never modified
    if (pixels[i + 3] === 0) continue;

    const rScaled = pixels[i] * inv255Scale;
    const gScaled = pixels[i + 1] * inv255Scale;
    const bScaled = pixels[i + 2] * inv255Scale;

    const r0 = rScaled | 0;
    const g0 = gScaled | 0;
    const b0 = bScaled | 0;
    const r1 = r0 < maxIdx ? r0 + 1 : maxIdx;
    const g1 = g0 < maxIdx ? g0 + 1 : maxIdx;
    const b1 = b0 < maxIdx ? b0 + 1 : maxIdx;

    const fr = rScaled - r0;
    const fg = gScaled - g0;
    const fb = bScaled - b0;
    const omr = 1 - fr;
    const omg = 1 - fg;
    const omb = 1 - fb;

    const b0Off = b0 * strideB;
    const b1Off = b1 * strideB;
    const g0Off = g0 * strideG;
    const g1Off = g1 * strideG;
    const r0Off = r0 * 3;
    const r1Off = r1 * 3;

    const i000 = b0Off + g0Off + r0Off;
    const i100 = b0Off + g0Off + r1Off;
    const i010 = b0Off + g1Off + r0Off;
    const i110 = b0Off + g1Off + r1Off;
    const i001 = b1Off + g0Off + r0Off;
    const i101 = b1Off + g0Off + r1Off;
    const i011 = b1Off + g1Off + r0Off;
    const i111 = b1Off + g1Off + r1Off;

    const ombOmg = omb * omg;
    const ombFg = omb * fg;
    const fbOmg = fb * omg;
    const fbFg = fb * fg;

    const w000 = ombOmg * omr;
    const w100 = ombOmg * fr;
    const w010 = ombFg * omr;
    const w110 = ombFg * fr;
    const w001 = fbOmg * omr;
    const w101 = fbOmg * fr;
    const w011 = fbFg * omr;
    const w111 = fbFg * fr;

    const outR =
      lutData[i000] * w000 +
      lutData[i100] * w100 +
      lutData[i010] * w010 +
      lutData[i110] * w110 +
      lutData[i001] * w001 +
      lutData[i101] * w101 +
      lutData[i011] * w011 +
      lutData[i111] * w111;

    const outG =
      lutData[i000 + 1] * w000 +
      lutData[i100 + 1] * w100 +
      lutData[i010 + 1] * w010 +
      lutData[i110 + 1] * w110 +
      lutData[i001 + 1] * w001 +
      lutData[i101 + 1] * w101 +
      lutData[i011 + 1] * w011 +
      lutData[i111 + 1] * w111;

    const outB =
      lutData[i000 + 2] * w000 +
      lutData[i100 + 2] * w100 +
      lutData[i010 + 2] * w010 +
      lutData[i110 + 2] * w110 +
      lutData[i001 + 2] * w001 +
      lutData[i101 + 2] * w101 +
      lutData[i011 + 2] * w011 +
      lutData[i111 + 2] * w111;

    pixels[i] = outR <= 0 ? 0 : outR >= 1 ? 255 : (outR * 255 + 0.5) | 0;
    pixels[i + 1] = outG <= 0 ? 0 : outG >= 1 ? 255 : (outG * 255 + 0.5) | 0;
    pixels[i + 2] = outB <= 0 ? 0 : outB >= 1 ? 255 : (outB * 255 + 0.5) | 0;
  }
}

async function processExportRequest(req: ExportWorkerRequest): Promise<ExportWorkerSuccess> {
  const { id, file, hasAlpha, lutSize, lutData, format, quality } = req;

  if (lutSize < 2 || lutData.length < lutSize * lutSize * lutSize * 3) {
    throw new Error(`Invalid 3D LUT buffer (size=${lutSize}, length=${lutData.length}).`);
  }

  const bitmap = await decodeFullResBitmap(file);
  const width = bitmap.width;
  const height = bitmap.height;

  const canvas = new OffscreenCanvas(width, height);
  const ctx =
    canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }) ??
    canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    bitmap.close();
    throw new Error('OffscreenCanvas 2D context is unavailable in export worker.');
  }

  try {
    try {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
    } finally {
      // Immediately release full-resolution decoded bitmap to minimize peak memory
      bitmap.close();
    }

    const imageData = ctx.getImageData(0, 0, width, height);
    applyLutTrilinearInPlace(imageData.data, lutData, lutSize);
    ctx.putImageData(imageData, 0, 0);

    const { mime, ext } = resolveOutputFormat(format, hasAlpha, file);
    const safeQuality = Math.min(1, Math.max(0.1, Number.isFinite(quality) ? quality : 0.92));

    const blob = await canvas.convertToBlob(
      mime === 'image/png' ? { type: mime } : { type: mime, quality: safeQuality }
    );
    const buffer = await blob.arrayBuffer();

    return {
      id,
      ok: true,
      buffer,
      mime,
      ext,
      width,
      height,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

// Attach DedicatedWorker message handler when running inside a Web Worker context
if (typeof document === 'undefined' && typeof self !== 'undefined') {
  const workerScope = self as unknown as DedicatedWorkerGlobalScope;

  workerScope.onmessage = async (event: MessageEvent<ExportWorkerRequest>) => {
    const req = event.data;
    try {
      const result = await processExportRequest(req);
      workerScope.postMessage(result, [result.buffer]);
    } catch (err) {
      const failure: ExportWorkerError = {
        id: req?.id ?? '',
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
      workerScope.postMessage(failure);
    }
  };
}
