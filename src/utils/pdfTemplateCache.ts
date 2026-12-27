const DB_NAME = 'seprisa_pdf_template_cache_v1';
const STORE_NAME = 'templates';
const memoryCache = new Map<string, ArrayBuffer>();

function openCacheDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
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
}

async function idbGetTemplate(key: string): Promise<ArrayBuffer | null> {
  const db = await openCacheDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof ArrayBuffer && val.byteLength > 0) {
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutTemplate(key: string, data: ArrayBuffer): Promise<void> {
  const db = await openCacheDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Descarga un machote PDF una sola vez y lo persiste en memoria + IndexedDB
 * para evitar volver a consumir transferencia en Vercel al recargar o cerrar el navegador.
 * Siempre retorna una copia (`.slice(0)`) para que los llamadores nunca muten el buffer cacheado.
 */
export async function fetchCachedPdfTemplateBytes(url: string): Promise<ArrayBuffer> {
  const mem = memoryCache.get(url);
  if (mem && mem.byteLength > 0) {
    return mem.slice(0);
  }

  const persisted = await idbGetTemplate(url);
  if (persisted && persisted.byteLength > 0) {
    memoryCache.set(url, persisted);
    return persisted.slice(0);
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`No se pudo cargar el archivo PDF base (${res.status}): ${url}`);
  }
  const fresh = await res.arrayBuffer();
  memoryCache.set(url, fresh);
  void idbPutTemplate(url, fresh);
  return fresh.slice(0);
}
