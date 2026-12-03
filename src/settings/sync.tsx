import { useEffect, useState } from "react"

import { initialConfig } from "../sync/config"
import type { SyncConfig } from "../sync/config"
import type { History } from "../sync/model"
import {
  exportSettings,
  importSettings,
  maxSettingsFileBytes
} from "../sync/settings-model"
import type { SettingsFileKind } from "../sync/settings-model"
import { SyncVariables } from "./sync-variables"

async function send(topic: string, fields: Record<string, unknown> = {}) {
  const result = await chrome.runtime.sendMessage({
    topic: "quicknav." + topic,
    ...fields
  })
  if (!result || result.error)
    throw Error(result?.error || "扩展后台没有响应。")
  return result.value
}
export function SyncSettings() {
  const [draft, setDraft] = useState<SyncConfig>(initialConfig),
    [saved, setSaved] = useState<SyncConfig>()
  const [history, setHistory] = useState<History[]>([]),
    [message, report] = useState(""),
    [busy, setBusy] = useState(false)
  const [last, setLast] = useState<{
    ok: boolean
    at: number
    message?: string
  }>()
  const [fileKind, setFileKind] = useState<SettingsFileKind>("config"),
    [includeSensitive, setIncludeSensitive] = useState(false)
  const dirty = !saved || JSON.stringify(saved) !== JSON.stringify(draft)
  async function loadHistory() {
    setHistory((await send("history")) || [])
  }
  useEffect(() => {
    let live = true
    send("config")
      .then((c) => {
        if (live) {
          setDraft(c)
          setSaved(c)
        }
      })
      .catch((e) => report(e.message))
    const refresh = () => {
      chrome.storage.local.get("quicknav-sync-status").then((v) => {
        if (live) setLast(v["quicknav-sync-status"])
      })
      if (live) void loadHistory().catch((e) => report(e.message))
    }
    const change = (c: Record<string, unknown>, area: string) => {
      if (area === "local" && c["quicknav-sync-status"]) refresh()
    }
    chrome.storage.onChanged.addListener(change)
    refresh()
    return () => {
      live = false
      chrome.storage.onChanged.removeListener(change)
    }
  }, [])
  function field<K extends keyof SyncConfig>(k: K, v: SyncConfig[K]) {
    setDraft((s) => ({ ...s, [k]: v }))
  }
  async function act(fn: () => Promise<unknown>, msg: string) {
    setBusy(true)
    report("")
    try {
      await fn()
      report(msg)
    } catch (e) {
      report(e instanceof Error ? e.message : "操作失败。")
    } finally {
      setBusy(false)
    }
  }
  function download(text: string, filename: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }
  async function readFile(file?: File) {
    if (!file) return
    if (file.size > maxSettingsFileBytes) {
      report("配置文件超过 1 MB。")
      return
    }
    try {
      const next = importSettings(await file.text(), draft)
      setDraft(next)
      setIncludeSensitive(false)
      report("已导入草稿。请核对变量，补齐需要的密钥，再启用并保存。")
    } catch (e) {
      report(e instanceof Error ? e.message : "配置文件读取失败。")
    }
  }
  async function importScript(f?: File) {
    if (!f) return
    if (f.size > 256000 || !f.name.toLowerCase().endsWith(".js")) {
      report("请选择 256 KB 以内的 .js 文件。")
      return
    }
    try {
      field("script", await f.text())
      report("已导入草稿，保存后生效。")
    } catch {
      report("脚本读取失败。")
    }
  }
  return (
    <section>
      <header className="panel-head">
        <div>
          <p className="eyebrow">多设备</p>
          <h1>同步设置</h1>
        </div>
        <button
          disabled={dirty || busy || !saved?.enabled}
          onClick={() => act(() => send("now"), "同步完成。")}>
          立即同步
        </button>
      </header>
      <div className="sync-layout">
        <form
          className="sheet"
          onSubmit={(e) => {
            e.preventDefault()
            void act(async () => {
              await send("save", { config: draft })
              setSaved(draft)
              await loadHistory()
            }, "设置已保存。")
          }}>
          <div className="between">
            <h2>同步连接</h2>
            <label className="inline">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => field("enabled", e.target.checked)}
              />
              启用同步
            </label>
          </div>
          <SyncVariables
            variables={draft.variables}
            onChange={(v) => field("variables", v)}
          />
          <div className="between">
            <h2>读写脚本</h2>
            <div className="actions">
              <label className="file-button">
                导入 .js
                <input
                  type="file"
                  accept=".js"
                  onChange={(e) => {
                    void importScript(e.target.files?.[0])
                    e.target.value = ""
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  download(
                    draft.script,
                    "quicknav-adapter.js",
                    "text/javascript;charset=utf-8"
                  )
                }>
                导出 .js
              </button>
            </div>
          </div>
          <textarea
            className="code"
            aria-label="同步脚本"
            spellCheck={false}
            value={draft.script}
            onChange={(e) => field("script", e.target.value)}
          />
          <small>
            脚本通过 read 和 write 读写同步数据。
          </small>
          <div className="config-transfer">
            <h2>配置文件</h2>
            <label>
              导出内容
              <select
                value={fileKind}
                onChange={(e) =>
                  setFileKind(e.target.value as SettingsFileKind)
                }>
                <option value="config">完整配置（变量和脚本）</option>
                <option value="variables">仅变量</option>
              </select>
            </label>
            <label className="inline">
              <input
                type="checkbox"
                checked={includeSensitive}
                onChange={(e) => setIncludeSensitive(e.target.checked)}
              />
              包含敏感值（明文）
            </label>
            <div className="actions">
              <label className="file-button">
                导入 JSON
                <input
                  type="file"
                  accept=".json,application/json"
                  aria-label="导入同步配置 JSON"
                  disabled={!saved || busy}
                  onChange={(e) => {
                    void readFile(e.target.files?.[0])
                    e.target.value = ""
                  }}
                />
              </label>
              <button
                type="button"
                disabled={!saved || busy}
                onClick={() => {
                  try {
                    download(
                      exportSettings(draft, fileKind, includeSensitive),
                      "quicknav-" + fileKind + ".json",
                      "application/json"
                    )
                    setIncludeSensitive(false)
                    report("配置文件已导出。")
                  } catch (e) {
                    report(e instanceof Error ? e.message : "导出失败。")
                  }
                }}>
                导出 JSON
              </button>
            </div>
          </div>
          <button className="primary" disabled={busy || !saved}>
            保存设置
          </button>
        </form>
        <aside>
          <div className="sheet">
            <h2>同步状态</h2>
            <strong>
              {saved?.enabled
                ? last?.ok
                  ? "已同步"
                  : last
                    ? "需要重试"
                    : "等待同步"
                : "同步已关闭"}
            </strong>
            {last && saved?.enabled && (
              <small>
                {new Date(last.at).toLocaleString()} {last.message}
              </small>
            )}
          </div>
          <div className="sheet history">
            <h2>同步历史</h2>
            <small>最近 30 天 · 选择单条记录恢复到所有设备</small>
            {history.flatMap((h) =>
              Object.entries(h.changes)
                .filter(([, r]) => r)
                .map(
                  ([key, row]) =>
                    row && (
                      <div className="past" key={h.at + ":" + key}>
                        <div>
                          <strong>
                            {row.kind === "nav" ? row.title : row.text}
                          </strong>
                          <small>
                            {row.kind === "memo" ? row.date + " · " : ""}
                            {new Date(h.at).toLocaleString()}
                          </small>
                        </div>
                        <button
                          disabled={busy || !saved?.enabled || dirty}
                          aria-label={
                            "恢复 " +
                            (row.kind === "nav" ? row.title : row.text)
                          }
                          onClick={() =>
                            act(
                              () => send("restore", { at: h.at, key }),
                              "已恢复所选记录。"
                            )
                          }>
                          恢复
                        </button>
                      </div>
                    )
                )
            )}
            {!history.some((h) => Object.values(h.changes).some(Boolean)) && (
              <p className="muted">暂无可恢复的版本。</p>
            )}
          </div>
        </aside>
      </div>
      <p role="status">{message}</p>
    </section>
  )
}
