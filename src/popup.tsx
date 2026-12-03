import { useEffect, useState } from "react"

import { BookmarkForm } from "./launcher/bookmark-form"
import { getStorageUsage } from "./storage"

import "./style.css"

export default function IndexPopup() {
  const [saved, setSaved] = useState("")
  const [usage, setUsage] = useState<number>()
  useEffect(() => {
    document.title = "收藏网页 · QuickNav"
    document.documentElement.lang = "zh-CN"
    getStorageUsage().then((info) => setUsage(info.percent))
  }, [])
  return (
    <main id="qn-launcher" data-theme="quicknav" className="qn-popup">
      {saved ? (
        <section className="qn-card">
          <h2>已收藏</h2>
          <p role="status">{saved}</p>
        </section>
      ) : (
        <BookmarkForm
          activePage
          onClose={() => window.close()}
          onSaved={(item) =>
            setSaved(
              "「" +
                item.title +
                "」" +
                (item.pinned ? "已置顶到首屏。" : "已加入收藏。")
            )
          }
        />
      )}
      <footer className="qn-popup-foot">
        {usage !== undefined && (
          <small>
            {usage > 90 ? "空间即将用尽 · " : ""}已用空间 {usage}%
          </small>
        )}
        <button
          type="button"
          onClick={() =>
            chrome.tabs.create({ url: chrome.runtime.getURL("newtab.html") })
          }>
          打开导航页 ↗
        </button>
      </footer>
    </main>
  )
}
