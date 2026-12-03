import { useEffect, useState } from "react"

import { wallpaperChoices } from "../launcher/wallpapers"
import { BACKGROUND_SETTINGS_KEY, NavStorage } from "../storage"
import type { BackgroundSettings } from "../storage"

export function Wallpapers() {
  const [settings, set] = useState<BackgroundSettings>({
      urls: [],
      interval: 30000
    }),
    [url, input] = useState(""),
    [index, select] = useState(0),
    [message, report] = useState("")
  useEffect(() => {
    let live = true
    const load = () =>
      NavStorage.getBackgroundSettings().then((s) => {
        if (live) set(s)
      })
    void load()
    const changed = (c: Record<string, unknown>, area: string) => {
      if (area === "local" && c[BACKGROUND_SETTINGS_KEY]) void load()
    }
    chrome.storage.onChanged.addListener(changed)
    return () => {
      live = false
      chrome.storage.onChanged.removeListener(changed)
    }
  }, [])
  async function save(change: (s: BackgroundSettings) => BackgroundSettings) {
    try {
      await navigator.locks.request(BACKGROUND_SETTINGS_KEY, async () => {
        const next = change(await NavStorage.getBackgroundSettings())
        await NavStorage.setBackgroundSettings(next)
        set(next)
      })
      report("壁纸设置已保存。")
    } catch {
      report("保存失败，请检查图片大小和剩余空间。")
    }
  }
  function add() {
    try {
      const link = new URL(url.trim())
      if (!["https:", "http:"].includes(link.protocol)) throw Error()
      void save((s) => ({ ...s, urls: [...s.urls, link.href] }))
      input("")
    } catch {
      report("请输入有效的图片网址。")
    }
  }
  async function upload(files: File[]) {
    try {
      const urls = await Promise.all(
        files.map(
          (f) =>
            new Promise<string>((res, rej) => {
              if (!f.type.startsWith("image/")) {
                rej()
                return
              }
              const r = new FileReader()
              r.onload = () => res(String(r.result))
              r.onerror = rej
              r.readAsDataURL(f)
            })
        )
      )
      if (urls.length) await save((s) => ({ ...s, urls: [...s.urls, ...urls] }))
    } catch {
      report("请选择可读取的图片文件。")
    }
  }
  const choices = wallpaperChoices(settings.urls)
  const pos = index < choices.length ? index : 0
  const current = choices[pos]
  return (
    <section>
      <header className="panel-head">
        <div>
          <p className="eyebrow">新标签页外观</p>
          <h1>壁纸设置</h1>
        </div>
      </header>
      <div className="wall-layout">
        <div>
          <div className="preview">
            {current && (
              <img
                key={current.url}
                src={current.url}
                alt="所选壁纸预览"
                onError={() => report("当前图片无法预览，请检查链接。")}
              />
            )}
            <span>
              {settings.urls.length
                ? current.name
                : "内置壁纸 · " + current.name}
            </span>
          </div>
          {choices.length > 0 && (
            <div className="thumbnails">
              {choices.map((wall, i) => (
                <button
                  key={i}
                  aria-pressed={pos === i}
                  aria-label={"预览" + wall.name}
                  onClick={() => select(i)}>
                  <img src={wall.url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="sheet">
          <h2>壁纸来源</h2>
          <label>
            网络图片
            <input
              type="url"
              value={url}
              onChange={(e) => input(e.target.value)}
              placeholder="https://…"
            />
          </label>
          <button onClick={add} disabled={!url.trim()}>
            添加链接
          </button>
          <label className="file-button">
            上传本地图片
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => {
                void upload(Array.from(e.target.files || []))
                e.target.value = ""
              }}
            />
          </label>
          <label>
            轮播间隔（秒）
            <input
              type="number"
              min={5}
              key={settings.interval}
              defaultValue={settings.interval / 1000}
              onBlur={(e) => {
                const n = e.currentTarget.valueAsNumber
                if (Number.isFinite(n) && n >= 5)
                  void save((s) => ({ ...s, interval: n * 1000 }))
                else {
                  e.currentTarget.value = String(settings.interval / 1000)
                  report("轮播间隔至少为 5 秒。")
                }
              }}
            />
          </label>
          {settings.urls.length > 0 && (
            <button
              className="danger"
              onClick={() =>
                void save((s) => ({
                  ...s,
                  urls: s.urls.filter((_, i) => i !== pos)
                }))
              }>
              移除当前壁纸
            </button>
          )}
        </div>
      </div>
      <p role="status">{message}</p>
    </section>
  )
}
