import { isMyGo } from 'mygo-runtime';
import { NativeFileBridge } from '@/mygo';

/**
 * HostBridge abstracts local filesystem operations so the React + WebGL2 app
 * runs seamlessly both in pure offline browsers (File System Access API / Blob download)
 * and inside the lightweight egoist/mygo desktop wrapper (WebView2 + Go native dialogs).
 */

export interface DirectoryHandleRef {
  name: string;
  nativeHandle: unknown;
}

export interface HostCapabilities {
  runtime: 'web' | 'mygo';
  canWriteDirectoryDirectly: boolean;
}

export interface HostBridge {
  readonly capabilities: HostCapabilities;
  pickExportDirectory(): Promise<DirectoryHandleRef | null>;
  writeBinaryToDirectory(
    dir: DirectoryHandleRef,
    fileName: string,
    data: Uint8Array | Blob
  ): Promise<void>;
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
    };
  }

  async pickExportDirectory(): Promise<DirectoryHandleRef | null> {
    const dirPath = await NativeFileBridge.pickExportDirectory();
    if (!dirPath) return null;
    return {
      name: folderBasename(dirPath),
      nativeHandle: dirPath,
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

  async saveBlob(fileName: string, blob: Blob): Promise<void> {
    const b64 = await binaryToBase64(blob);
    await NativeFileBridge.saveBase64File(fileName, b64);
  }

  async saveText(fileName: string, content: string): Promise<void> {
    await NativeFileBridge.saveTextFile(fileName, content);
  }
}

class WebHostBridge implements HostBridge {
  get capabilities(): HostCapabilities {
    return {
      runtime: 'web',
      canWriteDirectoryDirectly: typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function',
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

  async saveText(fileName: string, content: string, mimeType = 'text/plain;charset=utf-8'): Promise<void> {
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
