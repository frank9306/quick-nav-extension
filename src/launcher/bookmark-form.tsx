import { useEffect, useRef, useState } from "react"
import type { FormEvent } from "react"

import { MessageUtils } from "../message-utils"
import { DuplicateNavItemError, NavStorage } from "../storage"
import type { NavItem } from "../storage"
import { Icon, SymbolMark } from "./icon"

const blank = {
  title: "",
  url: "",
  category: "工具",
  tags: "",
  description: ""
}
type Draft = typeof blank

async function prefill(apply: (values: Partial<Draft>) => void) {
  const { pendingAdd } = await chrome.storage.local.get("pendingAdd")
  let source: Pick<Draft, "url" | "title" | "description">
  if (pendingAdd) {
    await chrome.storage.local.remove("pendingAdd")
    source = {
      title: pendingAdd.title || "",
      url: pendingAdd.url || "",
      description: pendingAdd.description || ""
    }
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.url || !/^https?:\/\//i.test(tab.url)) return
    source = { url: tab.url, title: tab.title || "", description: "" }
    apply(source)
    if (tab.id !== undefined)
      source.description =
        (await MessageUtils.getPageInfo(tab.id))?.description || ""
  }
  apply({
    ...source,
    category: NavStorage.suggestCategory(source.url, source.title),
    tags: NavStorage.suggestTags(
      source.url,
      source.title,
      source.description
    ).join(", ")
  })
}

export function BookmarkForm({
  activePage = false,
  initialItem,
  initialUrl,
  onClose,
  onSaved
}: {
  activePage?: boolean
  initialItem?: NavItem
  initialUrl?: { url: string; title: string; description: string }
  onClose: () => void
  onSaved: (item: NavItem) => void
}) {
  const [draft, setDraft] = useState<Draft>(() =>
    initialItem
      ? {
          title: initialItem.title,
          url: initialItem.url,
          category: initialItem.category,
          tags: initialItem.tags.join(", "),
          description: initialItem.description
        }
      : { ...blank, ...initialUrl }
  )
  const [pinned, setPinned] = useState(!!initialItem?.pinned)
  const [categories, setCategories] = useState<string[]>([])
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const touched = useRef(new Set<keyof Draft>())

  useEffect(() => {
    let live = true
    NavStorage.getCategories().then((items) => {
      if (live) setCategories(items)
    })
    if (activePage)
      prefill((values) => {
        if (!live) return
        setDraft((current) => ({
          ...current,
          ...Object.fromEntries(
            Object.entries(values).filter(
              ([key]) => !touched.current.has(key as keyof Draft)
            )
          )
        }))
      }).catch(() => {
        if (live) setError("未能读取当前网页，可手动填写网址。")
      })
    return () => {
      live = false
    }
  }, [activePage])

  function field(name: keyof Draft) {
    return {
      name,
      value: draft[name],
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
      ) => {
        const value = e.currentTarget.value
        touched.current.add(name)
        setDraft((current) => ({ ...current, [name]: value }))
        setError("")
      }
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (busy.current) return
    const title = draft.title.trim(),
      url = draft.url.trim(),
      category = draft.category.trim()
    if (!title || !category) {
      setError("请填写标题和分类。")
      return
    }
    try {
      if (!["http:", "https:"].includes(new URL(url).protocol))
        throw new Error()
    } catch {
      setError("请输入以 https:// 或 http:// 开头的完整网址。")
      return
    }
    busy.current = true
    setSaving(true)
    setError("")
    try {
      const tags = [
        ...new Set(
          draft.tags
            .split(/[,，]/)
            .map((tag) => tag.trim())
            .filter(Boolean)
        )
      ]
      const fields = {
        title,
        url,
        category,
        tags,
        description: draft.description.trim(),
        pinned
      }
      const saved = initialItem
        ? await NavStorage.updateNavItem(initialItem.id, fields)
        : await NavStorage.addNavItem(fields)
      if (!saved) {
        setError("该网站已被删除。")
        return
      }
      onSaved(saved)
    } catch (cause) {
      setError(
        cause instanceof DuplicateNavItemError
          ? "已经收藏过「" + cause.existingItem.title + "」。"
          : "收藏未保存，请检查存储空间后重试。"
      )
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return (
    <section className="qn-card qn-editor">
      <div className="qn-minihead">
        <div className="qn-dialog-title">
          <SymbolMark />
          <h2 id="qn-save-title">{initialItem ? "编辑网站" : "收藏网页"}</h2>
        </div>
        <button
          className="qn-close"
          type="button"
          aria-label="关闭收藏弹窗"
          onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <form onSubmit={save}>
        <label className="qn-field">
          标题
          <input
            {...field("title")}
            required
            autoFocus
            autoComplete="off"
            placeholder="网站标题"
          />
        </label>
        <label className="qn-field">
          网址
          <input
            {...field("url")}
            required
            type="url"
            placeholder="https://example.com"
          />
        </label>
        <div className="qn-fieldpair">
          <label className="qn-field">
            分类
            <input {...field("category")} required list="qn-categories" />
            <datalist id="qn-categories">
              {[
                ...new Set(["工具", "学习", "娱乐", "工作", ...categories])
              ].map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
          </label>
          <label className="qn-field">
            标签
            <input {...field("tags")} placeholder="用逗号分隔" />
          </label>
        </div>
        <label className="qn-field">
          描述
          <textarea
            {...field("description")}
            rows={2}
            placeholder="写下收藏它的原因"
          />
        </label>
        <label className="qn-check">
          <span>置顶到首屏</span>
          <input
            type="checkbox"
            name="pinned"
            checked={pinned}
            onChange={(e) => setPinned(e.target.checked)}
          />
        </label>
        {error && (
          <p className="qn-error" role="alert">
            {error}
          </p>
        )}
        <button className="qn-action qn-wide" type="submit" disabled={saving}>
          <Icon name="save" />
          {saving ? "保存中…" : "保存收藏"}
        </button>
      </form>
    </section>
  )
}
