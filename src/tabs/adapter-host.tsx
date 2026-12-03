import { resolveAdapterUrl } from "../sync/adapter-url"
import type { SyncConfig } from "../sync/config"
import { adapterContext } from "../sync/settings-model"

async function run(job: {
  config: SyncConfig
  method: string
  args: unknown[]
}) {
  const c = job.config
  const ctx = adapterContext(c)
  const frame = document.createElement("iframe")
  frame.src = chrome.runtime.getURL("sandboxes/adapter.html")
  const { port1, port2 } = new MessageChannel()
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout>
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error("同步脚本超时。")), 25000)
      frame.onload = () => {
        frame.contentWindow!.postMessage("quicknav-adapter", "*", [port2])
        port1.postMessage({
          script: c.script,
          ...ctx,
          method: job.method,
          args: job.args
        })
      }
      frame.onerror = () => reject(Error("无法加载脚本沙箱。"))
      port1.onmessage = async ({ data }) => {
        if (data.kind === "done") {
          if (data.error) reject(Error(String(data.error)))
          else resolve(data.value)
          return
        }
        if (data.kind === "hash") {
          const digest = await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(data.path)
          )
          port1.postMessage({
            kind: "response",
            id: data.id,
            value: Array.from(new Uint8Array(digest), (b) =>
              b.toString(16).padStart(2, "0")
            ).join("")
          })
          return
        }
        if (data.kind !== "request") return
        try {
          const url = resolveAdapterUrl(c, data.path)
          const { method = "GET", headers = {}, body } = data.options || {}
          const response = await fetch(url, {
            method,
            headers,
            body,
            signal: controller.signal,
            credentials: "omit",
            redirect: "error",
            cache: "no-store",
            referrerPolicy: "no-referrer"
          })
          port1.postMessage({
            kind: "response",
            id: data.id,
            value: {
              status: response.status,
              headers: Object.fromEntries(response.headers.entries()),
              text: await response.text()
            }
          })
        } catch (error) {
          port1.postMessage({
            kind: "response",
            id: data.id,
            error: error instanceof Error ? error.message : "网络请求失败"
          })
        }
      }
      document.body.append(frame)
    })
  } finally {
    clearTimeout(timer!)
    controller.abort()
    port1.postMessage({ kind: "stop" })
    port1.close()
    frame.remove()
  }
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (
    msg.topic !== "quicknav.adapter" ||
    sender.id !== chrome.runtime.id ||
    sender.tab ||
    sender.url !== chrome.runtime.getURL("static/background/index.js")
  )
    return
  run(msg).then(
    (value) => reply({ value }),
    (error) => reply({ error: error.message })
  )
  return true
})
export default function AdapterHost() {
  return null
}
