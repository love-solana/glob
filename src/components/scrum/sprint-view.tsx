"use client"

import { Plus } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ActorBadge } from "@/components/scrum/actor-badge"
import { CreateDialog, SprintEditDialog } from "@/components/scrum/scrum-dialogs"
import { TaskDrawer } from "@/components/scrum/task-drawer"
import { Button } from "@/components/ui/button"
import { actorPayload } from "@/lib/actor-client"
import {
  TASK_STATUSES,
  epicColor,
  formatDuration,
  type BoardTaskDTO,
  type SprintDTO,
} from "@/lib/scrum"

const STATUS_LABEL: Record<(typeof TASK_STATUSES)[number], string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  REVIEW: "Review",
  DONE: "Done",
}

type Column = { status: (typeof TASK_STATUSES)[number]; total: number; tasks: BoardTaskDTO[] }

export function SprintView({ productId }: { productId: string }) {
  const [sprints, setSprints] = useState<SprintDTO[]>([])
  const [columns, setColumns] = useState<Record<string, Column>>({})
  const [openTask, setOpenTask] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState(false)
  const [query, setQuery] = useState("")

  const sprint = sprints.find((item) => item.isActive) ?? null

  async function loadBoard(sprintId: string, q = query) {
    const search = new URLSearchParams({ limit: "20" })
    if (q.trim()) search.set("q", q.trim())
    const response = await fetch(`/api/scrum/sprints/${sprintId}/board?${search.toString()}`)
    const payload = (await response.json()) as { columns?: Record<string, Column>; error?: string }
    if (!response.ok) throw new Error(payload.error ?? "Could not load sprint")
    setColumns(payload.columns ?? {})
  }

  async function loadSprints() {
    const response = await fetch(`/api/scrum/sprints?productId=${productId}`)
    const payload = (await response.json()) as { sprints?: SprintDTO[]; error?: string }
    if (!response.ok) throw new Error(payload.error ?? "Could not load sprints")
    const next = payload.sprints ?? []
    setSprints(next)
    const active = next.find((item) => item.isActive)
    if (active) await loadBoard(active.id)
    else setColumns({})
  }

  useEffect(() => {
    let cancelled = false
    void fetch(`/api/scrum/sprints?productId=${productId}`)
      .then(async (response) => {
        const payload = (await response.json()) as { sprints?: SprintDTO[]; error?: string }
        if (!response.ok) throw new Error(payload.error ?? "Could not load sprints")
        return payload.sprints ?? []
      })
      .then(async (next) => {
        if (cancelled) return
        setSprints(next)
        const active = next.find((item) => item.isActive)
        if (!active) {
          setColumns({})
          return
        }
        const search = new URLSearchParams({ limit: "20" })
        if (query.trim()) search.set("q", query.trim())
        const boardResponse = await fetch(`/api/scrum/sprints/${active.id}/board?${search.toString()}`)
        const board = (await boardResponse.json()) as { columns?: Record<string, Column>; error?: string }
        if (!boardResponse.ok) throw new Error(board.error ?? "Could not load sprint")
        if (!cancelled) setColumns(board.columns ?? {})
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load sprint")
      })
    return () => {
      cancelled = true
    }
  }, [productId, query])

  async function moveTask(taskId: string, status: (typeof TASK_STATUSES)[number]) {
    const response = await fetch(`/api/scrum/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, ...actorPayload() }),
    })
    const payload = (await response.json()) as { error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not move task")
      return
    }
    if (sprint) await loadBoard(sprint.id)
  }

  async function loadMore(status: (typeof TASK_STATUSES)[number]) {
    if (!sprint) return
    const current = columns[status]
    if (!current) return
    const search = new URLSearchParams({
      status,
      limit: "20",
      offset: String(current.tasks.length),
    })
    if (query.trim()) search.set("q", query.trim())
    const response = await fetch(`/api/scrum/sprints/${sprint.id}/board?${search.toString()}`)
    const payload = (await response.json()) as { columns?: Record<string, Column>; error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not load more")
      return
    }
    const next = payload.columns?.[status]
    if (!next) return
    setColumns((existing) => ({
      ...existing,
      [status]: { ...next, tasks: [...current.tasks, ...next.tasks] },
    }))
  }

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-white/8 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Active sprint</p>
            <h2 className="mt-1 font-serif text-3xl tracking-tight">{sprint?.name ?? "No active sprint"}</h2>
            {sprint?.goal ? <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{sprint.goal}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {sprint ? (
              <Button variant="outline" onClick={() => setEditing(true)}>
                Edit sprint
              </Button>
            ) : null}
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              New sprint
            </Button>
          </div>
        </div>
        {sprint ? (
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search this sprint"
            className="mt-4 h-9 w-full max-w-sm rounded-lg border border-input bg-background px-3 text-sm outline-none"
            aria-label="Search sprint"
          />
        ) : null}
      </div>

      {!sprint ? (
        <div className="grid flex-1 place-items-center px-6 text-center">
          <div>
            <p className="font-serif text-2xl">Create a sprint to start executing.</p>
            <p className="mt-2 text-sm text-muted-foreground">Pull tasks from the backlog after the sprint is active.</p>
          </div>
        </div>
      ) : (
        <div className="board-scroll flex min-h-0 flex-1 gap-4 overflow-x-auto px-4 py-4 sm:px-6">
          {TASK_STATUSES.map((status) => {
            const column = columns[status]
            const tasks = column?.tasks ?? []
            return (
              <section
                key={status}
                className="flex h-full w-[min(86vw,320px)] shrink-0 snap-start flex-col rounded-2xl border border-white/10 bg-white/[0.025] lg:w-auto lg:min-w-0 lg:flex-1"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault()
                  const taskId = event.dataTransfer.getData("text/task-id")
                  if (taskId) void moveTask(taskId, status)
                }}
              >
                <div className="flex items-center justify-between px-4 py-3">
                  <h3 className="text-sm font-medium">{STATUS_LABEL[status]}</h3>
                  <span className="text-xs text-muted-foreground">{column?.total ?? 0}</span>
                </div>
                <div className="quiet-scroll min-h-0 flex-1 space-y-2 overflow-auto px-3 pb-3">
                  {tasks.map((task) => {
                    const color = epicColor(task.epicId)
                    return (
                      <button
                        key={task.id}
                        type="button"
                        draggable
                        onDragStart={(event) => event.dataTransfer.setData("text/task-id", task.id)}
                        onClick={() => setOpenTask(task.id)}
                        className="w-full rounded-xl border border-white/10 bg-[#181b22] px-3 py-3 text-left transition hover:border-white/20"
                      >
                        <p dir="auto" className="text-sm leading-snug">
                          {task.title}
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span
                            className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                            style={{ background: `${color}22`, color }}
                          >
                            {task.epicTitle}
                          </span>
                          <span className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                            <ActorBadge actorType={task.actorType} actorName={task.actorName} />
                            {formatDuration(task.durationMinutes)}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                  {column && tasks.length < column.total ? (
                    <Button variant="ghost" size="sm" className="w-full" onClick={() => void loadMore(status)}>
                      Show more
                    </Button>
                  ) : null}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <CreateDialog
        creating={creating ? { kind: "sprint" } : null}
        productId={productId}
        onClose={() => setCreating(false)}
        onCreated={async () => {
          setCreating(false)
          await loadSprints()
        }}
      />
      <SprintEditDialog
        key={sprint?.id ?? "sprint"}
        sprint={editing ? sprint : null}
        onClose={() => setEditing(false)}
        onSaved={async () => {
          setEditing(false)
          await loadSprints()
        }}
      />
      {openTask ? (
        <TaskDrawer
          key={openTask}
          taskId={openTask}
          sprints={sprints}
          onClose={() => setOpenTask(null)}
          onChanged={async () => {
            if (sprint) await loadBoard(sprint.id)
          }}
        />
      ) : null}
    </div>
  )
}
