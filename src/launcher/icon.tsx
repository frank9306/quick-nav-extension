const paths = {
  compass:
    "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16.5 7.5l-3 6-6 3 3-6 6-3Z",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 5.5 5 5",
  bookmark: "M18 13v8l-7-4-7 4V5a2 2 0 0 1 2-2h7m5 0v8m-4-4h8",
  save: "M19 12v9l-7-4-7 4V5a2 2 0 0 1 2-2h6m2 4 2 2 5-5",
  memo: "m3 6 2 2 4-4m3 3h9M3 15l2 2 4-4m3 3h9",
  images: "M7 3h12a2 2 0 0 1 2 2v12H7zM3 7v14h14m-9-6 4-5 3 3 2-2 4 4",
  up: "m6 14 6-6 6 6",
  left: "m14 18-6-6 6-6",
  right: "m10 18 6-6-6-6",
  copy: "M8 8h12v13H8zM4 16V3h12",
  settings: "M3 6h8m5 0h5M3 18h2m5 0h11M12 3v6M7 15v6",
  close: "m6 6 12 12M18 6 6 18"
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}

const brandUrl = new URL("../../assets/quicknav-mark.svg", import.meta.url).href

export function SymbolMark() {
  return (
    <img
      className="qn-symbol"
      src={brandUrl}
      width="32"
      height="32"
      alt=""
      aria-hidden="true"
    />
  )
}
