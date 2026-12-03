import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { synchronize } from "./engine"
import type { SyncDocument } from "./model"
import { invoke } from "./transport"

const state = vi.hoisted(() => new Map<string, unknown>())
const applied = vi.hoisted(() => vi.fn())
const task = {
  kind: "memo" as const,
  id: "one",
  date: "2026-12-03",
  text: "交电费",
  completed: false,
  createdAt: 5
}
vi.mock("./config", () => ({
  config: async () => ({
    enabled: true,
    variables: [
      { name: "ENDPOINT", value: "https://example.test", sensitive: false },
      { name: "API_KEY", value: "", sensitive: true }
    ],
    script: ""
  }),
  getValue: async (key: string) => structuredClone(state.get(key)),
  saveValues: async (values: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(values))
      state.set(k, structuredClone(v))
  }
}))
vi.mock("./local", () => ({
  withDataLock: (fn: () => unknown) => fn(),
  applyLocal: applied,
  localSnapshot: async () => ({ "memo:one": task }),
  defaultSnapshot: () => ({})
}))
vi.mock("./transport", () => ({ invoke: vi.fn() }))
beforeEach(() => {
  state.clear()
  vi.clearAllMocks()
  vi.stubGlobal("navigator", {
    locks: { request: (_name: string, fn: () => unknown) => fn() }
  })
  vi.stubGlobal("chrome", { storage: { local: { set: vi.fn() } } })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
it("rereads a busy provider and completes the pending intent within the same sync", async () => {
  vi.useFakeTimers()
  let writes = 0
  vi.mocked(invoke).mockImplementation(async (_c, method) => {
    if (method === "read") return { revision: null, document: null }
    return ++writes === 6
  })
  const result = expect(synchronize()).resolves.toBeUndefined()
  await vi.runAllTimersAsync()
  await result
  expect(writes).toBe(6)
  expect(applied).toHaveBeenCalledOnce()
})
it("recognizes the receipt after a lost write response and applies that commit just once", async () => {
  let remote: SyncDocument | undefined
  let writes = 0
  vi.mocked(invoke).mockImplementation(async (_c, method, ...args) => {
    if (method === "read")
      return { revision: remote ? "1" : null, document: remote ?? null }
    writes++
    remote = structuredClone(args[0] as SyncDocument)
    throw Error("连接中断")
  })
  await expect(synchronize()).rejects.toThrow("连接中断")
  expect(applied).not.toHaveBeenCalled()
  await synchronize()
  expect(writes).toBe(1)
  expect(remote?.history).toHaveLength(1)
  expect(applied.mock.calls[0][0].target.rows["memo:one"]).toEqual(task)
})
