import { useEffect, useRef, useState } from "react"

import { MemoStorage } from "../memo-storage"
import type { MemoTask } from "../memo-storage"
import { NavStorage } from "../storage"
import { Icon } from "./icon"

function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-")
}

export function Memo() {
  const today = dateKey(new Date())
  const [day, setDay] = useState(today)
  const [open, setOpen] = useState(false)
  const [tasks, setTasks] = useState<MemoTask[]>([])
  const [count, setCount] = useState(0)
  const [text, setText] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [revision, refresh] = useState(0)
  const channel = useRef<BroadcastChannel>()
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let live = true
    NavStorage.getMemoUiSettings().then((settings) => {
      if (live) setOpen(!settings.collapsed)
    })
    const updates = new BroadcastChannel("quick-nav-memo")
    const sync = () => refresh((n) => n + 1)
    updates.onmessage = sync
    channel.current = updates
    window.addEventListener("focus", sync)
    const midnightCheck = window.setInterval(() => {
      if (dateKey(new Date()) !== today) {
        setDay((d) => (d === today ? dateKey(new Date()) : d))
        sync()
      }
    }, 60000)
    return () => {
      live = false
      updates.close()
      window.removeEventListener("focus", sync)
      clearInterval(midnightCheck)
    }
  }, [today])

  useEffect(() => {
    let live = true
    Promise.all([
      MemoStorage.getTasks(day),
      day === today ? Promise.resolve(null) : MemoStorage.getTasks(today)
    ])
      .then(([selected, current]) => {
        if (live) {
          setTasks(selected)
          setCount(
            (current || selected).filter((task) => !task.completed).length
          )
        }
      })
      .catch(() => {
        if (live) setError("备忘读取失败，请重试。")
      })
    return () => {
      live = false
    }
  }, [day, today, revision])

  function expand(next: boolean) {
    setOpen(next)
    if (next) setDay(today)
    else toggle.current?.focus()
    NavStorage.setMemoUiSettings({ collapsed: !next }).catch(() =>
      setError("备忘展开偏好未保存。")
    )
  }
  function changeDay(next: string) {
    if (!next) return
    setTasks([])
    setDay(next)
    setText("")
    setError("")
  }
  function shift(offset: number) {
    const date = new Date(day + "T12:00:00")
    date.setDate(date.getDate() + offset)
    changeDay(dateKey(date))
  }
  async function edit(operation: () => Promise<unknown>, clear = false) {
    setBusy(true)
    setError("")
    try {
      await navigator.locks.request("quick-nav-items", operation)
      void chrome.runtime.sendMessage({topic:"quicknav.changed"}).catch(() => {})
      if (clear) setText("")
      refresh((n) => n + 1)
      channel.current?.postMessage(day)
    } catch {
      setError("备忘未保存，请重试。")
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="qn-memo-wrap"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.stopPropagation()
          expand(false)
        }
      }}>
      <button
        id="qn-memo-button"
        className="qn-chip"
        ref={toggle}
        aria-expanded={open}
        aria-controls="qn-memo"
        onClick={() => expand(!open)}>
        <Icon name="memo" />
        今日备忘<span id="qn-todo-count">{count}</span>
        <Icon name="up" />
      </button>
      {open && (
        <section id="qn-memo" className="qn-card" aria-label="每日备忘">
          <div className="qn-minihead">
            <h3>每日备忘</h3>
            <button
              className="qn-close"
              aria-label="关闭备忘"
              onClick={() => expand(false)}>
              <Icon name="close" />
            </button>
          </div>
          <div className="qn-date">
            <button
              className="qn-close"
              disabled={busy}
              aria-label="前一天"
              onClick={() => shift(-1)}>
              <Icon name="left" />
            </button>
            <input
              type="date"
              aria-label="备忘日期"
              value={day}
              disabled={busy}
              onChange={(e) => changeDay(e.target.value)}
            />
            <button
              className="qn-close"
              disabled={busy}
              aria-label="后一天"
              onClick={() => shift(1)}>
              <Icon name="right" />
            </button>
          </div>
          <ul id="qn-tasks">
            {tasks.map((task) => (
              <li key={task.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={task.completed}
                    disabled={busy}
                    onChange={() =>
                      edit(() => MemoStorage.toggleTask(day, task.id))
                    }
                  />
                  <span className={task.completed ? "qn-done" : ""}>
                    {task.text}
                  </span>
                </label>
                <button
                  className="qn-close"
                  aria-label={"删除待办 " + task.text}
                  disabled={busy}
                  onClick={() =>
                    edit(() => MemoStorage.deleteTask(day, task.id))
                  }>
                  <Icon name="close" />
                </button>
              </li>
            ))}
          </ul>
          <form
            id="qn-task-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (text.trim() && !busy)
                void edit(() => MemoStorage.addTask(day, text), true)
            }}>
            <input
              aria-label="新增待办事项"
              placeholder="写一条待办…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              required
            />
            <button className="qn-action" disabled={busy || !text.trim()}>
              添加
            </button>
          </form>
          {error && (
            <p role="alert" className="qn-error">
              {error}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
