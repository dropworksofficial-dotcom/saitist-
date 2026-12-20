/**
 * Local IndexedDB media persistence for user-uploaded photos and videos.
 * Keeps large binary blobs out of Firestore documents while preserving
 * instant playback across refreshes and offline field sessions.
 */

const DB_NAME = 'saitist_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'media_blobs';

interface StoredMediaRecord {
  id: string;
  blob: Blob;
  name: string;
  mimeType: string;
  kind: 'image' | 'video';
  createdAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;
const urlCache = new Map<string, string>();

function openMediaDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function compressImageIfNeeded(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.size <= 700_000) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const srcUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(srcUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          resolve(blob || file);
        },
        'image/jpeg',
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(srcUrl);
      resolve(file);
    };
    img.src = srcUrl;
  });
}

export async function saveMediaBlob(
  id: string,
  file: File,
  kind: 'image' | 'video'
): Promise<string> {
  const blob = kind === 'image' ? await compressImageIfNeeded(file) : file;
  const db = await openMediaDb();
  const record: StoredMediaRecord = {
    id,
    blob,
    name: file.name,
    mimeType: blob.type || file.type,
    kind,
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const objUrl = URL.createObjectURL(blob);
  urlCache.set(id, objUrl);
  return objUrl;
}

export async function getMediaObjectUrl(id: string): Promise<string | null> {
  if (!id) return null;
  const cached = urlCache.get(id);
  if (cached) return cached;

  try {
    const db = await openMediaDb();
    const record = await new Promise<StoredMediaRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredMediaRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record) return null;
    const objUrl = URL.createObjectURL(record.blob);
    urlCache.set(id, objUrl);
    return objUrl;
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(id: string): Promise<void> {
  if (!id) return;
  const cached = urlCache.get(id);
  if (cached) {
    URL.revokeObjectURL(cached);
    urlCache.delete(id);
  }
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cleanup failures
  }
}
