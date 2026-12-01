export type KeyValueStore = {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

export function createMemoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = { ...initial }
  return {
    async get(key) {
      return data[key] ?? null
    },
    async set(key, value) {
      data[key] = value
    },
    async remove(key) {
      delete data[key]
    },
  }
}

const DB_NAME = 'nimbo'
const DB_STORE = 'kv'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open IndexedDB'))
  })
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readonly')
    const request = tx.objectStore(DB_STORE).get(key)
    request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null)
    request.onerror = () => reject(request.error ?? new Error('Could not read IndexedDB'))
  })
}

async function idbSet(key: string, value: string): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite')
    const request = tx.objectStore(DB_STORE).put(value, key)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('Could not write IndexedDB'))
  })
}

async function idbRemove(key: string): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite')
    const request = tx.objectStore(DB_STORE).delete(key)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('Could not clear IndexedDB'))
  })
}

/**
 * IndexedDB is the primary save. localStorage mirrors it so a private-mode
 * failure or an older browser still keeps the learner's progress.
 */
export function createBrowserStore(): KeyValueStore {
  return {
    async get(key) {
      try {
        const fromIdb = await idbGet(key)
        if (fromIdb != null) return fromIdb
      } catch {
        // Fall through to the mirror.
      }
      try {
        return localStorage.getItem(key)
      } catch {
        return null
      }
    },
    async set(key, value) {
      try {
        localStorage.setItem(key, value)
      } catch {
        // Ignore quota or privacy errors and still try IndexedDB.
      }
      try {
        await idbSet(key, value)
      } catch {
        if (!readLocal(key)) throw new Error('Could not save progress on this device')
      }
    },
    async remove(key) {
      try {
        localStorage.removeItem(key)
      } catch {
        // Ignore.
      }
      try {
        await idbRemove(key)
      } catch {
        // The mirror is already gone.
      }
    },
  }
}

function readLocal(key: string): boolean {
  try {
    return localStorage.getItem(key) != null
  } catch {
    return false
  }
}
