const bundled = [
  {
    name: "湖畔晨光",
    url: new URL("../../assets/wallpapers/lake.webp", import.meta.url).href
  },
  {
    name: "海岸暮色",
    url: new URL("../../assets/wallpapers/dusk.webp", import.meta.url).href
  },
  {
    name: "林间日光",
    url: new URL("../../assets/wallpapers/forest.webp", import.meta.url).href
  },
  {
    name: "冰川山谷",
    url: new URL("../../assets/wallpapers/peaks.webp", import.meta.url).href
  },
  {
    name: "薄雾草甸",
    url: new URL("../../assets/wallpapers/meadow.webp", import.meta.url).href
  },
  {
    name: "红岩荒原",
    url: new URL("../../assets/wallpapers/dunes.webp", import.meta.url).href
  }
]

export function wallpaperChoices(urls: string[]) {
  return urls.length
    ? urls.map((url, i) => ({ url, name: "自选壁纸 " + (i + 1) }))
    : bundled
}
