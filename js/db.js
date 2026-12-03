/**
 * IndexedDB Persistence Layer for Automation Control Center
 * Stores: robots, executions, incidents, settings
 */
const DB_NAME = "AutomationControlCenterDB";
const DB_VERSION = 1;

const AccDB = (() => {
  let dbInstance = null;

  function open() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("robots")) {
          db.createObjectStore("robots", { keyPath: "id", autoIncrement: true });
        }
        if (!db.objectStoreNames.contains("executions")) {
          const execStore = db.createObjectStore("executions", { keyPath: "id" });
          execStore.createIndex("robotId", "robotId", { unique: false });
          execStore.createIndex("startTime", "startTime", { unique: false });
        }
        if (!db.objectStoreNames.contains("incidents")) {
          const incStore = db.createObjectStore("incidents", { keyPath: "id" });
          incStore.createIndex("robotId", "robotId", { unique: false });
          incStore.createIndex("status", "status", { unique: false });
        }
        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings", { keyPath: "key" });
        }
      };
      req.onsuccess = (e) => {
        dbInstance = e.target.result;
        resolve(dbInstance);
      };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  async function getAll(storeName) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function put(storeName, item) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const req = tx.objectStore(storeName).put(item);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function remove(storeName, key) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async function clearStore(storeName) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const req = tx.objectStore(storeName).clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async function exportAll() {
    const [robots, executions, incidents, settings] = await Promise.all([
      getAll("robots"),
      getAll("executions"),
      getAll("incidents"),
      getAll("settings"),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      version: "1.0",
      robots,
      executions,
      incidents,
      settings,
    };
  }

  async function importAll(data) {
    if (!data || typeof data !== "object") throw new Error("Invalid backup file");
    const stores = ["robots", "executions", "incidents", "settings"];
    for (const s of stores) {
      await clearStore(s);
      if (Array.isArray(data[s])) {
        for (const item of data[s]) {
          await put(s, item);
        }
      }
    }
  }

  return { open, getAll, put, remove, clearStore, exportAll, importAll };
})();
