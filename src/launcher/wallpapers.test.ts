import { expect, it } from "vitest"

import { wallpaperChoices } from "./wallpapers"

it("offers six distinct bundled landscapes offline, using the same named choices in settings and the launcher", () => {
  const walls = wallpaperChoices([])
  expect(walls).toHaveLength(6)
  expect(new Set(walls.map((w) => w.url)).size).toBe(6)
  expect(
    walls.every((w) => !!w.name && !!w.url && !w.url.includes("unsplash.com"))
  ).toBe(true)
  expect(
    wallpaperChoices(["https://example.test/one", "data:image/webp;base64,AA"])
  ).toEqual([
    { name: "自选壁纸 1", url: "https://example.test/one" },
    { name: "自选壁纸 2", url: "data:image/webp;base64,AA" }
  ])
})
