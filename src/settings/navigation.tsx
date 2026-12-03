import { useEffect, useRef, useState } from "react"

import { BookmarkForm } from "../launcher/bookmark-form"
import { Icon } from "../launcher/icon"
import { SiteIcon } from "../launcher/site-icon"
import {
  ALL_CATEGORY_NAME,
  bulkAddTags,
  bulkRemoveTags,
  bulkUpdateCategory,
  filterNavItems,
  getNavHostname
} from "../nav-utils"
import { NavStorage, STORAGE_KEY } from "../storage"
import type { NavItem } from "../storage"

function ordered(rows: NavItem[]) {
  return [...rows].sort(
    (a, b) =>
      Number(!!b.pinned) - Number(!!a.pinned) ||
      (a.order ?? Number.MAX_SAFE_INTEGER) -
        (b.order ?? Number.MAX_SAFE_INTEGER)
  )
}
export function Navigation() {
  const [rows, setRows] = useState<NavItem[]>([]),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState("")
  const [selected, select] = useState<string[]>([]),
    [message, report] = useState("")
  const [op, setOp] = useState("category"),
    [value, setValue] = useState("")
  const [editor, setEditor] = useState<NavItem | "add" | null>(null)
  const [prefill, setPrefill] = useState<{
    url: string
    title: string
    description: string
  }>()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    let revision = 0
    async function load() {
      const read = ++revision
      try {
        const list = (await NavStorage.readSyncItems()).filter(
          (x) => !x.deletedAt
        )
        if (read === revision) {
          setRows(list)
          select((ids) => ids.filter((id) => list.some((x) => x.id === id)))
        }
      } catch {
        report("无法读取导航。")
      }
    }
    const changes = (
      c: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === "local" && c[STORAGE_KEY]) void load()
    }
    chrome.storage.onChanged.addListener(changes)
    void load()
    const params = new URLSearchParams(location.search)
    if (params.get("action") === "add" && params.get("url")) {
      setPrefill({
        url: params.get("url")!,
        title: params.get("title") || "",
        description: params.get("description") || ""
      })
      setEditor("add")
      history.replaceState(null, "", location.pathname + location.hash)
    }
    return () => {
      revision++
      chrome.storage.onChanged.removeListener(changes)
    }
  }, [])
  useEffect(() => {
    if (editor && !dialog.current?.open) dialog.current?.showModal()
  }, [editor])
  const list = ordered(rows),
    matches = new Set(
      filterNavItems(rows, ALL_CATEGORY_NAME, query).map((x) => x.id)
    )
  const visible = list.filter(
    (x) => matches.has(x.id) && (!category || x.category === category)
  )
  const categories = [...new Set(rows.map((x) => x.category))].sort()
  function run(task: Promise<unknown>, success: string) {
    task.then(
      () => report(success),
      () => report("保存失败，请重试。")
    )
  }
  function remove(ids: string[]) {
    if (!ids.length || !confirm("删除选中的 " + ids.length + " 个网站？"))
      return
    run(
      NavStorage.changeNavigation((items) =>
        items.filter((i) => !ids.includes(i.id))
      ),
      "已删除网站。"
    )
  }
  function move(id: string, direction: number) {
    run(
      NavStorage.changeNavigation((items) => {
        const all = ordered(items)
        const at = all.findIndex((i) => i.id === id),
          next = at + direction
        if (!all[next] || !!all[next].pinned !== !!all[at].pinned) return items
        ;[all[at], all[next]] = [all[next], all[at]]
        return all.map((item, order) => ({ ...item, order }))
      }),
      "顺序已保存。"
    )
  }
  function apply() {
    if (!value.trim() || !selected.length) return
    const tags = value.split(/[,，]/)
    run(
      NavStorage.changeNavigation((items) =>
        op === "category"
          ? bulkUpdateCategory(items, selected, value)
          : op === "addTags"
            ? bulkAddTags(items, selected, tags)
            : bulkRemoveTags(items, selected, tags)
      ),
      "批量修改已保存。"
    )
  }
  return (
    <section>
      <header className="panel-head">
        <div>
          <p className="eyebrow">收藏管理</p>
          <h1>
            导航列表 <small>{rows.length}</small>
          </h1>
        </div>
        <button
          className="primary"
          onClick={() => {
            setPrefill(undefined)
            setEditor("add")
          }}>
          ＋ 新增网站
        </button>
      </header>
      <div className="toolbar">
        <label className="search">
          <Icon name="search" />
          <input
            type="search"
            aria-label="搜索导航"
            placeholder="搜索网站、域名或标签"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="筛选分类"
          value={category}
          onChange={(e) => setCategory(e.target.value)}>
          <option value="">所有分类</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {selected.length > 0 && (
        <div className="bulk">
          <strong>已选 {selected.length} 项</strong>
          <select
            aria-label="批量操作"
            value={op}
            onChange={(e) => setOp(e.target.value)}>
            <option value="category">修改分类</option>
            <option value="addTags">添加标签</option>
            <option value="removeTags">移除标签</option>
          </select>
          <input
            aria-label="批量修改内容"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={op === "category" ? "分类名称" : "标签用逗号分隔"}
          />
          <button disabled={!value.trim()} onClick={apply}>
            应用
          </button>
          <button className="danger" onClick={() => remove(selected)}>
            批量删除
          </button>
          <button onClick={() => select([])}>取消选择</button>
        </div>
      )}
      <div className="collection">
        <div className="list-head">
          <label>
            <input
              type="checkbox"
              aria-label="全选当前结果"
              checked={
                !!visible.length &&
                visible.every((i) => selected.includes(i.id))
              }
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...new Set([...selected, ...visible.map((i) => i.id)])]
                    : selected.filter((id) => !visible.some((i) => i.id === id))
                )
              }
            />{" "}
            网站
          </label>
          <span>分类与标签</span>
        </div>
        {visible.map((item) => {
          const at = list.indexOf(item)
          return (
            <div className="site-row" key={item.id}>
              <input
                type="checkbox"
                aria-label={"选择 " + item.title}
                checked={selected.includes(item.id)}
                onChange={(e) =>
                  select((ids) =>
                    e.target.checked
                      ? [...ids, item.id]
                      : ids.filter((id) => id !== item.id)
                  )
                }
              />
              <SiteIcon item={item} />
              <div className="site-title">
                <a
                  href={/^(https?|ftp):/i.test(item.url) ? item.url : undefined}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => void NavStorage.incrementClicks(item.id)}>
                  {item.title}
                </a>
                <small>{getNavHostname(item.url)}</small>
              </div>
              <div className="metadata">
                <span>{item.category}</span>
                <small>{item.tags.join(" · ")}</small>
              </div>
              <button
                className="pin"
                aria-pressed={!!item.pinned}
                aria-label={(item.pinned ? "取消置顶 " : "置顶 ") + item.title}
                onClick={() =>
                  run(NavStorage.togglePinned(item.id), "置顶状态已保存。")
                }>
                {item.pinned ? "已置顶" : "置顶"}
              </button>
              <button
                onClick={() => setEditor(item)}
                aria-label={"编辑 " + item.title}>
                编辑
              </button>
              <details className="row-menu">
                <summary aria-label={"更多操作 " + item.title}>•••</summary>
                <div>
                  <button
                    disabled={
                      !list[at - 1] || !!list[at - 1].pinned !== !!item.pinned
                    }
                    onClick={() => move(item.id, -1)}>
                    上移
                  </button>
                  <button
                    disabled={
                      !list[at + 1] || !!list[at + 1].pinned !== !!item.pinned
                    }
                    onClick={() => move(item.id, 1)}>
                    下移
                  </button>
                  <button className="danger" onClick={() => remove([item.id])}>
                    删除
                  </button>
                </div>
              </details>
            </div>
          )
        })}
        {!visible.length && (
          <p className="empty">
            {rows.length
              ? "没有匹配的网站。"
              : "暂无收藏，点击「新增网站」添加第一条导航。"}
          </p>
        )}
      </div>
      <p role="status">{message}</p>
      <dialog
        ref={dialog}
        aria-labelledby="qn-save-title"
        onClose={() => setEditor(null)}>
        {editor && (
          <BookmarkForm
            initialItem={editor === "add" ? undefined : editor}
            initialUrl={prefill}
            onClose={() => dialog.current?.close()}
            onSaved={() => {
              dialog.current?.close()
              report("网站已保存。")
            }}
          />
        )}
      </dialog>
    </section>
  )
}
