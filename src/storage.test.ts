import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DuplicateNavItemError, NavStorage, STORAGE_KEY } from "./storage"
import type { NavItem } from "./storage"

const draft = {
  title: "Atlas",
  url: "https://atlas.example/",
  category: "工具",
  tags: [],
  description: ""
}
const hidden: NavItem = {
  ...draft,
  id: "old",
  createdAt: 1,
  updatedAt: 2,
  deletedAt: 2,
  syncId: "old"
}

describe("launcher bookmark writes", () => {
  let rows: NavItem[]
  const get = vi.fn()
  beforeEach(() => {
    rows = [hidden]
    get
      .mockReset()
      .mockImplementation(async () => ({
        [STORAGE_KEY]: structuredClone(rows)
      }))
    vi.stubGlobal("chrome", {
      storage: {
        local: {
          get,
          set: async (value: Record<string, NavItem[]>) => {
            rows = structuredClone(value[STORAGE_KEY])
          }
        }
      }
    })
    vi.stubGlobal("navigator", {
      locks: {
        request: (_name: string, callback: () => Promise<unknown>) => callback()
      }
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it("allows re-collecting a deleted URL and preserves its sync record through pinning and visiting", async () => {
    const added = await NavStorage.addNavItem(draft)
    await NavStorage.togglePinned(added.id)
    await NavStorage.incrementClicks(added.id)
    await expect(NavStorage.addNavItem(draft)).rejects.toBeInstanceOf(
      DuplicateNavItemError
    )
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject(hidden)
    expect(await NavStorage.getNavItems()).toMatchObject([
      { id: added.id, pinned: true, clicks: 1 }
    ])
  })

  it("leaves stored data intact on a read failure", async () => {
    get.mockRejectedValueOnce(new Error("storage unavailable"))
    await expect(NavStorage.addNavItem(draft)).rejects.toThrow(
      "storage unavailable"
    )
    expect(rows).toEqual([hidden])
  })
})
