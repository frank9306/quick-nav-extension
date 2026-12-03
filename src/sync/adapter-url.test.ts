import { describe, expect, it } from "vitest"

import { resolveAdapterUrl } from "./adapter-url"
import type { SyncConfig } from "./settings-model"

const address = (name: string, value: string, sensitive = false) => ({
  name,
  value,
  sensitive
})
const base = "https://example.test/store/"
const cfg = (variables: SyncConfig["variables"], script = "") => ({
  enabled: true,
  script,
  variables
})

describe("adapter request destination", () => {
  it("uses the script's URL variable or declared fixed URL", () => {
    expect(resolveAdapterUrl(cfg([address("STORE", base)]), "item").href).toBe(
      base + "item"
    )
    expect(resolveAdapterUrl(cfg([], "// @connect " + base), "").href).toBe(
      base
    )
    expect(
      resolveAdapterUrl(
        cfg([address("TOKEN", "test", true)], "// @connect " + base),
        base
      ).href
    ).toBe(base)
    const two = [address("SITE", "https://other.test"), address("STORE", base)]
    expect(() => resolveAdapterUrl(cfg(two), "item")).toThrow()
    expect(resolveAdapterUrl(cfg(two, "// @connect $STORE"), "item").href).toBe(
      base + "item"
    )
    expect(
      resolveAdapterUrl(cfg([address("ENDPOINT", base), ...two]), "").href
    ).toBe(base)
  })
  it("limits requests to the selected safe origin", () => {
    for (const url of [
      "http://remote.test",
      "https://me:pw@example.test",
      "file:///tmp/x"
    ]) {
      expect(() =>
        resolveAdapterUrl(cfg([address("STORE", url)]), "")
      ).toThrow()
    }
    expect(() =>
      resolveAdapterUrl(cfg([address("URL", base, true)]), base)
    ).toThrow()
    expect(() =>
      resolveAdapterUrl(cfg([address("URL", base)]), "https://other.test")
    ).toThrow()
    expect(() =>
      resolveAdapterUrl(
        cfg([address("URL", base)]),
        "https://me:pw@example.test"
      )
    ).toThrow()
    expect(
      resolveAdapterUrl(
        cfg([address("ATTRIBUTION", base)], "// @connect https://other.test"),
        "/store"
      ).href
    ).toBe("https://other.test/store")
    expect(
      resolveAdapterUrl(
        cfg([address("HOST", "http://127.0.0.1:8989/")]),
        "/data"
      ).pathname
    ).toBe("/data")
  })
})
