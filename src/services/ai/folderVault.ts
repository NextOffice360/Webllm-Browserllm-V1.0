import { db } from '@/services/db/database';

/**
 * Leaf module for the linked OS folder vault (File System Access API).
 * Kept free of imports from `modelVault.ts`/`resumableFetch.ts` so the
 * folder helpers can be shared without an import cycle
 * (modelVault → resumableFetch → folderVault, resumableFetch → folderVault).
 */

export interface FolderGgufFile {
  name: string;
  sizeBytes: number;
  file: File;
}

export const VAULT_HANDLE_KEY = 'primary-models-vault';

interface WindowWithDirectoryPicker extends Window {
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}

interface PermissionHandle extends FileSystemDirectoryHandle {
  queryPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export function isFolderVaultSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === 'function';
}

export async function linkModelVaultFolder(): Promise<{ ok: boolean; name?: string; error?: string }> {
  const w = window as WindowWithDirectoryPicker;
  if (!w.showDirectoryPicker) {
    return {
      ok: false,
      error: 'Folder linking requires Chrome or Edge desktop/Android (File System Access API).',
    };
  }
  try {
    const handle = await w.showDirectoryPicker({ mode: 'readwrite' });
    await db.folderHandles.put({
      id: VAULT_HANDLE_KEY,
      name: handle.name,
      handle,
      updatedAt: Date.now(),
    });
    return { ok: true, name: handle.name };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function disconnectModelVaultFolder(): Promise<void> {
  await db.folderHandles.delete(VAULT_HANDLE_KEY);
}

export async function reconnectModelVaultFolder(): Promise<boolean> {
  const entry = await db.folderHandles.get(VAULT_HANDLE_KEY);
  if (!entry) return false;
  const h = entry.handle as PermissionHandle;
  try {
    if (h.requestPermission) {
      const res = await h.requestPermission({ mode: 'readwrite' });
      return res === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

export async function readFolderGgufFiles(): Promise<{
  linkedFolderName: string | null;
  folderPermissionNeeded: boolean;
  folderFiles: FolderGgufFile[];
}> {
  try {
    const entry = await db.folderHandles.get(VAULT_HANDLE_KEY);
    if (!entry) {
      return { linkedFolderName: null, folderPermissionNeeded: false, folderFiles: [] };
    }
    const h = entry.handle as PermissionHandle;
    if (h.queryPermission) {
      const perm = await h.queryPermission({ mode: 'read' });
      if (perm !== 'granted') {
        return {
          linkedFolderName: entry.name,
          folderPermissionNeeded: true,
          folderFiles: [],
        };
      }
    }
    const files: FolderGgufFile[] = [];
    const dirWithEntries = h as unknown as {
      entries?: () => AsyncIterable<[string, FileSystemHandle]>;
    };
    if (dirWithEntries.entries) {
      for await (const [name, child] of dirWithEntries.entries()) {
        if (child.kind === 'file' && name.toLowerCase().endsWith('.gguf')) {
          const f = await (child as FileSystemFileHandle).getFile();
          files.push({ name: f.name, sizeBytes: f.size, file: f });
        }
      }
    }
    return {
      linkedFolderName: entry.name,
      folderPermissionNeeded: false,
      folderFiles: files.sort((a, b) => a.name.localeCompare(b.name)),
    };
  } catch {
    return { linkedFolderName: null, folderPermissionNeeded: false, folderFiles: [] };
  }
}

/**
 * Optionally mirrors downloaded GGUF weights into a user-linked OS folder
 * so models stay safely backed up on disk across browser profiles or resets.
 */
export async function saveBlobToLinkedFolder(fileName: string, blob: Blob): Promise<boolean> {
  try {
    const entry = await db.folderHandles.get(VAULT_HANDLE_KEY);
    if (!entry) return false;
    const h = entry.handle as PermissionHandle;
    if (h.queryPermission) {
      const perm = await h.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') return false;
    }
    const fileHandle = await h.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}
