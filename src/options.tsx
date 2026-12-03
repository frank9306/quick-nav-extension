import { useEffect, useState } from "react"

import { Icon, SymbolMark } from "./launcher/icon"
import { Navigation } from "./settings/navigation"
import { SyncSettings } from "./settings/sync"
import { Wallpapers } from "./settings/wallpapers"

import "./settings/settings.css"

const tabs = [
  { id: "navigation", name: "导航", icon: "compass" },
  { id: "wallpapers", name: "壁纸", icon: "images" },
  { id: "sync", name: "同步", icon: "settings" }
] as const
const tab = () =>
  tabs.find((t) => "#" + t.id === location.hash)?.id ?? "navigation"
export default function Options() {
  const [active, setActive] = useState(tab)
  useEffect(() => {
    document.documentElement.lang = "zh-CN"
    document.title = "设置 · QuickNav"
    const change = () => setActive(tab())
    window.addEventListener("hashchange", change)
    return () => window.removeEventListener("hashchange", change)
  }, [])
  return (
    <div className="settings">
      <header className="mast">
        <div>
          <a className="brand" href={chrome.runtime.getURL("newtab.html")}>
            <SymbolMark />
            QuickNav
          </a>
          <span>设置</span>
        </div>
      </header>
      <nav className="pages" aria-label="设置导航">
        <div>
          {tabs.map((t) => (
            <a
              key={t.id}
              href={"#" + t.id}
              aria-current={active === t.id ? "page" : undefined}>
              <Icon name={t.icon} />
              {t.name}
            </a>
          ))}
        </div>
      </nav>
      <main>
        {active === "navigation" ? (
          <Navigation />
        ) : active === "wallpapers" ? (
          <Wallpapers />
        ) : (
          <SyncSettings />
        )}
      </main>
    </div>
  )
}
