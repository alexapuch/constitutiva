/**
 * Persistencia local en IndexedDB para imágenes pegadas/subidas y planos del PIPC Bancario.
 * Sobrevive recargas, nuevos commits/deploys y cierres de pestaña sin saturar localStorage
 * ni la base de datos remota (Supabase).
 */

const DB_NAME = 'pipc_bank_media_v1';
const STORE_NAME = 'media';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openMediaDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function idbSaveBranchMediaBatch(
  branchId: string,
  entries: [string, string][]
): Promise<void> {
  if (!branchId || entries.length === 0) return;
  const db = await openMediaDB();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const [key, value] of entries) {
        if (value && typeof value === 'string') {
          store.put(value, `${branchId}::${key}`);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // ignore storage errors silently
  }
}

export async function idbLoadBranchMediaMap(branchId: string): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!branchId) return result;
  const db = await openMediaDB();
  if (!db) return result;
  const prefix = `${branchId}::`;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const fullKey = String(cursor.key);
          const val = cursor.value;
          if (typeof val === 'string' && fullKey.startsWith(prefix)) {
            result.set(fullKey.slice(prefix.length), val);
          }
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
  return result;
}

export async function idbDeleteBranchMedia(branchId: string): Promise<void> {
  if (!branchId) return;
  const db = await openMediaDB();
  if (!db) return;
  const prefix = `${branchId}::`;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}
