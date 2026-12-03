import { useEffect, useState } from "react"

import { BACKGROUND_SETTINGS_KEY, NavStorage } from "../storage"
import { wallpaperChoices } from "./wallpapers"

const localWalls = wallpaperChoices([])

export function useWallpaper() {
  const [walls, setWalls] = useState(localWalls)
  const [index, setIndex] = useState(0)
  const [interval, setIntervalMs] = useState(30000)
  useEffect(() => {
    let version = 0
    let fetcher: AbortController | undefined
    async function load() {
      const current = ++version
      fetcher?.abort()
      const settings = await NavStorage.getBackgroundSettings()
      if (current !== version) return
      setIndex(0)
      setIntervalMs(Math.max(5000, settings.interval || 30000))
      if (settings.urls.length) {
        setWalls(wallpaperChoices(settings.urls))
        return
      }
      setWalls(localWalls)
      fetcher = new AbortController()
      try {
        const response = await fetch(
          "https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8",
          { signal: fetcher.signal }
        )
        if (!response.ok) return
        const { images } = await response.json()
        if (current !== version || !Array.isArray(images)) return
        const daily = images
          .filter(
            (img) => typeof img.url === "string" && img.url.startsWith("/th?")
          )
          .map((img) => ({
            name: img.title || "每日壁纸",
            url: "https://www.bing.com" + img.url
          }))
        setWalls([...localWalls, ...daily])
      } catch {
        /* Bundled landscapes remain available offline. */
      }
    }
    const changed = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === "local" && changes[BACKGROUND_SETTINGS_KEY]) void load()
    }
    chrome.storage.onChanged.addListener(changed)
    void load()
    return () => {
      version++
      fetcher?.abort()
      chrome.storage.onChanged.removeListener(changed)
    }
  }, [])

  useEffect(() => {
    if (walls.length < 2) return
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    const timer = window.setInterval(() => {
      if (!document.hidden && !motion.matches)
        setIndex((i) => (i + 1) % walls.length)
    }, interval)
    return () => window.clearInterval(timer)
  }, [walls, interval])
  const wall = walls[index] || walls[0]
  return {
    wall,
    canSwitch: walls.length > 1,
    next: () => setIndex((i) => (i + 1) % walls.length)
  }
}
