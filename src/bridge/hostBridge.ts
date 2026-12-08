import { isMyGo } from 'mygo-runtime';
import { NativeFileBridge } from '@/mygo';
import { getTranslations } from '@/i18n/useI18n';
import type { ExportFormat } from '@/types/project';

/**
 * HostBridge abstracts local filesystem operations so the React + WebGL2 app
 * runs seamlessly both in pure offline browsers (File System Access API / Blob download)
 * and inside the lightweight egoist/mygo desktop wrapper (WebView2 + Go native multi-core engine).
 */

export interface DirectoryHandleRef {
  name: string;
  nativeHandle: unknown;
}

export interface HostCapabilities {
  runtime: 'web' | 'mygo';
  canWriteDirectoryDirectly: boolean;
  supportsNativeFilePicker: boolean;
  supportsNativeBatchExport: boolean;
}

export interface NativeLocalFile {
  name: string;
  path: string;
  mime: string;
  bytes: Uint8Array;
}

export interface NativeBatchExportTaskInput {
  sourcePath: string;
  outputName: string;
  format: ExportFormat;
  quality: number; // 70..100
  hasAlpha: boolean;
  lutSize: number;
  lutData: Float32Array;
}

export interface NativeBatchExportOutput {
  exportedCount: number;
  failedCount: number;
  outputDir: string;
  errors: string[];
}

export interface HostBridge {
  readonly capabilities: HostCapabilities;
  pickExportDirectory(): Promise<DirectoryHandleRef | null>;
  pickImportFilePaths(): Promise<string[] | null>;
  resolveImagePaths(paths: string[]): Promise<string[]>;
  readLocalFile(filePath: string): Promise<NativeLocalFile>;
  writeBinaryToDirectory(
    dir: DirectoryHandleRef,
    fileName: string,
    data: Uint8Array | Blob
  ): Promise<void>;
  exportBatchNative(
    dir: DirectoryHandleRef,
    tasks: NativeBatchExportTaskInput[]
  ): Promise<NativeBatchExportOutput>;
  saveBlob(fileName: string, blob: Blob): Promise<void>;
  saveText(fileName: string, content: string, mimeType?: string): Promise<void>;
}

interface FSFileWritable {
  write(data: Uint8Array | Blob): Promise<void>;
  close(): Promise<void>;
}

interface FSDirectoryHandle {
  name: string;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<{
    createWritable(): Promise<FSFileWritable>;
  }>;
}

declare global {
  interface Window {
    showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<FSDirectoryHandle>;
    __MYGO_BRIDGE__?: HostBridge;
  }
}

async function binaryToBase64(data: Uint8Array | Blob): Promise<string> {
  const bytes =
    data instanceof Uint8Array ? data : new Uint8Array(await data.arrayBuffer());
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(chunks.join(''));
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const len = binary.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function float32ToBase64(arr: Float32Array): string {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(chunks.join(''));
}

function folderBasename(dirPath: string): string {
  const trimmed = dirPath.replace(/[\\/]+$/, '');
  const parts = trimmed.split(/[\\/]/);
  return parts[parts.length - 1] || trimmed;
}

class MyGoHostBridge implements HostBridge {
  get capabilities(): HostCapabilities {
    return {
      runtime: 'mygo',
      canWriteDirectoryDirectly: true,
      supportsNativeFilePicker: true,
      supportsNativeBatchExport: true,
    };
  }

  async pickExportDirectory(): Promise<DirectoryHandleRef | null> {
    const dlg = getTranslations().nativeDialogs;
    const dirPath = await NativeFileBridge.pickExportDirectory(
      dlg.pickExportDirTitle,
      dlg.pickExportDirBtn
    );
    if (!dirPath) return null;
    return {
      name: folderBasename(dirPath),
      nativeHandle: dirPath,
    };
  }

  async pickImportFilePaths(): Promise<string[] | null> {
    const dlg = getTranslations().nativeDialogs;
    const paths = await NativeFileBridge.pickImportFiles(
      dlg.pickImportImagesTitle,
      dlg.pickImportImagesBtn
    );
    return Array.isArray(paths) ? paths : [];
  }

  async resolveImagePaths(paths: string[]): Promise<string[]> {
    const resolved = await NativeFileBridge.resolveImagePaths(paths);
    return Array.isArray(resolved) ? resolved : [];
  }

  async readLocalFile(filePath: string): Promise<NativeLocalFile> {
    const payload = await NativeFileBridge.readLocalFileBase64(filePath);
    return {
      name: payload.name,
      path: payload.path,
      mime: payload.mime || 'image/png',
      bytes: base64ToUint8Array(payload.base64Data),
    };
  }

  async writeBinaryToDirectory(
    dir: DirectoryHandleRef,
    fileName: string,
    data: Uint8Array | Blob
  ): Promise<void> {
    const dirPath = String(dir.nativeHandle ?? '');
    const b64 = await binaryToBase64(data);
    await NativeFileBridge.writeBase64ToDirectory(dirPath, fileName, b64);
  }

  async exportBatchNative(
    dir: DirectoryHandleRef,
    tasks: NativeBatchExportTaskInput[]
  ): Promise<NativeBatchExportOutput> {
    const dirPath = String(dir.nativeHandle ?? '');
    const res = await NativeFileBridge.exportBatchNative({
      outputDir: dirPath,
      tasks: tasks.map((t) => ({
        sourcePath: t.sourcePath,
        outputName: t.outputName,
        format: t.format,
        quality: Math.round(t.quality),
        hasAlpha: t.hasAlpha,
        lutSize: t.lutSize,
        lutDataBase64: float32ToBase64(t.lutData),
      })),
    });
    const errors = (res.items ?? [])
      .filter((it) => Boolean(it.error))
      .map((it) => `${it.outputName}: ${it.error}`);
    return {
      exportedCount: res.exportedCount,
      failedCount: res.failedCount,
      outputDir: res.outputDir,
      errors,
    };
  }

  async saveBlob(fileName: string, blob: Blob): Promise<void> {
    const dlg = getTranslations().nativeDialogs;
    const b64 = await binaryToBase64(blob);
    await NativeFileBridge.saveBase64File(fileName, b64, dlg.saveFileTitle);
  }

  async saveText(fileName: string, content: string): Promise<void> {
    const dlg = getTranslations().nativeDialogs;
    await NativeFileBridge.saveTextFile(fileName, content, dlg.saveFileTitle);
  }
}

class WebHostBridge implements HostBridge {
  get capabilities(): HostCapabilities {
    return {
      runtime: 'web',
      canWriteDirectoryDirectly:
        typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function',
      supportsNativeFilePicker: false,
      supportsNativeBatchExport: false,
    };
  }

  async pickExportDirectory(): Promise<DirectoryHandleRef | null> {
    if (typeof window === 'undefined' || typeof window.showDirectoryPicker !== 'function') {
      return null;
    }
    try {
      const handle = await window.showDirectoryPicker({
        mode: 'readwrite',
        id: 'chromagrid-export',
      });
      return { name: handle.name, nativeHandle: handle };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') {
        return null;
      }
      throw err;
    }
  }

  async pickImportFilePaths(): Promise<string[] | null> {
    return null;
  }

  async resolveImagePaths(paths: string[]): Promise<string[]> {
    return paths;
  }

  async readLocalFile(_filePath: string): Promise<NativeLocalFile> {
    throw new Error('Local path reading is only available in MyGo desktop mode');
  }

  async writeBinaryToDirectory(
    dir: DirectoryHandleRef,
    fileName: string,
    data: Uint8Array | Blob
  ): Promise<void> {
    const handle = dir.nativeHandle as FSDirectoryHandle;
    const fileHandle = await handle.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    try {
      await writable.write(data);
    } finally {
      await writable.close();
    }
  }

  async exportBatchNative(
    _dir: DirectoryHandleRef,
    _tasks: NativeBatchExportTaskInput[]
  ): Promise<NativeBatchExportOutput> {
    throw new Error('Native Go batch export is only available in MyGo desktop mode');
  }

  async saveBlob(fileName: string, blob: Blob): Promise<void> {
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
  }

  async saveText(
    fileName: string,
    content: string,
    mimeType = 'text/plain;charset=utf-8'
  ): Promise<void> {
    const blob = new Blob([content], { type: mimeType });
    await this.saveBlob(fileName, blob);
  }
}

let activeBridge: HostBridge | null = null;

export function getHostBridge(): HostBridge {
  if (typeof window !== 'undefined' && window.__MYGO_BRIDGE__) {
    return window.__MYGO_BRIDGE__;
  }
  if (!activeBridge) {
    activeBridge = isMyGo() ? new MyGoHostBridge() : new WebHostBridge();
  }
  return activeBridge;
}
