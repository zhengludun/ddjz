/* IndexedDB 存储，失败自动退回 localStorage */
const DB = (function () {
  const NAME = 'dunDunDB';
  const STORE = 'kv';
  const KEY = 'app';
  let opening = null;

  function open() {
    if (!window.indexedDB) return Promise.reject(new Error('no indexedDB'));
    if (!opening) {
      opening = new Promise(function (resolve, reject) {
        const req = indexedDB.open(NAME, 1);
        req.onupgradeneeded = function () {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    }
    return opening;
  }

  function load() {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(KEY);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () {
      try {
        return JSON.parse(localStorage.getItem('dunDunState') || 'null');
      } catch (e) {
        return null;
      }
    });
  }

  function save(state) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(state, KEY);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    }).catch(function () {
      return saveLocal(state);
    });
  }

  function saveLocal(state) {
    try {
      localStorage.setItem('dunDunState', JSON.stringify(state));
      return true;
    } catch (e) {
      // 空间不足时，先牺牲旧记录的照片，保住账目本身
      try {
        const copy = JSON.parse(JSON.stringify(state));
        (copy.records || []).forEach(function (r) { r.photos = []; });
        copy.photoDropped = true;
        localStorage.setItem('dunDunState', JSON.stringify(copy));
        return true;
      } catch (e2) {
        return false;
      }
    }
  }

  return { load: load, save: save };
})();
