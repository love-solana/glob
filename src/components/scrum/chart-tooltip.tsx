"use client"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export type ChartTooltipRow = {
  label: string
  value: string
  color?: string
}

export function formatChartDate(value: string) {
  const date = new Date(`${value}T00:00:00`)
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`
}

export function ChartTooltip({
  x,
  y,
  headline,
  rows,
  date,
}: {
  x: number
  y: number
  headline?: string
  rows?: ChartTooltipRow[]
  date: string
}) {
  const left = Math.min(Math.max(x, 72), typeof window === "undefined" ? x : window.innerWidth - 72)

  return (
    <div
      className="pointer-events-none fixed z-50 min-w-[8.5rem] rounded-lg border border-white/10 bg-[#1c1f27] px-2.5 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.35)]"
      style={{ left, top: y, transform: "translate(-50%, calc(-100% - 12px))" }}
    >
      {headline ? <p className="text-[13px] font-medium tracking-tight text-[#f4efe6]">{headline}</p> : null}
      {rows?.length ? (
        <div className={headline ? "mt-1.5 space-y-1" : "space-y-1"}>
          {rows.map((row) => (
            <p key={row.label} className="flex items-center gap-1.5 text-[12px] leading-none text-[#f4efe6]">
              {row.color ? <span className="size-2 rounded-[2px]" style={{ background: row.color }} /> : null}
              <span>
                {row.label}: {row.value}
              </span>
            </p>
          ))}
        </div>
      ) : null}
      <p className={`text-[11px] text-[#a39c92] ${headline || rows?.length ? "mt-1.5" : ""}`}>{date}</p>
      <span className="absolute top-full left-1/2 h-0 w-0 -translate-x-1/2 border-x-[5px] border-t-[6px] border-x-transparent border-t-[#1c1f27]" />
    </div>
  )
}
