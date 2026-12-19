"use client"

import Link from "next/link"
import { Plus } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { CreateDialog } from "@/components/scrum/scrum-dialogs"
import { Button } from "@/components/ui/button"
import { epicColor, type BacklogPageDTO, type EpicSummaryDTO } from "@/lib/scrum"

const PAGE = 24

export function OverviewView({ productId }: { productId: string }) {
  const [page, setPage] = useState<BacklogPageDTO | null>(null)
  const [epics, setEpics] = useState<EpicSummaryDTO[]>([])
  const [creating, setCreating] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  async function load(offset = 0, append = false) {
    const response = await fetch(`/api/scrum/backlog?productId=${productId}&limit=${PAGE}&offset=${offset}`)
    const payload = (await response.json()) as BacklogPageDTO & { error?: string }
    if (!response.ok) throw new Error(payload.error ?? "Could not load overview")
    setPage(payload)
    setEpics((current) => (append ? [...current, ...payload.epics] : payload.epics))
  }

  useEffect(() => {
    let cancelled = false
    void fetch(`/api/scrum/backlog?productId=${productId}&limit=${PAGE}&offset=0`)
      .then(async (response) => {
        const payload = (await response.json()) as BacklogPageDTO & { error?: string }
        if (!response.ok) throw new Error(payload.error ?? "Could not load overview")
        return payload
      })
      .then((payload) => {
        if (cancelled) return
        setPage(payload)
        setEpics(payload.epics)
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load overview")
      })
    return () => {
      cancelled = true
    }
  }, [productId])

  const totals = page?.totals
  const activeSprint = page?.sprints.find((sprint) => sprint.isActive)

  return (
    <div className="quiet-scroll h-full overflow-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Roadmap</p>
            <h2 className="mt-2 font-serif text-4xl tracking-tight">Epics</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Open an epic to work inside that module. Use Backlog to plan, and Sprint to execute.
            </p>
          </div>
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            New epic
          </Button>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <Stat label="Epics" value={totals?.epics ?? "—"} />
          <Stat label="Tasks" value={totals?.tasks ?? "—"} />
          <Stat label="In backlog" value={totals?.backlogTasks ?? "—"} />
        </div>

        {activeSprint ? (
          <Link
            href={`/scrum/${productId}/sprint`}
            className="mt-6 flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 hover:border-white/20"
          >
            <div>
              <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Active sprint</p>
              <p className="mt-1 font-serif text-2xl tracking-tight">{activeSprint.name}</p>
            </div>
            <span className="text-sm text-muted-foreground">Open board</span>
          </Link>
        ) : null}

        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {epics.map((epic) => {
            const color = epicColor(epic.id)
            const ratio = epic.taskCount ? Math.round((epic.doneCount / epic.taskCount) * 100) : 0
            return (
              <Link
                key={epic.id}
                href={`/epics/${epic.id}`}
                className="group rounded-3xl border border-white/10 bg-white/[0.03] p-5 transition hover:-translate-y-0.5 hover:border-white/20"
              >
                <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: `${color}22`, color }}>
                  Epic
                </span>
                <h3 dir="auto" className="mt-3 font-serif text-[1.7rem] leading-tight tracking-tight">
                  {epic.title}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  {epic.featureCount} features · {epic.doneCount}/{epic.taskCount} tasks
                </p>
                <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/8">
                  <div className="h-full rounded-full" style={{ width: `${ratio}%`, background: color }} />
                </div>
              </Link>
            )
          })}
        </div>

        {page && epics.length < page.total ? (
          <div className="mt-6 flex justify-center">
            <Button
              variant="outline"
              disabled={loadingMore}
              onClick={() => {
                setLoadingMore(true)
                void load(epics.length, true)
                  .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Could not load more"))
                  .finally(() => setLoadingMore(false))
              }}
            >
              {loadingMore ? "Loading" : "Show more epics"}
            </Button>
          </div>
        ) : null}
      </div>

      <CreateDialog
        creating={creating ? { kind: "epic" } : null}
        productId={productId}
        onClose={() => setCreating(false)}
        onCreated={async () => {
          setCreating(false)
          await load()
        }}
      />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">{label}</p>
      <p className="mt-1 font-serif text-3xl tracking-tight">{value}</p>
    </div>
  )
}
