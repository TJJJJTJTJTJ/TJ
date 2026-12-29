// Everything is kept on this device, in the browser's own database (IndexedDB).
let opening = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('food-rings', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('foods', { keyPath: 'id' });
      db.createObjectStore('entries', { keyPath: 'id' }).createIndex('date', 'date');
      db.createObjectStore('meals', { keyPath: 'id' });
      db.createObjectStore('profiles', { keyPath: 'from' });
    };
    request.onsuccess = () => {
      request.result.onclose = () => (opening = null);
      resolve(request.result);
    };
    request.onerror = () => {
      opening = null;
      reject(request.error);
    };
  });
  return opening;
}

async function run(store, mode, action, retry = true) {
  const db = await open();
  let transaction;
  try {
    transaction = db.transaction(store, mode);
  } catch (error) {
    if (!retry) throw error; // iOS drops the connection while the app sleeps: reopen once
    opening = null;
    return run(store, mode, action, false);
  }
  return new Promise((resolve, reject) => {
    const request = action(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  });
}

export const getAll = (store) => run(store, 'readonly', (s) => s.getAll());
export const entriesOn = (date) => run('entries', 'readonly', (s) => s.index('date').getAll(date));
export const remove = (store, key) => run(store, 'readwrite', (s) => s.delete(key));
export const put = (store, ...records) =>
  run(store, 'readwrite', (s) => {
    for (const record of records) s.put(record);
  });
