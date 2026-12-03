import { describe, expect, it } from "vitest"

import {
  emptyDocument,
  joiningSnapshot,
  mergeSnapshot,
  project,
  rebasePendingEdits,
  retention,
  validateRemote
} from "./model"
import type { Snapshot } from "./model"

const task = (id: string, text: string) => ({
  kind: "memo" as const,
  id,
  date: "2026-12-03",
  text,
  completed: false,
  createdAt: 1
})
const state: Snapshot = {
  "memo:a": task("a", "收邮件"),
  "memo:b": task("b", "收邮件")
}
describe("full snapshot reconciliation", () => {
  it("retains separately created identical tasks, merges edits in commit order and never replays a stale snapshot", () => {
    const empty = emptyDocument()
    const first = mergeSnapshot(empty, empty, state, 1)
    const changed = mergeSnapshot(
      first,
      first,
      { ...state, "memo:a": task("a", "标题一") },
      2
    )
    expect(mergeSnapshot(changed, first, state, 3)).toEqual(changed)
    const later = mergeSnapshot(
      changed,
      first,
      { ...state, "memo:a": task("a", "标题二") },
      4
    )
    expect(later.rows).toEqual({ ...state, "memo:a": task("a", "标题二") })
    expect(later.history.at(-1)?.changes["memo:a"]).toEqual(task("a", "标题一"))
  })
  it("protects deletion against offline edits, and restores only an explicit selection", () => {
    const first = mergeSnapshot(emptyDocument(), emptyDocument(), state, 1)
    const removed = mergeSnapshot(first, first, {}, 2)
    expect(
      mergeSnapshot(removed, first, { "memo:a": task("a", "旧设备编辑") }, 3)
        .rows
    ).toEqual({})
    expect(
      mergeSnapshot(removed, removed, {}, 4, task("a", "收邮件")).rows
    ).toEqual({ "memo:a": state["memo:a"] })
    expect(mergeSnapshot(removed, removed, {}, retention + 3).history).toEqual(
      []
    )
  })
  it("keeps edits made during upload without reviving an unseen concurrent deletion", () => {
    const base = mergeSnapshot(emptyDocument(), emptyDocument(), state, 1)
    const gone = mergeSnapshot(base, base, { "memo:b": state["memo:b"] }, 2)
    const pending = {
      "memo:a": task("a", "过时编辑"),
      "memo:b": task("b", "离线上传期间新编辑")
    }
    expect(rebasePendingEdits(base.deleted, state, pending, gone)).toEqual({
      "memo:b": pending["memo:b"]
    })
    expect(rebasePendingEdits(gone.deleted, gone.rows, pending, gone)).toEqual(
      pending
    )
  })
  it("keeps a known snapshot when the provider loses its document", () => {
    const base = mergeSnapshot(emptyDocument(), emptyDocument(), state, 1)
    expect(() =>
      validateRemote({ document: null, revision: null }, base, true)
    ).toThrow()
    expect(
      validateRemote({ document: null, revision: null }, emptyDocument(), false)
    ).toEqual(emptyDocument())
    expect(() =>
      validateRemote({ document: { schema: 99 }, revision: "v1" }, base, true)
    ).toThrow()
  })
  it("keeps historical selections distinct even when commits share a millisecond", () => {
    const base = mergeSnapshot(emptyDocument(), emptyDocument(), state, 100)
    const next = mergeSnapshot(base, base, { "memo:a": task("a", "new") }, 100)
    expect(next.history[0].at).toBeLessThan(next.history[1].at)
  })
  it("joins a populated service without publishing untouched bundled bookmarks as edits", () => {
    const n = {
      id: "1",
      url: "https://example.com",
      title: "内置",
      category: "工具",
      description: "",
      tags: [],
      createdAt: 1,
      updatedAt: 1
    }
    const defaults = project([n], [])
    const local = { ...defaults, ...state }
    expect(joiningSnapshot(local, defaults)).toEqual(state)
    const edited = project([{ ...n, title: "我编辑的标题" }], [])
    expect(joiningSnapshot({ ...edited, ...state }, defaults)).toEqual({
      ...edited,
      ...state
    })
  })
  it("ignores local visits, clock changes and casing of hosts in identity", () => {
    const n = {
      id: "1",
      url: "https://Example.com/",
      title: "网址",
      category: "工具",
      description: "",
      tags: [],
      createdAt: 1,
      updatedAt: 1
    }
    expect(project([n], [])).toEqual(
      project([{ ...n, clicks: 8, lastVisitedAt: 99, updatedAt: 99 }], [])
    )
    expect(Object.keys(project([n], []))).toEqual(["nav:https://example.com"])
  })
})
