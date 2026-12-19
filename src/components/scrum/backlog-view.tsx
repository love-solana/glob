"use client"

import Link from "next/link"
import { Search } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { TaskDrawer } from "@/components/scrum/task-drawer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { actorPayload } from "@/lib/actor-client"
import {
  TASK_STATUSES,
  epicColor,
  formatDuration,
  type BacklogPageDTO,
  type EpicSummaryDTO,
  type SprintDTO,
  type TaskListItemDTO,
} from "@/lib/scrum"

const PAGE = 40
const STATUS_LABEL: Record<(typeof TASK_STATUSES)[number], string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  REVIEW: "Review",
  DONE: "Done",
}

export function BacklogView({ productId }: { productId: string }) {
  const [query, setQuery] = useState("")
  const [epicId, setEpicId] = useState("")
  const [status, setStatus] = useState("")
  const [unassigned, setUnassigned] = useState(true)
  const [epics, setEpics] = useState<EpicSummaryDTO[]>([])
  const [sprints, setSprints] = useState<SprintDTO[]>([])
  const [tasks, setTasks] = useState<TaskListItemDTO[]>([])
  const [total, setTotal] = useState(0)
  const [openTask, setOpenTask] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  const activeSprint = sprints.find((sprint) => sprint.isActive) ?? null

  function params(offset: number) {
    const search = new URLSearchParams({
      productId,
      limit: String(PAGE),
      offset: String(offset),
    })
    if (query.trim()) search.set("q", query.trim())
    if (epicId) search.set("epicId", epicId)
    if (status) search.set("status", status)
    if (unassigned) search.set("unassigned", "true")
    return search.toString()
  }

  async function load(offset = 0, append = false) {
    const response = await fetch(`/api/scrum/tasks?${params(offset)}`)
    const payload = (await response.json()) as { tasks?: TaskListItemDTO[]; total?: number; error?: string }
    if (!response.ok) throw new Error(payload.error ?? "Could not load backlog")
    setTasks((current) => (append ? [...current, ...(payload.tasks ?? [])] : (payload.tasks ?? [])))
    setTotal(payload.total ?? 0)
  }

  useEffect(() => {
    let cancelled = false
    void fetch(`/api/scrum/backlog?productId=${productId}&limit=50`)
      .then(async (response) => {
        const payload = (await response.json()) as BacklogPageDTO & { error?: string }
        if (!response.ok) throw new Error(payload.error ?? "Could not load epics")
        if (cancelled) return
        setEpics(payload.epics)
        setSprints(payload.sprints)
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load epics")
      })
    return () => {
      cancelled = true
    }
  }, [productId])

  useEffect(() => {
    let cancelled = false
    const search = new URLSearchParams({
      productId,
      limit: String(PAGE),
      offset: "0",
    })
    if (query.trim()) search.set("q", query.trim())
    if (epicId) search.set("epicId", epicId)
    if (status) search.set("status", status)
    if (unassigned) search.set("unassigned", "true")
    void fetch(`/api/scrum/tasks?${search.toString()}`)
      .then(async (response) => {
        const payload = (await response.json()) as { tasks?: TaskListItemDTO[]; total?: number; error?: string }
        if (!response.ok) throw new Error(payload.error ?? "Could not load backlog")
        if (cancelled) return
        setTasks(payload.tasks ?? [])
        setTotal(payload.total ?? 0)
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load backlog")
      })
    return () => {
      cancelled = true
    }
  }, [productId, query, epicId, status, unassigned])

  async function moveToSprint(taskId: string) {
    if (!activeSprint) {
      toast.error("Activate a sprint first")
      return
    }
    const response = await fetch(`/api/scrum/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sprintId: activeSprint.id, ...actorPayload() }),
    })
    const payload = (await response.json()) as { error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not move task")
      return
    }
    await load()
  }

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-white/8 px-4 py-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Product backlog</p>
            <h2 className="mt-1 font-serif text-3xl tracking-tight">Tasks</h2>
          </div>
          <p className="text-sm text-muted-foreground">{total} matching</p>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tasks, features, or epics"
              className="pl-9"
              aria-label="Search backlog"
            />
          </div>
          <select
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none"
            value={epicId}
            onChange={(event) => setEpicId(event.target.value)}
            aria-label="Filter by epic"
          >
            <option value="">All epics</option>
            {epics.map((epic) => (
              <option key={epic.id} value={epic.id}>
                {epic.title}
              </option>
            ))}
          </select>
          <select
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {TASK_STATUSES.map((item) => (
              <option key={item} value={item}>
                {STATUS_LABEL[item]}
              </option>
            ))}
          </select>
          <label className="flex h-9 items-center gap-2 rounded-lg border border-input px-3 text-sm text-muted-foreground">
            <input type="checkbox" checked={unassigned} onChange={(event) => setUnassigned(event.target.checked)} />
            Unassigned
          </label>
        </div>
      </div>

      <div className="quiet-scroll min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-sm md:min-w-[720px]">
          <thead className="sticky top-0 z-10 bg-[#14161c] text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
            <tr className="border-b border-white/8">
              <th className="px-4 py-3 font-medium sm:px-8">Task</th>
              <th className="px-3 py-3 font-medium">Epic</th>
              <th className="hidden px-3 py-3 font-medium md:table-cell">Feature</th>
              <th className="hidden px-3 py-3 font-medium md:table-cell">Status</th>
              <th className="hidden px-3 py-3 font-medium lg:table-cell">Sprint</th>
              <th className="hidden px-3 py-3 font-medium lg:table-cell">Time</th>
              <th className="px-4 py-3 font-medium sm:px-8" />
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => {
              const color = epicColor(task.epicId)
              return (
                <tr key={task.id} className="border-b border-white/6 hover:bg-white/[0.03]">
                  <td className="px-4 py-3 sm:px-8">
                    <button type="button" className="text-left hover:underline" onClick={() => setOpenTask(task.id)}>
                      <span dir="auto">{task.title}</span>
                    </button>
                  </td>
                  <td className="px-3 py-3">
                    <Link
                      href={`/epics/${task.epicId}`}
                      className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium"
                      style={{ background: `${color}22`, color }}
                    >
                      {task.epicTitle}
                    </Link>
                  </td>
                  <td dir="auto" className="hidden px-3 py-3 text-muted-foreground md:table-cell">
                    {task.featureTitle}
                  </td>
                  <td className="hidden px-3 py-3 text-muted-foreground md:table-cell">{STATUS_LABEL[task.status]}</td>
                  <td className="hidden px-3 py-3 text-muted-foreground lg:table-cell">{task.sprintName ?? "Backlog"}</td>
                  <td className="hidden px-3 py-3 font-mono text-xs text-muted-foreground lg:table-cell">{formatDuration(task.durationMinutes)}</td>
                  <td className="px-4 py-3 text-right sm:px-8">
                    {task.sprintId ? null : (
                      <Button size="sm" variant="outline" onClick={() => void moveToSprint(task.id)}>
                        Move to sprint
                      </Button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {tasks.length === 0 ? <p className="px-8 py-10 text-sm text-muted-foreground">No tasks match these filters.</p> : null}
        {tasks.length < total ? (
          <div className="flex justify-center py-5">
            <Button
              variant="outline"
              disabled={loadingMore}
              onClick={() => {
                setLoadingMore(true)
                void load(tasks.length, true)
                  .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Could not load more"))
                  .finally(() => setLoadingMore(false))
              }}
            >
              {loadingMore ? "Loading" : "Show more"}
            </Button>
          </div>
        ) : null}
      </div>

      {openTask ? (
        <TaskDrawer
          key={openTask}
          taskId={openTask}
          sprints={sprints}
          onClose={() => setOpenTask(null)}
          onChanged={() => load()}
        />
      ) : null}
    </div>
  )
}
