import { useEffect, useRef, useState } from "react"

import { BookmarkForm } from "./launcher/bookmark-form"
import { Icon, SymbolMark } from "./launcher/icon"
import { Memo } from "./launcher/memo"
import { SiteIcon } from "./launcher/site-icon"
import { useWallpaper } from "./launcher/wallpaper"
import { getLauncherView, getNavHostname, isEditableElement } from "./nav-utils"
import { NavStorage, STORAGE_KEY } from "./storage"
import type { NavItem } from "./storage"

import "./style.css"

export default function IndexNewtab() {
  const [items, setItems] = useState<NavItem[] | null>(null)
  const [query, setQuery] = useState("")
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState("")
  const [failedWall, setFailedWall] = useState("")
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLElement>(null)
  const noticeTimer = useRef<number>()
  const wallpaper = useWallpaper()
  const view = getLauncherView(items || [], query)
  const searching = view.kind === "search"

  useEffect(() => {
    void chrome.runtime.sendMessage({topic:"quicknav.open"}).catch(() => {})
    document.title = "QuickNav · 新标签页"
    document.documentElement.lang = "zh-CN"
    let revision = 0
    async function load() {
      const read = ++revision
      const data = await NavStorage.getNavItems()
      if (read === revision) setItems(data)
    }
    const changed = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === "local" && changes[STORAGE_KEY]) void load()
    }
    chrome.storage.onChanged.addListener(changed)
    void load()
    function keydown(event: KeyboardEvent) {
      if (dialog.current?.open || event.isComposing) return
      if (
        event.key === "Escape" &&
        (!isEditableElement(event.target) || event.target === search.current)
      ) {
        setQuery("")
        search.current?.blur()
      } else if (
        !isEditableElement(event.target) &&
        (event.key === "/" ||
          ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k"))
      ) {
        event.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener("keydown", keydown)
    return () => {
      revision++
      chrome.storage.onChanged.removeListener(changed)
      window.removeEventListener("keydown", keydown)
      clearTimeout(noticeTimer.current)
    }
  }, [])
  useEffect(() => {
    if (editing && !dialog.current?.open) dialog.current?.showModal()
  }, [editing])

  function announce(message: string) {
    clearTimeout(noticeTimer.current)
    setNotice(message)
    noticeTimer.current = window.setTimeout(() => setNotice(""), 2600)
  }
  function siteLink(item: NavItem) {
    const navigable = /^(https?|ftp|file|chrome|chrome-extension):/i.test(
      item.url
    )
    function record(e: React.MouseEvent<HTMLAnchorElement>) {
      if (!navigable) {
        e.preventDefault()
        announce("这个网址无法直接打开。")
        return
      }
      NavStorage.incrementClicks(item.id).catch(() =>
        announce("未能记录此次访问。")
      )
    }
    return {
      href: navigable ? item.url : undefined,
      target: "_blank",
      rel: "noopener noreferrer",
      onClick: record,
      onAuxClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
        if (e.button === 1) record(e)
      }
    }
  }
  function bookmark() {
    setEditing(true)
  }

  return (
    <div id="qn-launcher" data-theme="quicknav">
      <div
        className="qn-scene"
        data-searching={searching}>
        {wallpaper.wall.url && wallpaper.wall.url !== failedWall && (
          <img
            className="qn-wall-image"
            src={wallpaper.wall.url}
            alt=""
            onError={() => setFailedWall(wallpaper.wall.url)}
          />
        )}
        <header className="qn-bar">
          <h1 className="qn-brand">
            <SymbolMark />
            <span>QuickNav</span>
          </h1>
          <label className="qn-search">
            <Icon name="search" />
            <input
              id="qn-query"
              ref={search}
              type="search"
              autoComplete="off"
              aria-label="搜索全部收藏"
              placeholder="搜索收藏的网站"
              title="按名称、域名、#标签或 @分类搜索"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  searching
                )
                  results.current
                    ?.querySelector<HTMLAnchorElement>("a")
                    ?.click()
              }}
            />
            <kbd aria-hidden="true">/</kbd>
          </label>
          <button id="qn-collect" className="qn-chip" onClick={bookmark}>
            <Icon name="bookmark" />
            收藏网页
          </button>
        </header>
        <main className="qn-body">
          <div className="qn-launch">
            <section
              className="qn-board"
              aria-labelledby="qn-heading"
              ref={results}>
              <div className="qn-group-heading">
                <h2 id="qn-heading">
                  {searching
                    ? "搜索结果"
                    : view.kind === "pinned"
                      ? "置顶网站"
                      : "最近访问"}
                </h2>
                {items && <span id="qn-count">{view.items.length}</span>}
              </div>
              {!items ? (
                <div className="qn-empty">正在读取收藏…</div>
              ) : !view.items.length ? (
                <div className="qn-empty">
                  <strong>
                    {searching
                      ? "没有找到匹配的收藏"
                      : "还没有置顶或最近访问的网站"}
                  </strong>
                  <p>
                    {searching
                      ? "试试其他关键词、#标签或 @分类。"
                      : "搜索已有收藏，或收藏一个网页并置顶到首屏。"}
                  </p>
                  {!searching && (
                    <button
                      className="qn-pin"
                      onClick={() => {
                        setQuery("@")
                        search.current?.focus()
                      }}>
                      浏览全部收藏
                    </button>
                  )}
                </div>
              ) : searching ? (
                <div className="qn-list">
                  {view.items.map((item) => (
                    <div className="qn-row" key={item.id}>
                      <a className="qn-result" {...siteLink(item)}>
                        <SiteIcon item={item} />
                        <span className="qn-result-text">
                          <strong>{item.title}</strong>
                          <small>
                            {getNavHostname(item.url)} · {item.category}
                          </small>
                        </span>
                      </a>
                      <button
                        className="qn-close"
                        title="复制链接"
                        aria-label={"复制链接 " + item.title}
                        onClick={() =>
                          navigator.clipboard.writeText(item.url).then(
                            () => announce("链接已复制。"),
                            () => announce("复制失败，请重试。")
                          )
                        }>
                        <Icon name="copy" />
                      </button>
                      <button
                        className="qn-pin"
                        aria-pressed={!!item.pinned}
                        aria-label={
                          (item.pinned ? "取消置顶 " : "置顶 ") + item.title
                        }
                        onClick={() =>
                          NavStorage.togglePinned(item.id).catch(() =>
                            announce("置顶更改未保存。")
                          )
                        }>
                        {item.pinned ? "已置顶" : "置顶"}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="qn-grid">
                  {view.items.map((item) => (
                    <a
                      className="qn-tile"
                      key={item.id}
                      {...siteLink(item)}
                      title={item.title + " · " + getNavHostname(item.url)}>
                      <SiteIcon item={item} />
                      <span className="qn-name">{item.title}</span>
                    </a>
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>
        <footer className="qn-foot">
          <Memo />
          <div className="qn-tools">
            <button
              className="qn-wall-control qn-settings"
              aria-label="管理导航"
              title="管理导航"
              onClick={() => chrome.runtime.openOptionsPage()}>
              <Icon name="settings" />
            </button>
            <button
              id="qn-wall"
              className="qn-wall-control"
              aria-label="切换壁纸"
              title={wallpaper.canSwitch ? "切换壁纸" : "当前只有一张壁纸"}
              disabled={!wallpaper.canSwitch}
              onClick={wallpaper.next}>
              <Icon name="images" />
              <span>
                {wallpaper.wall.url && failedWall === wallpaper.wall.url
                  ? "湖畔晨光"
                  : wallpaper.wall.name}
              </span>
            </button>
          </div>
        </footer>
        <div id="qn-notice" role="status">
          {notice}
        </div>
        <dialog
          className="qn-dialog"
          ref={dialog}
          aria-labelledby="qn-save-title"
          onClose={() => setEditing(false)}
          onClick={(e) => {
            if (e.target === dialog.current) dialog.current?.close()
          }}>
          {editing && (
            <BookmarkForm
              onClose={() => dialog.current?.close()}
              onSaved={(item) => {
                dialog.current?.close()
                announce(item.pinned ? "已收藏并置顶到首屏。" : "已保存收藏。")
              }}
            />
          )}
        </dialog>
      </div>
    </div>
  )
}
