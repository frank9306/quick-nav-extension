import { STORAGE_KEY } from "../storage"
import { config, saveValues } from "./config"
import { history, synchronize } from "./engine"
import { project, sameRow } from "./model"
import { readSettings, validateSettings } from "./settings-model"
import { invoke } from "./transport"

const alarmName = "quicknav-sync-poll"
let debounce: ReturnType<typeof setTimeout>
let running: Promise<void> | undefined
let again = false
function backgroundSync() {
  if (running) {
    again = true
    return running
  }
  running = synchronize().finally(() => {
    running = undefined
    if (again) {
      again = false
      schedule()
    }
  })
  return running
}
function schedule() {
  clearTimeout(debounce)
  debounce = setTimeout(() => {
    void backgroundSync().catch(() => {})
  }, 700)
}
async function alarms() {
  if ((await config()).enabled) {
    if (!(await chrome.alarms.get(alarmName)))
      await chrome.alarms.create(alarmName, { periodInMinutes: 0.5 })
  } else await chrome.alarms.clear(alarmName)
}
chrome.runtime.onStartup.addListener(() => {
  void alarms()
  schedule()
})
chrome.runtime.onInstalled.addListener(() => {
  void alarms()
})
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === alarmName) void backgroundSync().catch(() => {})
})
chrome.storage.onChanged.addListener((changes, area) => {
  const change = changes[STORAGE_KEY]
  if (area !== "local" || !change) return
  const prev = project(change.oldValue || [], []),
    next = project(change.newValue || [], [])
  if (
    Object.keys(prev).length !== Object.keys(next).length ||
    Object.keys(next).some((k) => !sameRow(prev[k], next[k]))
  )
    schedule()
})
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (
    sender.id !== chrome.runtime.id ||
    !sender.url?.startsWith(chrome.runtime.getURL("")) ||
    !msg.topic?.startsWith("quicknav.") ||
    msg.topic === "quicknav.adapter"
  )
    return
  async function handle() {
    if (msg.topic === "quicknav.open") {
      void backgroundSync().catch(() => {})
      return
    }
    if (msg.topic === "quicknav.changed") {
      schedule()
      return
    }
    if (sender.url?.split(/[?#]/)[0] !== chrome.runtime.getURL("options.html"))
      throw Error("请在设置页执行此操作。")
    switch (msg.topic) {
      case "quicknav.config":
        return config()
      case "quicknav.save": {
        const c = readSettings(msg.config)
        validateSettings(c)
        if (c.enabled) await invoke(c, "check")
        await navigator.locks.request("quicknav-sync-run", () =>
          saveValues({ config: c })
        )
        await alarms()
        schedule()
        return
      }
      case "quicknav.history":
        return history()
      case "quicknav.now":
        return synchronize()
      case "quicknav.restore":
        return synchronize({ at: msg.at, key: msg.key })
      default:
        throw Error("未知同步操作。")
    }
  }
  handle().then(
    (value) => reply({ value }),
    (err) => reply({ error: err.message })
  )
  return true
})
