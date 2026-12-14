const DB_NAME = 'eva-control-db';
const DB_VERSION = 1;
let dbPromise;

export function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('records')) {
        const store = db.createObjectStore('records', { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('No se pudo abrir la base de datos local.'));
  });
  return dbPromise;
}
function requestResult(request) {
  return new Promise((resolve,reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Error de almacenamiento.'));
  });
}
export async function getAllRecords() {
  const db = await openDatabase();
  return requestResult(db.transaction('records','readonly').objectStore('records').getAll());
}
export async function putRecord(record) {
  const db = await openDatabase();
  return requestResult(db.transaction('records','readwrite').objectStore('records').put(record));
}
export async function deleteRecord(id) {
  const db = await openDatabase();
  return requestResult(db.transaction('records','readwrite').objectStore('records').delete(id));
}
export async function getSetting(key) {
  const db = await openDatabase();
  const result = await requestResult(db.transaction('settings','readonly').objectStore('settings').get(key));
  return result ? result.value : undefined;
}
export async function setSetting(key, value) {
  const db = await openDatabase();
  return requestResult(db.transaction('settings','readwrite').objectStore('settings').put({ key, value }));
}
export async function replaceAllRecords(records) {
  const db = await openDatabase();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('records','readwrite');
    const store = tx.objectStore('records');
    store.clear();
    records.forEach(record => store.put(record));
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('No se pudo restaurar la copia.'));
    tx.onabort = () => reject(tx.error || new Error('Restauración cancelada.'));
  });
}
