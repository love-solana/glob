export const PALETTE = [
  { name: "Copper", value: "#e08a4f" },
  { name: "Tide", value: "#3d8b8b" },
  { name: "Slate", value: "#6d7ea8" },
  { name: "Wine", value: "#a33b4f" },
  { name: "Gold", value: "#c6a15b" },
  { name: "Pine", value: "#4f7d4f" },
  { name: "Iris", value: "#6d63b6" },
  { name: "Clay", value: "#c47b6a" },
] as const

export type PaletteColor = (typeof PALETTE)[number]["value"]

export function isPaletteColor(value: string): value is PaletteColor {
  return PALETTE.some((color) => color.value === value)
}

export const STARTERS: Record<"markdown" | "mermaid" | "svg", string> = {
  markdown: "",
  mermaid: `flowchart LR
  a[Idea] --> b[Evidence]
  b --> c[Decision]`,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" fill="none">
  <rect width="240" height="160" rx="16" fill="#f6f1e7"/>
  <circle cx="120" cy="80" r="46" stroke="#1e1a16" stroke-width="2"/>
  <circle cx="120" cy="80" r="7" fill="#e08a4f"/>
</svg>`,
}

export function formatWhen(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(date)
}
