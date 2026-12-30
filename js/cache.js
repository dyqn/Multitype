// 本机字体缓存：IndexedDB 保存解析元数据与导入字体二进制，全部留在本机浏览器
export const CACHE_VERSION = 1;
const DB_NAME = 'multitype-cache';
const DB_VERSION = 1;
const STORE_META = 'meta';
const STORE_FILES = 'files';
const MAX_FILE_BYTES = 80 * 1024 * 1024;
const MAX_TOTAL_BYTES = 300 * 1024 * 1024;

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB 不可用'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'fingerprint' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('打开缓存失败'));
    req.onblocked = () => reject(new Error('缓存升级被其他标签页阻塞'));
  }).catch((err) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('缓存事务失败'));
    tx.onabort = () => reject(tx.error || new Error('缓存事务被中止'));
  });
}

function reqValue(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('缓存读取失败'));
  });
}

export async function getAllMeta() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    const all = await reqValue(store.getAll());
    const stale = all.filter((r) => r.version !== CACHE_VERSION).map((r) => r.key);
    for (const key of stale) store.delete(key);
    await txDone(tx).catch(() => {});
    return all.filter((r) => r.version === CACHE_VERSION);
  } catch {
    return [];
  }
}

export async function putMetas(records) {
  if (!records || !records.length) return false;
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    for (const record of records) {
      store.put({ ...record, version: CACHE_VERSION });
    }
    await txDone(tx);
    return true;
  } catch {
    return false;
  }
}

export async function deleteMetaKeys(keys) {
  if (!keys || !keys.length) return false;
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    for (const key of keys) store.delete(key);
    await txDone(tx);
    return true;
  } catch {
    return false;
  }
}

export async function getFileRecord(fingerprint) {
  if (!fingerprint) return null;
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_FILES, 'readonly');
    return (await reqValue(tx.objectStore(STORE_FILES).get(fingerprint))) || null;
  } catch {
    return null;
  }
}

export async function getAllFileRecords() {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_FILES, 'readonly');
    return (await reqValue(tx.objectStore(STORE_FILES).getAll())) || [];
  } catch {
    return [];
  }
}

async function evictOldFiles(store, incomingBytes) {
  const files = await reqValue(store.getAll());
  let total = files.reduce((sum, r) => sum + (r.size || r.buffer?.byteLength || 0), 0) + incomingBytes;
  if (total <= MAX_TOTAL_BYTES) return;
  files.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
  for (const file of files) {
    if (total <= MAX_TOTAL_BYTES) break;
    store.delete(file.fingerprint);
    total -= file.size || file.buffer?.byteLength || 0;
  }
}

export async function putFileRecord(fingerprint, fileName, buffer) {
  if (!fingerprint || !buffer || buffer.byteLength > MAX_FILE_BYTES) return false;
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_FILES, 'readwrite');
    const store = tx.objectStore(STORE_FILES);
    await evictOldFiles(store, buffer.byteLength);
    store.put({ fingerprint, fileName, size: buffer.byteLength, buffer, addedAt: Date.now() });
    await txDone(tx);
    return true;
  } catch {
    return false;
  }
}

export async function deleteFileRecord(fingerprint) {
  if (!fingerprint) return false;
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_FILES, 'readwrite');
    tx.objectStore(STORE_FILES).delete(fingerprint);
    await txDone(tx);
    return true;
  } catch {
    return false;
  }
}

export async function clearCache() {
  try {
    const db = await openDB();
    const tx = db.transaction([STORE_META, STORE_FILES], 'readwrite');
    tx.objectStore(STORE_META).clear();
    tx.objectStore(STORE_FILES).clear();
    await txDone(tx);
    return true;
  } catch {
    return false;
  }
}

export async function getCacheStats() {
  try {
    const [metas, files] = await Promise.all([getAllMeta(), getAllFileRecords()]);
    return {
      metaCount: metas.length,
      fileCount: files.length,
      fileBytes: files.reduce((sum, r) => sum + (r.size || r.buffer?.byteLength || 0), 0),
    };
  } catch {
    return { metaCount: 0, fileCount: 0, fileBytes: 0 };
  }
}
