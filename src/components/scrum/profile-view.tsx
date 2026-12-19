"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ActivityHeatmap } from "@/components/scrum/activity-heatmap"
import { formatDuration, type ActivityDayDTO, type ProfileStatsDTO } from "@/lib/scrum"

export function ProfileView({ productId }: { productId: string }) {
  const [days, setDays] = useState<ActivityDayDTO[]>([])
  const [profile, setProfile] = useState<ProfileStatsDTO | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetch(`/api/scrum/activity?productId=${productId}&days=365`)
      .then(async (response) => {
        const payload = (await response.json()) as {
          days?: ActivityDayDTO[]
          profile?: ProfileStatsDTO
          error?: string
        }
        if (!response.ok) throw new Error(payload.error ?? "Could not load profile")
        return payload
      })
      .then((payload) => {
        if (cancelled) return
        setDays(payload.days ?? [])
        setProfile(payload.profile ?? null)
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load profile")
      })
    return () => {
      cancelled = true
    }
  }, [productId])

  return (
    <div className="quiet-scroll h-full overflow-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Profile</p>
        <h2 className="mt-2 font-serif text-4xl tracking-tight">Work history</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Daily completions, logged time, and Human versus Agent activity for this product.
        </p>

        <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
          <div className="grid gap-4 sm:grid-cols-5">
            <Stat label="Joined" value={profile ? `${profile.joinedDays} ${profile.joinedDays === 1 ? "day" : "days"} ago` : "—"} />
            <Stat label="Longest agent" value={profile?.longestAgent ?? "—"} />
            <Stat label="Agents" value={profile?.agentCount ?? "—"} />
            <Stat label="Longest streak" value={profile ? `${profile.longestStreak}d` : "—"} />
            <Stat label="Current streak" value={profile ? `${profile.currentStreak}d` : "—"} />
          </div>
          <div className="mt-6">{days.length ? <ActivityHeatmap days={days} /> : <p className="text-sm text-muted-foreground">Loading activity…</p>}</div>
        </section>

        <section className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Completed</p>
          <p className="mt-1 font-serif text-3xl tracking-tight">{profile ? `${profile.completedTotal} tasks` : "—"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Logged {profile ? formatDuration(profile.loggedMinutes) : "—"}
          </p>
          <AreaChart days={days} value={(day) => day.completed + day.loggedMinutes / 60} />
        </section>

        <section className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Actors</p>
          <p className="mt-1 font-serif text-3xl tracking-tight">
            {profile ? `${profile.humanCompleted + profile.agentCompleted} completions` : "—"}
          </p>
          <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#a39c92]" />
              Human {profile?.humanCompleted ?? 0}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#e08a4f]" />
              Agent {profile?.agentCompleted ?? 0}
            </span>
          </div>
          <ActorBars days={days} />
        </section>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">{label}</p>
      <p className="mt-1 truncate font-serif text-2xl tracking-tight">{value}</p>
    </div>
  )
}

function AreaChart({ days, value }: { days: ActivityDayDTO[]; value: (day: ActivityDayDTO) => number }) {
  const width = 720
  const height = 180
  const values = days.map(value)
  const max = Math.max(1, ...values)
  const points = values.map((amount, index) => {
    const x = values.length <= 1 ? 0 : (index / (values.length - 1)) * width
    const y = height - (amount / max) * (height - 16) - 8
    return `${x},${y}`
  })
  const line = points.join(" ")
  const area = `0,${height} ${line} ${width},${height}`
  const start = days[0]?.date
  const end = days.at(-1)?.date

  return (
    <div className="mt-5">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full" role="img" aria-label="Daily completed work">
        <polygon points={area} fill="rgba(224, 138, 79, 0.22)" />
        <polyline points={line} fill="none" stroke="#e08a4f" strokeWidth="2" />
      </svg>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{start ?? ""}</span>
        <span>Today</span>
      </div>
      <span className="sr-only">{end}</span>
    </div>
  )
}

function ActorBars({ days }: { days: ActivityDayDTO[] }) {
  const recent = days.slice(-28)
  const max = Math.max(1, ...recent.map((day) => day.humanCompleted + day.agentCompleted))

  return (
    <div className="mt-5">
      <div className="flex h-44 items-end gap-1">
        {recent.map((day) => {
          const total = day.humanCompleted + day.agentCompleted
          const height = total ? Math.max(8, (total / max) * 100) : 2
          const humanShare = total ? (day.humanCompleted / total) * 100 : 0
          return (
            <div
              key={day.date}
              title={`${day.date}: human ${day.humanCompleted} · agent ${day.agentCompleted}`}
              className="flex min-w-0 flex-1 flex-col justify-end overflow-hidden rounded-sm"
              style={{ height: `${height}%`, background: "rgba(244, 239, 230, 0.06)" }}
            >
              {day.agentCompleted ? <div className="w-full bg-[#e08a4f]" style={{ height: `${100 - humanShare}%` }} /> : null}
              {day.humanCompleted ? <div className="w-full bg-[#a39c92]" style={{ height: `${humanShare}%` }} /> : null}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{recent[0]?.date ?? ""}</span>
        <span>Today</span>
      </div>
    </div>
  )
}
