"use client"

import type { ActivityDayDTO } from "@/lib/scrum"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function intensity(total: number, max: number) {
  if (total <= 0 || max <= 0) return 0.08
  const ratio = total / max
  if (ratio > 0.75) return 0.95
  if (ratio > 0.5) return 0.7
  if (ratio > 0.25) return 0.45
  return 0.25
}

export function ActivityHeatmap({ days }: { days: ActivityDayDTO[] }) {
  const max = days.reduce((highest, day) => Math.max(highest, day.total), 0)
  const first = days[0] ? new Date(`${days[0].date}T00:00:00`) : new Date()
  const lead = first.getDay()
  const cells = [...Array.from({ length: lead }, () => null), ...days]
  const weeks: Array<Array<ActivityDayDTO | null>> = []
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7))
  }

  const monthLabels = weeks.map((week, weekIndex) => {
    const day = week.find((cell) => cell)
    if (!day) return ""
    const date = new Date(`${day.date}T00:00:00`)
    if (weekIndex === 0 || date.getDate() <= 7) return MONTHS[date.getMonth()]
    return ""
  })

  return (
    <div className="quiet-scroll overflow-x-auto">
      <div className="inline-flex min-w-full flex-col gap-2">
        <div className="relative h-4 pl-6">
          {monthLabels.map((label, index) =>
            label ? (
              <span
                key={`${label}-${index}`}
                className="absolute text-[10px] text-muted-foreground"
                style={{ left: `${24 + index * 14}px` }}
              >
                {label}
              </span>
            ) : null,
          )}
        </div>
        <div className="flex gap-2">
          <div className="flex flex-col justify-between py-0.5 text-[10px] leading-none text-muted-foreground">
            <span className="h-2.5" />
            <span>M</span>
            <span className="h-2.5" />
            <span>W</span>
            <span className="h-2.5" />
            <span>F</span>
            <span className="h-2.5" />
          </div>
          <div className="flex gap-1">
            {weeks.map((week, weekIndex) => (
              <div key={weekIndex} className="flex flex-col gap-1">
                {week.map((day, dayIndex) => {
                  if (!day) return <span key={`empty-${dayIndex}`} className="size-2.5 rounded-full" />
                  const alpha = intensity(day.total, max)
                  return (
                    <span
                      key={day.date}
                      title={`${day.date}: ${day.completed} done · ${day.loggedMinutes}m · human ${day.human} · agent ${day.agent}`}
                      className="size-2.5 rounded-full"
                      style={{
                        background: day.total ? `rgba(224, 138, 79, ${alpha})` : "rgba(244, 239, 230, 0.08)",
                      }}
                    />
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
