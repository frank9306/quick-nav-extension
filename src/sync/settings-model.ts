import { connectionDirective, publicServiceUrl } from "./adapter-url"

export interface SyncVariable {
  name: string
  value: string
  sensitive: boolean
}

export interface SyncConfig {
  enabled: boolean
  script: string
  variables: SyncVariable[]
}

interface LegacyConfig {
  enabled: boolean
  endpoint: string
  secret: string
  script: string
}

export function readSettings(stored: SyncConfig | LegacyConfig): SyncConfig {
  if ("variables" in stored) return stored
  return {
    enabled: stored.enabled,
    script: stored.script,
    variables: [
      { name: "ENDPOINT", value: stored.endpoint, sensitive: false },
      { name: "API_KEY", value: stored.secret, sensitive: true }
    ].filter((v) => v.value)
  }
}

export function adapterContext(c: SyncConfig) {
  const vars: Record<string, string> = Object.fromEntries(
    c.variables.map((v) => [v.name, v.value])
  )
  return { vars, endpoint: vars.ENDPOINT ?? "", secret: vars.API_KEY ?? "" }
}

export async function connectionKey(c: SyncConfig) {
  const fields = c.variables
    .filter((v) => !v.sensitive)
    .map((v) => [v.name, v.value])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const endpoint = fields.find(([name]) => name === "ENDPOINT")?.[1]
  // Keep the original device ID, pending writes and history for existing connections.
  if (
    endpoint &&
    publicServiceUrl(endpoint) &&
    !connectionDirective(c.script)
  ) {
    const scope = fields.filter(([name]) => name !== "ENDPOINT")
    return scope.length
      ? "device-vars:" + JSON.stringify([endpoint, scope])
      : "device:" + endpoint
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(
      JSON.stringify([c.script.replace(/\r\n?/g, "\n"), fields])
    )
  )
  return (
    "device-script:" +
    Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0")
    ).join("")
  )
}

export type SettingsFileKind = "config" | "variables"
export const maxSettingsFileBytes = 1024 * 1024

export function exportSettings(
  c: SyncConfig,
  kind: SettingsFileKind,
  includeSensitive: boolean
): string {
  validateSettings(c)
  const text = JSON.stringify(
    {
      format: "quicknav-sync",
      version: 1,
      kind,
      ...(kind === "config" ? { script: c.script } : {}),
      variables: c.variables.map((v) => ({
        ...v,
        value: v.sensitive && !includeSensitive ? "" : v.value
      }))
    },
    null,
    2
  )
  if (new TextEncoder().encode(text).byteLength > maxSettingsFileBytes)
    throw Error("配置文件超过 1 MB。")
  return text
}

export function importSettings(text: string, current: SyncConfig): SyncConfig {
  if (new TextEncoder().encode(text).byteLength > maxSettingsFileBytes)
    throw Error("配置文件超过 1 MB。")
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw Error("文件不是有效的 JSON。")
  }
  if (
    data?.format !== "quicknav-sync" ||
    data.version !== 1 ||
    !["config", "variables"].includes(data.kind)
  )
    throw Error("请选择 QuickNav 导出的同步配置或变量文件。")
  const next = {
    enabled: false,
    variables: data.variables,
    script: data.kind === "config" ? data.script : current.script
  }
  validateSettings(next)
  const variables: SyncVariable[] = next.variables.map(
    ({ name, value, sensitive }: SyncVariable) => ({ name, value, sensitive })
  )
  return { ...next, variables }
}

export function validateSettings(c: SyncConfig) {
  if (
    typeof c.enabled !== "boolean" ||
    typeof c.script !== "string" ||
    c.script.length > 256000
  )
    throw Error("脚本须为 256 KB 以内的文本。")
  if (!Array.isArray(c.variables)) throw Error("变量须为列表。")
  const names = new Set<string>()
  for (const v of c.variables) {
    if (
      !v ||
      typeof v.name !== "string" ||
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(v.name) ||
      ["__proto__", "prototype", "constructor"].includes(v.name)
    )
      throw Error("变量名请使用字母、数字和下划线，且不能以数字开头。")
    if (names.has(v.name)) throw Error("变量名重复：" + v.name)
    if (typeof v.value !== "string" || typeof v.sensitive !== "boolean")
      throw Error("变量值或敏感标记无效。")
    names.add(v.name)
  }
}

export function redactAdapterError(message: string, c: SyncConfig): string {
  const secrets = c.variables
    .filter((v) => v.sensitive && v.value)
    .map((v) => v.value)
    .sort((a, b) => b.length - a.length)
  for (const secret of secrets) message = message.split(secret).join("•••")
  return message.slice(0, 240)
}
