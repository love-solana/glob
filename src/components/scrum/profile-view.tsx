"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { ActivityHeatmap } from "@/components/scrum/activity-heatmap"
import { ChartTooltip, formatChartDate } from "@/components/scrum/chart-tooltip"
import {
  formatDuration,
  type ActivityDayDTO,
  type ActorCompletionDTO,
  type ProfileStatsDTO,
} from "@/lib/scrum"

const ACTOR_COLORS = ["#e08a4f", "#6aa8c9", "#6fbf8a", "#c9a36a", "#b48ad4", "#d47a8a", "#7aa0d4"]

function actorColor(actor: ActorCompletionDTO, index: number) {
  if (actor.actorType === "human" || actor.name === "Human") return "#a39c92"
  return ACTOR_COLORS[index % ACTOR_COLORS.length]
}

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

  const actors = profile?.actorCompletions ?? []
  const colors = useMemo(() => {
    const map = new Map<string, string>()
    let agentIndex = 0
    for (const actor of actors) {
      map.set(actor.name, actorColor(actor, actor.actorType === "agent" ? agentIndex++ : 0))
    }
    return map
  }, [actors])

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
          <AreaChart days={days} />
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

        <section className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">By name</p>
          <p className="mt-1 font-serif text-3xl tracking-tight">
            {profile ? `${actors.length} ${actors.length === 1 ? "actor" : "actors"}` : "—"}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {actors.map((actor) => (
              <span key={actor.name} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: colors.get(actor.name) }} />
                {actor.name} {actor.completed}
              </span>
            ))}
          </div>
          <NamedActorBars days={days} actors={actors} colors={colors} />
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

function AreaChart({ days }: { days: ActivityDayDTO[] }) {
  const [hover, setHover] = useState<{ day: ActivityDayDTO; x: number; y: number } | null>(null)
  const width = 720
  const height = 180
  const values = days.map((day) => day.completed + day.loggedMinutes / 60)
  const max = Math.max(1, ...values)
  const points = values.map((amount, index) => {
    const x = values.length <= 1 ? 0 : (index / (values.length - 1)) * width
    const y = height - (amount / max) * (height - 16) - 8
    return { x, y }
  })
  const line = points.map((point) => `${point.x},${point.y}`).join(" ")
  const area = points.length ? `0,${height} ${line} ${width},${height}` : ""
  const start = days[0]?.date
  const hoverPoint = hover ? points[days.findIndex((day) => day.date === hover.day.date)] : null

  return (
    <div className="relative mt-5" onMouseLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-44 w-full"
        role="img"
        aria-label="Daily completed work"
        onMouseMove={(event) => {
          if (!days.length) return
          const box = event.currentTarget.getBoundingClientRect()
          const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
          const index = Math.round(ratio * (days.length - 1))
          const day = days[index]
          const point = points[index]
          if (!day || !point) return
          const snapped = days.length <= 1 ? 0 : index / (days.length - 1)
          setHover({
            day,
            x: box.left + snapped * box.width,
            y: box.top + (point.y / height) * box.height,
          })
        }}
      >
        <polygon points={area} fill="rgba(224, 138, 79, 0.22)" />
        <polyline points={line} fill="none" stroke="#e08a4f" strokeWidth="2" />
        {hoverPoint ? (
          <>
            <line x1={hoverPoint.x} x2={hoverPoint.x} y1="0" y2={height} stroke="rgba(244, 239, 230, 0.18)" />
            <circle cx={hoverPoint.x} cy={hoverPoint.y} r="4" fill="#e08a4f" />
          </>
        ) : null}
      </svg>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{start ? formatChartDate(start) : ""}</span>
        <span>Today</span>
      </div>
      {hover ? (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          headline={`${hover.day.completed} tasks`}
          rows={hover.day.loggedMinutes ? [{ label: "Logged", value: formatDuration(hover.day.loggedMinutes) }] : undefined}
          date={formatChartDate(hover.day.date)}
        />
      ) : null}
    </div>
  )
}

function ActorBars({ days }: { days: ActivityDayDTO[] }) {
  const recent = days.slice(-28)
  const max = Math.max(1, ...recent.map((day) => day.humanCompleted + day.agentCompleted))
  const [hover, setHover] = useState<{ day: ActivityDayDTO; x: number; y: number } | null>(null)

  return (
    <div className="relative mt-5" onMouseLeave={() => setHover(null)}>
      <div className="flex h-44 items-end gap-1">
        {recent.map((day) => {
          const total = day.humanCompleted + day.agentCompleted
          const height = total ? Math.max(8, (total / max) * 100) : 2
          const humanShare = total ? (day.humanCompleted / total) * 100 : 0
          return (
            <div
              key={day.date}
              className="flex min-w-0 flex-1 flex-col justify-end overflow-hidden rounded-sm"
              style={{ height: `${height}%`, background: "rgba(244, 239, 230, 0.06)" }}
              onMouseEnter={(event) => {
                const bar = event.currentTarget.getBoundingClientRect()
                setHover({
                  day,
                  x: bar.left + bar.width / 2,
                  y: bar.top,
                })
              }}
            >
              {day.agentCompleted ? <div className="w-full bg-[#e08a4f]" style={{ height: `${100 - humanShare}%` }} /> : null}
              {day.humanCompleted ? <div className="w-full bg-[#a39c92]" style={{ height: `${humanShare}%` }} /> : null}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{recent[0]?.date ? formatChartDate(recent[0].date) : ""}</span>
        <span>Today</span>
      </div>
      {hover ? (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          rows={[
            { label: "Human", value: String(hover.day.humanCompleted), color: "#a39c92" },
            { label: "Agent", value: String(hover.day.agentCompleted), color: "#e08a4f" },
          ]}
          date={formatChartDate(hover.day.date)}
        />
      ) : null}
    </div>
  )
}

function NamedActorBars({
  days,
  actors,
  colors,
}: {
  days: ActivityDayDTO[]
  actors: ActorCompletionDTO[]
  colors: Map<string, string>
}) {
  const recent = days.slice(-28)
  const max = Math.max(
    1,
    ...recent.map((day) => actors.reduce((sum, actor) => sum + (day.completionsByActor?.[actor.name] ?? 0), 0)),
  )
  const [hover, setHover] = useState<{ day: ActivityDayDTO; x: number; y: number } | null>(null)

  return (
    <div className="relative mt-5" onMouseLeave={() => setHover(null)}>
      <div className="flex h-44 items-end gap-1">
        {recent.map((day) => {
          const counts = actors.map((actor) => ({
            actor,
            count: day.completionsByActor?.[actor.name] ?? 0,
            color: colors.get(actor.name) ?? "#e08a4f",
          }))
          const total = counts.reduce((sum, item) => sum + item.count, 0)
          const height = total ? Math.max(8, (total / max) * 100) : 2
          return (
            <div
              key={day.date}
              className="flex min-w-0 flex-1 flex-col justify-end overflow-hidden rounded-sm"
              style={{ height: `${height}%`, background: "rgba(244, 239, 230, 0.06)" }}
              onMouseEnter={(event) => {
                const bar = event.currentTarget.getBoundingClientRect()
                setHover({
                  day,
                  x: bar.left + bar.width / 2,
                  y: bar.top,
                })
              }}
            >
              {counts
                .filter((item) => item.count > 0)
                .map((item) => (
                  <div
                    key={item.actor.name}
                    className="w-full"
                    style={{ height: `${(item.count / total) * 100}%`, background: item.color }}
                  />
                ))}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{recent[0]?.date ? formatChartDate(recent[0].date) : ""}</span>
        <span>Today</span>
      </div>
      {hover ? (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          rows={actors.map((actor) => ({
            label: actor.name,
            value: String(hover.day.completionsByActor?.[actor.name] ?? 0),
            color: colors.get(actor.name),
          }))}
          date={formatChartDate(hover.day.date)}
        />
      ) : null}
    </div>
  )
}
