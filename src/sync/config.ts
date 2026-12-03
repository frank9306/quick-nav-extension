import { readFileSync } from "fs"

import { readSettings, type SyncConfig } from "./settings-model"

export type { SyncConfig } from "./settings-model"

const exampleScript = readFileSync(
  __dirname + "/../../examples/http/adapter.js",
  "utf8"
)
export const initialConfig: SyncConfig = {
  enabled: false,
  variables: [],
  script: exampleScript
}

let opening: Promise<IDBDatabase> | undefined
function database() {
  if (!opening)
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("quicknav-sync-v1", 1)
      req.onupgradeneeded = () => req.result.createObjectStore("state")
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => {
        opening = undefined
        reject(req.error)
      }
    })
  return opening
}
export async function getValue<T>(key: string): Promise<T | undefined> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const r = db.transaction("state").objectStore("state").get(key)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
export async function saveValues(values: Record<string, unknown>) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const t = db.transaction("state", "readwrite")
    const s = t.objectStore("state")
    for (const [k, v] of Object.entries(values)) {
      if (v === undefined) s.delete(k)
      else s.put(v, k)
    }
    t.oncomplete = () => resolve()
    t.onabort = () => reject(t.error)
    t.onerror = () => reject(t.error)
  })
}
export async function config() {
  return readSettings(
    (await getValue<Parameters<typeof readSettings>[0]>("config")) ??
      initialConfig
  )
}
