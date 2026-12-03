import type { SyncConfig } from "./config"

let opening: Promise<void> | undefined
export async function invoke(
  c: SyncConfig,
  method: "check" | "read" | "write",
  ...args: unknown[]
) {
  const url = chrome.runtime.getURL("tabs/adapter-host.html")
  if (
    !(
      await chrome.runtime.getContexts({
        contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
        documentUrls: [url]
      })
    ).length
  ) {
    opening ??= chrome.offscreen
      .createDocument({
        url,
        reasons: [chrome.offscreen.Reason.IFRAME_SCRIPTING],
        justification: "在隔离沙箱中运行用户选择的同步适配器。"
      })
      .finally(() => {
        opening = undefined
      })
    await opening
  }
  const reply = await chrome.runtime.sendMessage({
    topic: "quicknav.adapter",
    config: c,
    method,
    args
  })
  if (!reply || reply.error) throw Error(reply?.error || "同步脚本没有响应。")
  return reply.value
}
