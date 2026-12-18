"use client"

import { PALETTE } from "@/lib/palette"

export function Swatches({
  value,
  onChange,
  surface = "dark",
}: {
  value: string
  onChange: (value: string) => void
  surface?: "dark" | "paper"
}) {
  const ring = surface === "paper" ? "#f6f1e7" : "#16181e"
  return (
    <div className="flex flex-wrap gap-1.5" role="listbox" aria-label="Color">
      {PALETTE.map((color) => {
        const selected = color.value === value
        return (
          <button
            key={color.value}
            type="button"
            role="option"
            aria-selected={selected}
            aria-label={color.name}
            onClick={() => onChange(color.value)}
            className="size-[22px] rounded-full transition hover:scale-110"
            style={{
              background: color.value,
              boxShadow: selected ? `0 0 0 2px ${ring}, 0 0 0 4px ${color.value}` : "inset 0 0 0 1px rgba(0,0,0,0.18)",
            }}
          />
        )
      })}
    </div>
  )
}
