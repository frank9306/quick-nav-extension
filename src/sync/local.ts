import { MemoStorage } from "../memo-storage"
import type { MemoDayRecord } from "../memo-storage"
import { normalizeNavUrl } from "../nav-utils"
import { NavStorage, STORAGE_KEY } from "../storage"
import type { NavItem } from "../storage"
import { project, rebasePendingEdits, sameRow } from "./model"
import type { Snapshot, SyncDocument } from "./model"

export function withDataLock<T>(fn: () => Promise<T>) {
  return navigator.locks.request(STORAGE_KEY, fn)
}
export function defaultSnapshot() {
  return project(NavStorage.initialNavItems(), [])
}
export async function localSnapshot() {
  const [sites, days] = await Promise.all([
    NavStorage.readSyncItems(),
    MemoStorage.getAllDays()
  ])
  return project(sites, days)
}
export interface Application {
  knownDeleted: SyncDocument["deleted"]
  observed: Snapshot
  target: SyncDocument
}
export async function applyLocal({
  knownDeleted,
  observed,
  target
}: Application) {
  const [sites, days] = await Promise.all([
    NavStorage.readSyncItems(),
    MemoStorage.getAllDays()
  ])
  const current = project(sites, days)
  const rows = rebasePendingEdits(knownDeleted, observed, current, target)
  const now = Date.now()
  let sitesChanged = false
  const existing = new Set<string>()
  const output: NavItem[] = sites.map((site) => {
    if (site.deletedAt) return site
    const k = "nav:" + normalizeNavUrl(site.url)
    existing.add(k)
    const row = rows[k]
    if (sameRow(current[k], row)) return site
    sitesChanged = true
    if (!row || row.kind !== "nav")
      return { ...site, deletedAt: now, updatedAt: now }
    return {
      ...site,
      title: row.title,
      url: row.url,
      category: row.category,
      tags: row.tags,
      description: row.description,
      pinned: row.pinned,
      order: row.order ?? undefined,
      favicon: row.favicon ?? undefined,
      updatedAt: now
    }
  })
  const dayMap = new Map<string, MemoDayRecord>(
    days.map((d) => [d.date, { ...d, tasks: [] }])
  )
  for (const [key, row] of Object.entries(rows)) {
    if (row.kind === "nav") {
      if (!existing.has(key)) {
        const { kind, order, favicon, ...fields } = row
        output.push({
          ...fields,
          order: order ?? undefined,
          favicon: favicon ?? undefined,
          id: crypto.randomUUID(),
          syncId: crypto.randomUUID(),
          createdAt: now,
          updatedAt: now
        })
        sitesChanged = true
      }
    } else {
      let day = dayMap.get(row.date)
      if (!day) {
        day = { date: row.date, updatedAt: now, tasks: [] }
        dayMap.set(row.date, day)
      }
      const old = days
        .find((d) => d.date === row.date)
        ?.tasks.find((t) => t.id === row.id)
      day.tasks.push(
        sameRow(current[key], row) && old
          ? old
          : {
              id: row.id,
              text: row.text,
              completed: row.completed,
              createdAt: row.createdAt,
              updatedAt: now
            }
      )
    }
  }
  const changedDays = [...dayMap.values()]
    .filter((d) => {
      const old = days.find((o) => o.date === d.date)
      return (
        !old ||
        old.tasks.length !== d.tasks.length ||
        d.tasks.some((t) => !old.tasks.includes(t))
      )
    })
    .map((d) => ({ ...d, updatedAt: now }))
  if (changedDays.length) {
    await MemoStorage.importDays(changedDays)
    const channel = new BroadcastChannel("quick-nav-memo")
    channel.postMessage("synced")
    channel.close()
  }
  if (sitesChanged) await NavStorage.setNavItems(output)
}
