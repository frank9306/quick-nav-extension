import { config, getValue, saveValues } from "./config"
import {
  applyLocal,
  defaultSnapshot,
  localSnapshot,
  withDataLock
} from "./local"
import {
  emptyDocument,
  joiningSnapshot,
  keyOf,
  mergeSnapshot,
  retention,
  validateRemote
} from "./model"
import type { Row, Snapshot, SyncDocument } from "./model"
import { connectionKey, redactAdapterError } from "./settings-model"
import { invoke } from "./transport"

type Intent = { seq: number; local: Snapshot; restore?: Row }
type Device = {
  id: string
  seq: number
  base: SyncDocument
  previouslySeen?: boolean
  intent?: Intent
  application?: SyncDocument
}
export const statusKey = "quicknav-sync-status"

export async function synchronize(selection?: { at: number; key: string }) {
  return navigator.locks.request("quicknav-sync-run", async () => {
    const c = await config()
    if (!c.enabled) return
    const namespace = await connectionKey(c)
    const device: Device = (await getValue(namespace)) || {
      id: crypto.randomUUID(),
      seq: 0,
      base: emptyDocument()
    }
    const persist = () => saveValues({ [namespace]: device })
    async function finish() {
      const document = device.application!
      await withDataLock(async () => {
        await applyLocal({
          knownDeleted: device.base.deleted,
          observed: device.intent!.local,
          target: document
        })
        device.base = document
        device.seq = device.intent!.seq
        delete device.intent
        delete device.application
        await persist()
      })
    }
    try {
      if (device.application) await finish()
      let restore: Row | undefined
      if (selection) {
        const entry = device.base.history.find(
          (h) => h.at === selection.at && h.at > Date.now() - retention
        )
        restore = entry?.changes[selection.key] || undefined
        if (!restore || keyOf(restore) !== selection.key)
          throw Error("该历史版本已过期，请刷新。")
      }
      // A pending write must be acknowledged before accepting a new restore request.
      if (restore && device.intent)
        throw Error("请先完成上次同步，再恢复条目。")
      device.intent ??= {
        seq: device.seq + 1,
        local: await withDataLock(localSnapshot),
        restore
      }
      await persist()
      for (let attempt = 0; attempt < 8; attempt++) {
        const response = await invoke(c, "read")
        const remote = validateRemote(
          response,
          device.base,
          !!device.previouslySeen ||
            Object.keys(device.base.acknowledgements).length > 0
        )
        let target = remote
        if ((remote.acknowledgements[device.id] || 0) < device.intent.seq) {
          const local =
            device.seq === 0 && response.revision !== null
              ? joiningSnapshot(device.intent.local, defaultSnapshot())
              : device.intent.local
          target = mergeSnapshot(
            remote,
            device.base,
            local,
            Date.now(),
            device.intent.restore
          )
          if (JSON.stringify(target) !== JSON.stringify(remote)) {
            target.acknowledgements = {
              ...remote.acknowledgements,
              [device.id]: device.intent.seq
            }
            const committed = await invoke(
              c,
              "write",
              target,
              response.revision,
              remote
            )
            if (committed === false) {
              const delay =
                Math.min(200 * 2 ** attempt, 3000) + Math.random() * 120
              await new Promise((done) => setTimeout(done, delay))
              continue
            }
            if (committed !== true) throw Error("写入接口未确认保存。")
          }
        }
        device.previouslySeen =
          response.revision !== null ||
          (target !== remote && !!target.acknowledgements[device.id])
        device.application = target
        await persist()
        await finish()
        await chrome.storage.local.set({
          [statusKey]: { ok: true, at: Date.now() }
        })
        return
      }
      throw Error("其他设备正在更新，稍后会重试。")
    } catch (error) {
      // Surface useful diagnostics without retaining an adapter's credentials.
      const raw = error instanceof Error ? error.message : "同步失败。"
      const message = redactAdapterError(raw, c)
      await chrome.storage.local.set({
        [statusKey]: { ok: false, at: Date.now(), message }
      })
      throw Error(message)
    }
  })
}
export async function history() {
  const c = await config()
  const state = await getValue<Device>(await connectionKey(c))
  return (state?.base.history || [])
    .filter((h) => h.at > Date.now() - retention)
    .reverse()
}
