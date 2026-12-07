const DB_NAME = 'luna-capture';
const STORE = 'captures';
const KEEP_COUNT = 12;

const settle = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (transaction) =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });

function open() {
  const request = indexedDB.open(DB_NAME, 1);
  request.onupgradeneeded = () => {
    const store = request.result.createObjectStore(STORE, { keyPath: 'id' });
    store.createIndex('createdAt', 'createdAt');
  };
  return settle(request);
}

async function withStore(mode, work) {
  const db = await open();
  try {
    const transaction = db.transaction(STORE, mode);
    const result = await work(transaction.objectStore(STORE));
    await finished(transaction);
    return result;
  } finally {
    db.close();
  }
}

export function newCaptureId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function saveCapture(record) {
  await withStore('readwrite', (store) => settle(store.put(record)));
  await pruneCaptures();
}

export function getCapture(id) {
  return withStore('readonly', (store) => settle(store.get(id)));
}

export function listCaptures(limit) {
  return withStore('readonly', (store) =>
    new Promise((resolve, reject) => {
      const records = [];
      const request = store.index('createdAt').openCursor(null, 'prev');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || records.length >= limit) {
          resolve(records);
          return;
        }
        records.push(cursor.value);
        cursor.continue();
      };
    }),
  );
}

function pruneCaptures() {
  return withStore('readwrite', (store) =>
    new Promise((resolve, reject) => {
      let seen = 0;
      const request = store.index('createdAt').openKeyCursor(null, 'prev');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        seen += 1;
        if (seen > KEEP_COUNT) store.delete(cursor.primaryKey);
        cursor.continue();
      };
    }),
  );
}
