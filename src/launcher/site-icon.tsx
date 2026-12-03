import { useState } from "react"

import { deriveFaviconUrl, getNavHostname } from "../nav-utils"
import type { NavItem } from "../storage"
import logos from "./brand-icons.json"

const brands: Record<string, keyof typeof logos> = {
  "developer.mozilla.org": "mdn",
  "dropbox.com": "dropbox",
  "pinterest.com": "pinterest",
  "github.com": "github-icon",
  "figma.com": "figma",
  "notion.so": "notion-icon",
  "notion.com": "notion-icon",
  "mail.google.com": "google-gmail",
  "youtube.com": "youtube-icon",
  "linear.app": "linear-icon",
  "slack.com": "slack-icon",
  "vercel.com": "vercel-icon",
  "open.spotify.com": "spotify-icon",
  "dribbble.com": "dribbble-icon"
}

export function SiteIcon({ item }: { item: NavItem }) {
  const host = getNavHostname(item.url).replace(/^www\./, "")
  const brand =
    (!item.favicon || item.favicon === deriveFaviconUrl(item.url)) &&
    brands[host]
  const src = brand ? logos[brand] : item.favicon
  const [failed, setFailed] = useState("")
  return (
    <span
      className="qn-logo"
      data-brand={brand || undefined}
      aria-hidden="true">
      {src && src !== failed ? (
        <img src={src} alt="" onError={() => setFailed(src)} />
      ) : (
        Array.from(item.title.trim())[0]?.toUpperCase()
      )}
    </span>
  )
}
