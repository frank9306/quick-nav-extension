import type { MemoDayRecord } from "../memo-storage"
import { normalizeNavUrl } from "../nav-utils"
import type { NavItem } from "../storage"

export type Site = Pick<
  NavItem,
  "url" | "title" | "description" | "category" | "tags"
> & {
  kind: "nav"
  pinned: boolean
  order: number | null
  favicon: string | null
}
export type Note = {
  kind: "memo"
  id: string
  date: string
  text: string
  completed: boolean
  createdAt: number
}
export type Row = Site | Note
export type Snapshot = Record<string, Row>
export type History = { at: number; changes: Record<string, Row | null> }
export type SyncDocument = {
  schema: 1
  rows: Snapshot
  deleted: Record<string, true>
  history: History[]
  acknowledgements: Record<string, number>
}
export const retention = 30 * 24 * 60 * 60 * 1000
export const emptyDocument = (): SyncDocument => ({
  schema: 1,
  rows: {},
  deleted: {},
  history: [],
  acknowledgements: {}
})
export function keyOf(row: Row) {
  return row.kind === "nav"
    ? "nav:" + normalizeNavUrl(row.url)
    : "memo:" + row.id
}
export function project(sites: NavItem[], days: MemoDayRecord[]): Snapshot {
  const rows: Snapshot = {}
  for (const item of sites) {
    if (item.deletedAt) continue
    const row: Site = {
      kind: "nav",
      url: item.url,
      title: item.title,
      description: item.description || "",
      category: item.category,
      tags: item.tags || [],
      pinned: !!item.pinned,
      order: item.order ?? null,
      favicon: item.favicon || null
    }
    rows[keyOf(row)] = row
  }
  for (const day of days)
    for (const task of day.tasks) {
      const row: Note = {
        kind: "memo",
        id: task.id,
        date: day.date,
        text: task.text,
        completed: task.completed,
        createdAt: task.createdAt
      }
      rows[keyOf(row)] = row
    }
  return rows
}
export function sameRow(a: Row | undefined, b: Row | undefined) {
  if (!a || !b) return a === b
  if (a.kind === "memo" && b.kind === "memo")
    return (
      a.id === b.id &&
      a.date === b.date &&
      a.text === b.text &&
      a.completed === b.completed &&
      a.createdAt === b.createdAt
    )
  if (a.kind === "nav" && b.kind === "nav")
    return (
      a.url === b.url &&
      a.title === b.title &&
      a.description === b.description &&
      a.category === b.category &&
      a.pinned === b.pinned &&
      a.order === b.order &&
      a.favicon === b.favicon &&
      JSON.stringify(a.tags) === JSON.stringify(b.tags)
    )
  return false
}
function* localChanges(
  before: Snapshot,
  after: Snapshot,
  knownDeleted: SyncDocument["deleted"],
  targetDeleted: SyncDocument["deleted"]
): Generator<[string, Row | undefined]> {
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const row = after[key]
    if (
      sameRow(row, before[key]) ||
      (row && targetDeleted[key] && !knownDeleted[key])
    )
      continue
    yield [key, row]
  }
}
export function rebasePendingEdits(
  knownDeleted: SyncDocument["deleted"],
  observed: Snapshot,
  current: Snapshot,
  target: SyncDocument
): Snapshot {
  const rows = { ...target.rows }
  for (const [key, row] of localChanges(
    observed,
    current,
    knownDeleted,
    target.deleted
  )) {
    if (row) rows[key] = row
    else delete rows[key]
  }
  return rows
}
export function joiningSnapshot(local: Snapshot, defaults: Snapshot): Snapshot {
  return Object.fromEntries(
    Object.entries(local).filter(([key, row]) => !sameRow(row, defaults[key]))
  )
}
export function mergeSnapshot(
  remote: SyncDocument,
  base: SyncDocument,
  local: Snapshot,
  now: number,
  restore?: Row
): SyncDocument {
  const rows = { ...remote.rows },
    deleted = { ...remote.deleted }
  const changes: History["changes"] = {}
  function assign(key: string, row: Row | undefined) {
    if (sameRow(rows[key], row)) return
    changes[key] = remote.rows[key] || null
    if (row) {
      rows[key] = row
      delete deleted[key]
    } else {
      delete rows[key]
      deleted[key] = true
    }
  }
  for (const [key, row] of localChanges(
    base.rows,
    local,
    base.deleted,
    remote.deleted
  ))
    assign(key, row)
  if (restore) assign(keyOf(restore), restore)
  const history = remote.history.filter((h) => h.at > now - retention)
  if (Object.keys(changes).length)
    history.push({ at: Math.max(now, (history.at(-1)?.at ?? 0) + 1), changes })
  return { ...remote, rows, deleted, history }
}

function object(v: unknown): v is Record<string, any> {
  return !!v && typeof v === "object" && !Array.isArray(v)
}
function validRow(key: string, r: unknown): boolean {
  if (!object(r)) return false
  if (r.kind === "memo")
    return (
      typeof r.id === "string" &&
      !!r.id &&
      key === "memo:" + r.id &&
      /^\d{4}-\d{2}-\d{2}$/.test(r.date) &&
      typeof r.text === "string" &&
      !!r.text.trim() &&
      r.text === r.text.trim() &&
      typeof r.completed === "boolean" &&
      Number.isFinite(r.createdAt)
    )
  if (
    r.kind !== "nav" ||
    typeof r.url !== "string" ||
    !Array.isArray(r.tags) ||
    !r.tags.every((t: unknown) => typeof t === "string")
  )
    return false
  try {
    return (
      key === "nav:" + normalizeNavUrl(r.url) &&
      ["title", "description", "category"].every(
        (k) => typeof r[k] === "string"
      ) &&
      typeof r.pinned === "boolean" &&
      (r.order === null || Number.isFinite(r.order)) &&
      (r.favicon === null || typeof r.favicon === "string")
    )
  } catch {
    return false
  }
}
export function assertDocument(d: unknown): asserts d is SyncDocument {
  if (
    !object(d) ||
    d.schema !== 1 ||
    !object(d.rows) ||
    !object(d.deleted) ||
    !object(d.acknowledgements) ||
    !Array.isArray(d.history) ||
    !Object.entries(d.rows).every(([k, r]) => validRow(k, r)) ||
    !Object.entries(d.deleted).every(
      ([k, v]) => /^(nav|memo):./.test(k) && v === true && !d.rows[k]
    ) ||
    !Object.entries(d.acknowledgements).every(
      ([k, v]) =>
        /^[a-zA-Z0-9-]+$/.test(k) && Number.isSafeInteger(v) && Number(v) >= 0
    ) ||
    !d.history.every(
      (h) =>
        object(h) &&
        Number.isFinite(h.at) &&
        object(h.changes) &&
        Object.entries(h.changes).every(([k, r]) =>
          r === null ? /^(nav|memo):./.test(k) : validRow(k, r)
        )
    )
  )
    throw new Error("服务返回的数据格式不正确，本机数据已保留。")
}

/** A missing or rolled-back provider document must never clear a synchronized profile. */
export function validateRemote(
  response: unknown,
  base: SyncDocument,
  previouslySeen: boolean
): SyncDocument {
  if (
    !object(response) ||
    !(
      response.revision === null ||
      (typeof response.revision === "string" && response.revision.length > 0)
    ) ||
    (response.revision === null) !== (response.document === null)
  )
    throw Error("读取接口返回了无效版本。")
  if (response.document === null) {
    if (previouslySeen)
      throw Error(
        "服务上的同步文件已丢失，请恢复远端文件后重试。本机数据已保留。"
      )
    return emptyDocument()
  }
  const document: unknown = response.document
  assertDocument(document)
  if (
    Object.entries(base.acknowledgements).some(
      ([id, seq]) => (document.acknowledgements[id] || 0) < seq
    )
  )
    throw Error("服务上的同步文件已回退，请检查远端版本。本机数据已保留。")
  return document
}
