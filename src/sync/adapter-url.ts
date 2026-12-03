import type { SyncConfig } from "./settings-model"

export function publicServiceUrl(value: string): URL | undefined {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return
  }
  const loopback =
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(url.hostname)
  if (!url.username && !url.password && (url.protocol === "https:" || loopback))
    return url
}

export function connectionDirective(script: string) {
  return script.match(/^\s*\/\/\s*@connect[ \t]+(\S+)[ \t]*\r?$/m)?.[1]
}

export function resolveAdapterUrl(config: SyncConfig, path: string): URL {
  const candidates = config.variables.flatMap(({ name, value, sensitive }) => {
    const url = sensitive ? undefined : publicServiceUrl(value)
    return url ? [{ name, url }] : []
  })
  const spec = connectionDirective(config.script)
  let base: URL | undefined
  if (spec?.startsWith("$")) {
    base = candidates.find(({ name }) => name === spec.slice(1))?.url
    if (!base)
      throw Error(
        "请在普通变量 " + spec.slice(1) + " 中填写 HTTPS 或本机回环 URL。"
      )
  } else if (spec) {
    base = publicServiceUrl(spec)
  } else {
    base = candidates.find(({ name }) => name === "ENDPOINT")?.url
    if (!base && candidates.length === 1) base = candidates[0].url
  }
  if (!base)
    throw Error(
      "请在脚本用 // @connect 指定服务 URL 或 $变量名，或添加一个公开的 URL 变量。"
    )
  const url = new URL(path, base)
  if (
    url.origin !== base.origin ||
    url.protocol !== base.protocol ||
    url.username ||
    url.password
  )
    throw Error("脚本请求必须与服务地址同源且不含凭据。")
  return url
}
