import { expect, it } from "vitest"

import { adapterContext, connectionKey, readSettings } from "./settings-model"

const legacy = {
  enabled: true,
  endpoint: "https://example.test/#team",
  secret: "local-fixture",
  script: "async function read() {}"
}
it("opens an existing connection with the same destination, credential and history", async () => {
  const settings = readSettings(legacy)
  expect(settings.enabled).toBe(true)
  expect(settings.script).toBe(legacy.script)
  expect(adapterContext(settings)).toEqual({
    endpoint: legacy.endpoint,
    secret: legacy.secret,
    vars: { ENDPOINT: legacy.endpoint, API_KEY: legacy.secret }
  })
  expect(await connectionKey(settings)).toBe("device:" + legacy.endpoint)
})

it("round-trips named variables and scripts; sensitive values travel only on explicit export", async () => {
  const { exportSettings, importSettings } = await import("./settings-model")
  const a = readSettings(legacy)
  a.variables.push(
    { name: "COLLECTION", value: "个人\n备忘", sensitive: false },
    { name: "TOKEN", value: "other-fixture", sensitive: true }
  )
  const b = readSettings({
    ...legacy,
    script: "different script",
    secret: "different secret"
  })
  const masked = exportSettings(a, "config", false)
  expect(masked).not.toContain("local-fixture")
  expect(masked).not.toContain("other-fixture")
  const imported = importSettings(masked, b)
  expect(imported.enabled).toBe(false)
  expect(imported.script).toBe(a.script)
  expect(adapterContext(imported).vars).toMatchObject({
    TOKEN: "",
    API_KEY: "",
    COLLECTION: "个人\n备忘"
  })
  expect(importSettings(exportSettings(a, "config", true), b)).toEqual({
    ...a,
    enabled: false
  })
  const vars = importSettings(exportSettings(a, "variables", true), b)
  expect(vars.script).toBe(b.script)
  expect(vars.variables).toEqual(a.variables)
})

it("rejects ambiguous imports and keeps credential rotations in the same history", async () => {
  const { exportSettings, importSettings, redactAdapterError } = await import(
    "./settings-model"
  )
  const a = readSettings(legacy)
  a.variables.push(
    { name: "TOKEN", value: "test-password", sensitive: true },
    { name: "GROUP", value: "notes", sensitive: false }
  )
  const encoded = JSON.parse(exportSettings(a, "variables", true))
  expect(() =>
    importSettings(
      JSON.stringify({
        ...encoded,
        variables: [...encoded.variables, encoded.variables[0]]
      }),
      a
    )
  ).toThrow(/重复/)
  expect(() => importSettings("{}", a)).toThrow()
  expect(redactAdapterError("local-fixture test-password", a)).toBe("••• •••")
  const key = await connectionKey(a)
  expect(key).not.toContain("test-password")
  a.variables[2].value = "rotated"
  a.variables.reverse()
  expect(await connectionKey(a)).toBe(key)
  a.variables.find((v) => v.name === "GROUP")!.value = "other"
  expect(await connectionKey(a)).not.toBe(key)
})

it("saves and imports zero or arbitrary variables without adding reserved fields", async () => {
  const { validateSettings, importSettings, exportSettings } = await import(
    "./settings-model"
  )
  const empty = readSettings({ ...legacy, endpoint: "", secret: "" })
  expect(empty.variables).toEqual([])
  const custom = [
    { name: "TOKEN", value: "private", sensitive: true },
    { name: "ENDPOINT", value: "label", sensitive: true },
    { name: "API_KEY", value: "label", sensitive: false }
  ]
  for (const variables of [[], custom]) {
    const config = { ...empty, variables }
    expect(() => validateSettings(config)).not.toThrow()
    for (const kind of ["config", "variables"] as const) {
      expect(
        importSettings(exportSettings(config, kind, true), readSettings(legacy))
          .variables
      ).toEqual(variables)
    }
  }
})

it("isolates scripts without a legacy address while ignoring secret rotation and variable order", async () => {
  const a = { enabled: true, script: "first", variables: [] }
  const key = await connectionKey(a)
  expect(await connectionKey({ ...a, script: "first\nline" })).toBe(
    await connectionKey({ ...a, script: "first\r\nline" })
  )
  expect(await connectionKey({ ...a, script: "second" })).not.toBe(key)
  const publicVar = { name: "GROUP", value: "alpha", sensitive: false }
  const token = { name: "ENDPOINT", value: "private-token", sensitive: true }
  const scoped = await connectionKey({ ...a, variables: [token, publicVar] })
  expect(scoped).not.toContain(token.value)
  expect(scoped).not.toBe(key)
  expect(
    await connectionKey({
      ...a,
      variables: [publicVar, { ...token, value: "rotated" }]
    })
  ).toBe(scoped)
})
