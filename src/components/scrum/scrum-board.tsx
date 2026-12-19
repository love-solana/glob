"use client"

import Link from "next/link"
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Undo2,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { SpecDrawer } from "@/components/scrum/spec-drawer"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  TASK_STATUSES,
  type BacklogPageDTO,
  type BoardTaskDTO,
  type EpicSummaryDTO,
  type FeatureSummaryDTO,
  type SpecTarget,
  type SprintDTO,
  type TaskDTO,
} from "@/lib/scrum"

type TreeFilter = "all" | "backlog"
type CreateKind = "epic" | "feature" | "task" | "sprint"
type ItemKind = "epic" | "feature" | "task"
type ItemRef = { kind: ItemKind; id: string; title: string }
type Pane = "backlog" | "sprint"
type SearchHit = {
  epics: Array<{ id: string; title: string; docPath: string }>
  features: Array<{ id: string; title: string; docPath: string; epicId: string; epicTitle: string }>
  tasks: Array<TaskDTO & { featureTitle: string; epicId: string; epicTitle: string }>
}
type BoardColumn = { status: (typeof TASK_STATUSES)[number]; total: number; tasks: BoardTaskDTO[] }

const STATUS_LABEL: Record<(typeof TASK_STATUSES)[number], string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  REVIEW: "Review",
  DONE: "Done",
}

const STATUS_DOT: Record<(typeof TASK_STATUSES)[number], string> = {
  TODO: "bg-[#a39c92]",
  IN_PROGRESS: "bg-[#e08a4f]",
  REVIEW: "bg-[#6aa8c9]",
  DONE: "bg-[#6fbf8a]",
}

const EPIC_PAGE = 15
const FEATURE_PAGE = 20
const TASK_PAGE = 30
const BOARD_PAGE = 12

function itemPath(item: { kind: ItemKind; id: string }) {
  if (item.kind === "epic") return `/api/scrum/epics/${item.id}`
  if (item.kind === "feature") return `/api/scrum/features/${item.id}`
  return `/api/scrum/tasks/${item.id}`
}

function formatStamp(value: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatClock(value: string | null) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
}

function formatMinutes(total: number) {
  if (total < 60) return `${total}m`
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`
}

function minutesBetween(start: string | null, end: string | null) {
  if (!start || !end) return null
  const from = new Date(start).getTime()
  const to = new Date(end).getTime()
  if (Number.isNaN(from) || Number.isNaN(to)) return null
  return Math.max(0, Math.round((to - from) / 60000))
}

function taskClockLabel(task: TaskDTO) {
  if (task.completedAt && task.startedAt) {
    const minutes = minutesBetween(task.startedAt, task.completedAt)
    return minutes == null ? null : formatMinutes(minutes)
  }
  if (task.startedAt) return formatClock(task.startedAt)
  return null
}

export function ScrumBoard({ productId, productName }: { productId: string; productName: string }) {
  const [backlog, setBacklog] = useState<BacklogPageDTO | null>(null)
  const [epicLimit, setEpicLimit] = useState(EPIC_PAGE)
  const [filter, setFilter] = useState<TreeFilter>("all")
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState<SearchHit | null>(null)
  const [openEpicId, setOpenEpicId] = useState<string | null>(null)
  const [features, setFeatures] = useState<FeatureSummaryDTO[]>([])
  const [featureTotal, setFeatureTotal] = useState(0)
  const [featureLimit, setFeatureLimit] = useState(FEATURE_PAGE)
  const [openFeatureId, setOpenFeatureId] = useState<string | null>(null)
  const [tasks, setTasks] = useState<TaskDTO[]>([])
  const [taskTotal, setTaskTotal] = useState(0)
  const [taskLimit, setTaskLimit] = useState(TASK_PAGE)
  const [board, setBoard] = useState<Record<string, BoardColumn> | null>(null)
  const [boardLimits, setBoardLimits] = useState<Record<string, number>>({
    TODO: BOARD_PAGE,
    IN_PROGRESS: BOARD_PAGE,
    REVIEW: BOARD_PAGE,
    DONE: BOARD_PAGE,
  })
  const [selectedSprintId, setSelectedSprintId] = useState<string | null>(null)
  const [pane, setPane] = useState<Pane>("sprint")
  const [spec, setSpec] = useState<SpecTarget | null>(null)
  const [creating, setCreating] = useState<{ kind: CreateKind; parentId?: string } | null>(null)
  const [editing, setEditing] = useState<ItemRef | null>(null)
  const [removing, setRemoving] = useState<ItemRef | null>(null)
  const [editingSprint, setEditingSprint] = useState<SprintDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const columnRefs = useRef<Partial<Record<(typeof TASK_STATUSES)[number], HTMLDivElement | null>>>({})

  const needle = query.trim()
  const sprints = backlog?.sprints ?? []
  const selectedSprint = sprints.find((sprint) => sprint.id === selectedSprintId) ?? null
  const activeSprint = sprints.find((sprint) => sprint.isActive) ?? null
  const product = backlog?.product ?? null

  const loadBacklog = useCallback(async () => {
    const params = new URLSearchParams({
      productId,
      limit: String(epicLimit),
    })
    if (filter === "backlog") params.set("backlog", "true")
    const response = await fetch(`/api/scrum/backlog?${params}`)
    const payload = (await response.json()) as BacklogPageDTO & { error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not load backlog")
      return
    }
    setBacklog(payload)
    setSelectedSprintId((current) => {
      if (current && payload.sprints.some((sprint) => sprint.id === current)) return current
      return payload.sprints.find((sprint) => sprint.isActive)?.id ?? payload.sprints[0]?.id ?? null
    })
  }, [epicLimit, filter, productId])

  const loadFeatures = useCallback(async (epicId: string, limit: number) => {
    const params = new URLSearchParams({ limit: String(limit) })
    if (filter === "backlog") params.set("backlog", "true")
    if (needle) params.set("q", needle)
    const response = await fetch(`/api/scrum/epics/${epicId}?${params}`)
    const payload = (await response.json()) as {
      features?: FeatureSummaryDTO[]
      total?: number
      error?: string
    }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not load features")
      return
    }
    setFeatures(payload.features ?? [])
    setFeatureTotal(payload.total ?? 0)
  }, [filter, needle])

  const loadTasks = useCallback(async (featureId: string, limit: number) => {
    const params = new URLSearchParams({ limit: String(limit) })
    if (filter === "backlog") params.set("backlog", "true")
    if (needle) params.set("q", needle)
    const response = await fetch(`/api/scrum/features/${featureId}?${params}`)
    const payload = (await response.json()) as { tasks?: TaskDTO[]; total?: number; error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not load tasks")
      return
    }
    setTasks(payload.tasks ?? [])
    setTaskTotal(payload.total ?? 0)
  }, [filter, needle])

  const loadBoard = useCallback(async () => {
    if (!selectedSprintId) {
      setBoard(null)
      return
    }
    const columns = await Promise.all(
      TASK_STATUSES.map(async (status) => {
        const params = new URLSearchParams({
          status,
          limit: String(boardLimits[status] ?? BOARD_PAGE),
        })
        if (needle) params.set("q", needle)
        const response = await fetch(`/api/scrum/sprints/${selectedSprintId}/board?${params}`)
        const payload = (await response.json()) as {
          columns?: Record<string, BoardColumn>
          error?: string
        }
        if (!response.ok) throw new Error(payload.error ?? "Could not load sprint board")
        return [status, payload.columns?.[status] ?? { status, total: 0, tasks: [] }] as const
      }),
    )
    setBoard(Object.fromEntries(columns))
  }, [boardLimits, needle, selectedSprintId])

  const refresh = useCallback(async () => {
    await loadBacklog()
    if (openEpicId) await loadFeatures(openEpicId, featureLimit)
    if (openFeatureId) await loadTasks(openFeatureId, taskLimit)
    await loadBoard()
  }, [featureLimit, loadBacklog, loadBoard, loadFeatures, loadTasks, openEpicId, openFeatureId, taskLimit])

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams({ productId, limit: String(epicLimit) })
    if (filter === "backlog") params.set("backlog", "true")
    void fetch(`/api/scrum/backlog?${params}`)
      .then(async (response) => {
        const payload = (await response.json()) as BacklogPageDTO & { error?: string }
        if (!response.ok) throw new Error(payload.error ?? "Could not load backlog")
        if (cancelled) return
        setBacklog(payload)
        setSelectedSprintId((current) => {
          if (current && payload.sprints.some((sprint) => sprint.id === current)) return current
          return payload.sprints.find((sprint) => sprint.isActive)?.id ?? payload.sprints[0]?.id ?? null
        })
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load backlog")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [epicLimit, filter, productId])

  useEffect(() => {
    if (!openEpicId) return
    let cancelled = false
    const params = new URLSearchParams({ limit: String(featureLimit) })
    if (filter === "backlog") params.set("backlog", "true")
    if (needle) params.set("q", needle)
    void fetch(`/api/scrum/epics/${openEpicId}?${params}`)
      .then(async (response) => {
        const payload = (await response.json()) as {
          features?: FeatureSummaryDTO[]
          total?: number
          error?: string
        }
        if (!response.ok) throw new Error(payload.error ?? "Could not load features")
        if (cancelled) return
        setFeatures(payload.features ?? [])
        setFeatureTotal(payload.total ?? 0)
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load features")
      })
    return () => {
      cancelled = true
    }
  }, [featureLimit, filter, needle, openEpicId])

  useEffect(() => {
    if (!openFeatureId) return
    let cancelled = false
    const params = new URLSearchParams({ limit: String(taskLimit) })
    if (filter === "backlog") params.set("backlog", "true")
    if (needle) params.set("q", needle)
    void fetch(`/api/scrum/features/${openFeatureId}?${params}`)
      .then(async (response) => {
        const payload = (await response.json()) as { tasks?: TaskDTO[]; total?: number; error?: string }
        if (!response.ok) throw new Error(payload.error ?? "Could not load tasks")
        if (cancelled) return
        setTasks(payload.tasks ?? [])
        setTaskTotal(payload.total ?? 0)
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load tasks")
      })
    return () => {
      cancelled = true
    }
  }, [filter, needle, openFeatureId, taskLimit])

  useEffect(() => {
    if (!selectedSprintId) return
    let cancelled = false
    void Promise.all(
      TASK_STATUSES.map(async (status) => {
        const params = new URLSearchParams({
          status,
          limit: String(boardLimits[status] ?? BOARD_PAGE),
        })
        if (needle) params.set("q", needle)
        const response = await fetch(`/api/scrum/sprints/${selectedSprintId}/board?${params}`)
        const payload = (await response.json()) as {
          columns?: Record<string, BoardColumn>
          error?: string
        }
        if (!response.ok) throw new Error(payload.error ?? "Could not load sprint board")
        return [status, payload.columns?.[status] ?? { status, total: 0, tasks: [] }] as const
      }),
    )
      .then((columns) => {
        if (!cancelled) setBoard(Object.fromEntries(columns))
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load sprint board")
      })
    return () => {
      cancelled = true
    }
  }, [boardLimits, needle, selectedSprintId])

  useEffect(() => {
    if (!needle) return
    let cancelled = false
    const handle = window.setTimeout(() => {
      void fetch(`/api/scrum/search?productId=${encodeURIComponent(productId)}&q=${encodeURIComponent(needle)}`)
        .then(async (response) => {
          const payload = (await response.json()) as SearchHit & { error?: string }
          if (!response.ok) throw new Error(payload.error ?? "Search failed")
          if (!cancelled) setSearch(payload)
        })
        .catch((error: unknown) => {
          if (!cancelled) toast.error(error instanceof Error ? error.message : "Search failed")
        })
    }, 180)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [needle, productId])

  const visibleEpics = useMemo(() => {
    const rows = backlog?.epics ?? []
    if (filter === "backlog") return rows.filter((epic) => epic.backlogCount > 0)
    return rows
  }, [backlog, filter])

  async function patchTask(id: string, body: Record<string, unknown>) {
    const response = await fetch(`/api/scrum/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const payload = (await response.json()) as { error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not update task")
      return false
    }
    await refresh()
    return true
  }

  async function activateSprint(id: string) {
    const response = await fetch(`/api/scrum/sprints/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: true }),
    })
    const payload = (await response.json()) as { error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not activate sprint")
      return
    }
    setSelectedSprintId(id)
    await refresh()
  }

  function toggleEpic(id: string) {
    setOpenEpicId((current) => (current === id ? null : id))
    setOpenFeatureId(null)
    setFeatureLimit(FEATURE_PAGE)
    setTaskLimit(TASK_PAGE)
    setFeatures([])
    setTasks([])
  }

  function toggleFeature(id: string) {
    setOpenFeatureId((current) => (current === id ? null : id))
    setTaskLimit(TASK_PAGE)
    setTasks([])
  }

  return (
    <div className="field flex h-dvh flex-col overflow-hidden">
      <header className="shrink-0 border-b border-white/10 px-3 py-2 sm:px-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <Link href="/scrum" className="hover:text-foreground">
                Products
              </Link>
              <span>/</span>
              <span className="truncate">{productName}</span>
            </div>
            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="font-serif text-[22px] leading-none tracking-tight sm:text-2xl">{productName}</h1>
              {backlog ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatChip label={`${backlog.totals.epics} epics`} />
                  <StatChip label={`${backlog.totals.features} features`} />
                  <StatChip label={`${backlog.totals.tasks} tasks`} />
                  <StatChip label={`${backlog.totals.backlogTasks} unassigned`} />
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {product ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setSpec({ kind: "product", id: product.id, title: product.name, docPath: product.docPath })
                }
              >
                <FileText className="size-3.5" />
                <span className="hidden sm:inline">Spec</span>
              </Button>
            ) : null}
            <Button variant="outline" size="sm" onClick={() => setCreating({ kind: "sprint" })}>
              <Plus className="size-3.5" />
              <span className="hidden sm:inline">Sprint</span>
            </Button>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-2 rounded-lg bg-white/[0.04] p-0.5 lg:hidden">
          <button
            type="button"
            className={`h-8 rounded-md text-xs font-medium ${pane === "backlog" ? "bg-[#1c1f27] text-foreground" : "text-muted-foreground"}`}
            onClick={() => setPane("backlog")}
          >
            Backlog
          </button>
          <button
            type="button"
            className={`h-8 rounded-md text-xs font-medium ${pane === "sprint" ? "bg-[#1c1f27] text-foreground" : "text-muted-foreground"}`}
            onClick={() => setPane("sprint")}
          >
            Active sprint
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside
          className={`min-h-0 flex-col border-white/10 bg-black/10 lg:flex lg:border-r ${pane === "backlog" ? "flex" : "hidden"}`}
        >
          <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
            <div>
              <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Product backlog</p>
              <p className="text-[11px] text-muted-foreground">Open one epic at a time</p>
            </div>
            <Tip label="Add epic">
              <Button size="icon-sm" variant="ghost" aria-label="Add epic" onClick={() => setCreating({ kind: "epic" })}>
                <Plus className="size-4" />
              </Button>
            </Tip>
          </div>
          <div className="space-y-2 px-3 pb-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setSearch(null)
                  setBoardLimits({
                    TODO: BOARD_PAGE,
                    IN_PROGRESS: BOARD_PAGE,
                    REVIEW: BOARD_PAGE,
                    DONE: BOARD_PAGE,
                  })
                }}
                placeholder="Search epics, features, tasks"
                aria-label="Search backlog"
                className="h-9 pl-8 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 rounded-lg bg-white/[0.04] p-0.5">
              <button
                type="button"
                className={`h-7 rounded-md text-[11px] font-medium ${filter === "all" ? "bg-[#1c1f27] text-foreground" : "text-muted-foreground"}`}
                onClick={() => setFilter("all")}
              >
                All work
              </button>
              <button
                type="button"
                className={`h-7 rounded-md text-[11px] font-medium ${filter === "backlog" ? "bg-[#1c1f27] text-foreground" : "text-muted-foreground"}`}
                onClick={() => setFilter("backlog")}
              >
                Unassigned
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-1.5 pb-3">
            {loading || !backlog ? (
              <p className="px-2 text-sm text-muted-foreground">Loading backlog…</p>
            ) : needle ? (
              search ? (
                <SearchResults
                  search={search}
                  onOpenSpec={setSpec}
                  onOpenEpic={(id) => {
                    setQuery("")
                    setSearch(null)
                    setOpenEpicId(id)
                    setPane("backlog")
                  }}
                />
              ) : (
                <p className="px-2 text-sm text-muted-foreground">Searching…</p>
              )
            ) : visibleEpics.length === 0 ? (
              <p className="px-2 text-sm text-muted-foreground">No matching epics.</p>
            ) : (
              <>
                {visibleEpics.map((epic) => (
                  <EpicBlock
                    key={epic.id}
                    epic={epic}
                    open={openEpicId === epic.id}
                    features={openEpicId === epic.id ? features : []}
                    featureTotal={featureTotal}
                    openFeatureId={openFeatureId}
                    tasks={openFeatureId ? tasks : []}
                    taskTotal={taskTotal}
                    activeSprint={activeSprint}
                    onToggle={() => toggleEpic(epic.id)}
                    onToggleFeature={toggleFeature}
                    onMoreFeatures={() => setFeatureLimit((value) => value + FEATURE_PAGE)}
                    onMoreTasks={() => setTaskLimit((value) => value + TASK_PAGE)}
                    onOpenSpec={setSpec}
                    onAddFeature={() => setCreating({ kind: "feature", parentId: epic.id })}
                    onAddTask={(featureId) => setCreating({ kind: "task", parentId: featureId })}
                    onEdit={setEditing}
                    onDelete={setRemoving}
                    onAssign={(taskId) => {
                      if (!activeSprint) {
                        toast.error("Activate a sprint before pulling tasks from the product backlog")
                        return
                      }
                      void patchTask(taskId, { sprintId: activeSprint.id })
                    }}
                  />
                ))}
                {backlog.total > visibleEpics.length ? (
                  <button
                    type="button"
                    className="mt-1 w-full rounded-md px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
                    onClick={() => setEpicLimit((value) => value + EPIC_PAGE)}
                  >
                    Show more epics ({visibleEpics.length}/{backlog.total})
                  </button>
                ) : (
                  <p className="px-2 py-1.5 text-[11px] text-muted-foreground">
                    {visibleEpics.length} of {backlog.total} epics
                  </p>
                )}
              </>
            )}
          </div>
        </aside>

        <section className={`min-h-0 min-w-0 flex-col ${pane === "sprint" ? "flex" : "hidden lg:flex"}`}>
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2 sm:px-4">
            <div className="min-w-0">
              <p className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Sprint backlog</p>
              <p className="truncate text-xs text-muted-foreground">
                {selectedSprint
                  ? `${selectedSprint.name}${selectedSprint.isActive ? " · active" : ""}`
                  : "Create a sprint, then pull tasks from the backlog."}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <select
                className="h-8 max-w-[160px] rounded-lg border border-input bg-background px-2 text-sm sm:max-w-[200px]"
                value={selectedSprintId ?? ""}
                onChange={(event) => {
                  setSelectedSprintId(event.target.value || null)
                  setBoardLimits({
                    TODO: BOARD_PAGE,
                    IN_PROGRESS: BOARD_PAGE,
                    REVIEW: BOARD_PAGE,
                    DONE: BOARD_PAGE,
                  })
                }}
                aria-label="Select sprint"
              >
                <option value="">No sprint selected</option>
                {sprints.map((sprint) => (
                  <option key={sprint.id} value={sprint.id}>
                    {sprint.name}
                    {sprint.isActive ? " · active" : ""}
                  </option>
                ))}
              </select>
              {selectedSprint ? (
                <Button size="sm" variant="outline" onClick={() => setEditingSprint(selectedSprint)}>
                  <Pencil className="size-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </Button>
              ) : null}
              {selectedSprint && !selectedSprint.isActive ? (
                <Button size="sm" variant="outline" onClick={() => void activateSprint(selectedSprint.id)}>
                  Make active
                </Button>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 gap-1.5 overflow-x-auto px-3 py-2 lg:hidden">
            {TASK_STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 text-[11px]"
                onClick={() => columnRefs.current[status]?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" })}
              >
                <span className={`size-1.5 rounded-full ${STATUS_DOT[status]}`} />
                {STATUS_LABEL[status]}
                <span className="tabular-nums text-muted-foreground">{board?.[status]?.total ?? 0}</span>
              </button>
            ))}
          </div>

          <div className="board-scroll flex min-h-0 min-w-0 flex-1 gap-2 overflow-x-auto overflow-y-hidden px-2 pb-3 sm:gap-3 sm:px-3">
            {TASK_STATUSES.map((status) => (
              <KanbanColumn
                key={status}
                status={status}
                column={board?.[status] ?? { status, total: 0, tasks: [] }}
                columnRef={(node) => {
                  columnRefs.current[status] = node
                }}
                onOpenSpec={setSpec}
                onMove={(taskId, next) => void patchTask(taskId, { status: next })}
                onReturn={(taskId) => void patchTask(taskId, { sprintId: null })}
                onDropTask={(taskId) => void patchTask(taskId, { status })}
                onMore={() =>
                  setBoardLimits((current) => ({
                    ...current,
                    [status]: (current[status] ?? BOARD_PAGE) + BOARD_PAGE,
                  }))
                }
              />
            ))}
          </div>
        </section>
      </div>

      <CreateDialog
        key={creating ? `${creating.kind}-${creating.parentId ?? "root"}` : "closed"}
        creating={creating}
        product={product}
        onClose={() => setCreating(null)}
        onCreated={async () => {
          setCreating(null)
          await refresh()
        }}
      />
      <RenameDialog
        key={editing ? `${editing.kind}-${editing.id}` : "rename-closed"}
        item={editing}
        onClose={() => setEditing(null)}
        onRenamed={async (title) => {
          if (spec && editing && spec.kind === editing.kind && spec.id === editing.id) {
            setSpec({ ...spec, title })
          }
          setEditing(null)
          await refresh()
        }}
      />
      <DeleteDialog
        key={removing ? `${removing.kind}-${removing.id}` : "delete-closed"}
        item={removing}
        onClose={() => setRemoving(null)}
        onDeleted={async () => {
          if (spec && removing && spec.kind === removing.kind && spec.id === removing.id) {
            setSpec(null)
          }
          setRemoving(null)
          await refresh()
        }}
      />
      <SprintEditDialog
        key={editingSprint?.id ?? "sprint-closed"}
        sprint={editingSprint}
        onClose={() => setEditingSprint(null)}
        onSaved={async () => {
          setEditingSprint(null)
          await refresh()
        }}
      />
      <SpecDrawer key={spec?.docPath ?? "none"} target={spec} onClose={() => setSpec(null)} />
    </div>
  )
}

function StatChip({ label }: { label: string }) {
  return (
    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-muted-foreground">
      {label}
    </span>
  )
}

function Tip({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <span className={`group/tip relative inline-flex min-w-0 ${className ?? ""}`}>
      {children}
      <span className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-30 hidden -translate-x-1/2 rounded-md border border-white/10 bg-[#1c1f27] px-1.5 py-0.5 text-[10px] whitespace-nowrap text-foreground shadow-lg group-hover/tip:block group-focus-within/tip:block">
        {label}
      </span>
    </span>
  )
}

function TimelineTip({ task, children }: { task: TaskDTO; children: React.ReactNode }) {
  const execution = minutesBetween(task.startedAt, task.completedAt)
  const lead = minutesBetween(task.createdAt, task.completedAt)
  return (
    <span className="group/time relative block min-w-0 w-full">
      {children}
      <span className="pointer-events-none absolute top-[calc(100%+6px)] left-0 z-30 hidden w-56 rounded-lg border border-white/10 bg-[#1c1f27] p-2 text-[10px] leading-relaxed text-muted-foreground shadow-lg group-hover/time:block">
        <span className="block text-foreground">Created (Backlog): {formatStamp(task.createdAt)}</span>
        <span className="block">Entered Sprint (TODO): {formatStamp(task.assignedToSprintAt)}</span>
        <span className="block">Started: {formatStamp(task.startedAt)}</span>
        <span className="block">Review: {formatStamp(task.reviewAt)}</span>
        <span className="block">Completed: {formatStamp(task.completedAt)}</span>
        <span className="mt-1 block text-foreground">
          Execution: {execution == null ? "—" : formatMinutes(execution)}
        </span>
        <span className="block">Lead time: {lead == null ? "—" : formatMinutes(lead)}</span>
      </span>
    </span>
  )
}

function RowActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="row-actions flex shrink-0 items-center gap-0.5">
      {children}
    </div>
  )
}

function SearchResults({
  search,
  onOpenSpec,
  onOpenEpic,
}: {
  search: SearchHit
  onOpenSpec: (target: SpecTarget) => void
  onOpenEpic: (id: string) => void
}) {
  const empty = search.epics.length + search.features.length + search.tasks.length === 0
  if (empty) return <p className="px-2 text-sm text-muted-foreground">No matches.</p>
  return (
    <div className="space-y-3 px-1">
      {search.epics.length ? (
        <div>
          <p className="px-1 pb-1 text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Epics</p>
          {search.epics.map((epic) => (
            <button
              key={epic.id}
              type="button"
              className="flex h-7 w-full items-center truncate rounded-md px-2 text-left text-[13px] hover:bg-white/[0.04]"
              onClick={() => onOpenEpic(epic.id)}
            >
              {epic.title}
            </button>
          ))}
        </div>
      ) : null}
      {search.features.length ? (
        <div>
          <p className="px-1 pb-1 text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Features</p>
          {search.features.map((feature) => (
            <button
              key={feature.id}
              type="button"
              className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] hover:bg-white/[0.04]"
              onClick={() =>
                onOpenSpec({ kind: "feature", id: feature.id, title: feature.title, docPath: feature.docPath })
              }
            >
              <span className="truncate">{feature.title}</span>
              <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{feature.epicTitle}</span>
            </button>
          ))}
        </div>
      ) : null}
      {search.tasks.length ? (
        <div>
          <p className="px-1 pb-1 text-[10px] tracking-[0.16em] text-muted-foreground uppercase">Tasks</p>
          {search.tasks.map((task) => (
            <button
              key={task.id}
              type="button"
              className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] hover:bg-white/[0.04]"
              onClick={() => onOpenSpec({ kind: "task", id: task.id, title: task.title, docPath: task.docPath })}
            >
              <span className="truncate">{task.title}</span>
              <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">{task.epicTitle}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function EpicBlock({
  epic,
  open,
  features,
  featureTotal,
  openFeatureId,
  tasks,
  taskTotal,
  activeSprint,
  onToggle,
  onToggleFeature,
  onMoreFeatures,
  onMoreTasks,
  onOpenSpec,
  onAddFeature,
  onAddTask,
  onEdit,
  onDelete,
  onAssign,
}: {
  epic: EpicSummaryDTO
  open: boolean
  features: FeatureSummaryDTO[]
  featureTotal: number
  openFeatureId: string | null
  tasks: TaskDTO[]
  taskTotal: number
  activeSprint: SprintDTO | null
  onToggle: () => void
  onToggleFeature: (id: string) => void
  onMoreFeatures: () => void
  onMoreTasks: () => void
  onOpenSpec: (target: SpecTarget) => void
  onAddFeature: () => void
  onAddTask: (featureId: string) => void
  onEdit: (item: ItemRef) => void
  onDelete: (item: ItemRef) => void
  onAssign: (taskId: string) => void
}) {
  return (
    <div>
      <div className="group flex min-h-10 items-center gap-0.5 rounded-lg px-1 hover:bg-white/[0.04]">
        <button type="button" onClick={onToggle} className="grid size-8 place-items-center rounded-md hover:bg-white/5">
          {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
        </button>
        <Tip label={epic.title} className="min-w-0 flex-1">
          <button
            type="button"
            className="min-w-0 flex-1 truncate text-left text-[13px] font-medium"
            onClick={() => onOpenSpec({ kind: "epic", id: epic.id, title: epic.title, docPath: epic.docPath })}
          >
            {epic.title}
          </button>
        </Tip>
        <span className="px-1 text-[10px] tabular-nums text-muted-foreground">
          {epic.doneCount}/{epic.taskCount}
        </span>
        <RowActions>
          <Tip label="Add feature">
            <Button size="icon-xs" variant="ghost" aria-label={`Add feature to ${epic.title}`} onClick={onAddFeature}>
              <Plus className="size-3.5" />
            </Button>
          </Tip>
          <Tip label="Rename epic">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`Rename ${epic.title}`}
              onClick={() => onEdit({ kind: "epic", id: epic.id, title: epic.title })}
            >
              <Pencil className="size-3.5" />
            </Button>
          </Tip>
          <Tip label="Delete epic">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`Delete ${epic.title}`}
              onClick={() => onDelete({ kind: "epic", id: epic.id, title: epic.title })}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </Tip>
        </RowActions>
      </div>
      {open
        ? features.map((feature) => (
            <div key={feature.id}>
              <div className="group flex min-h-9 items-center gap-0.5 rounded-lg pr-1 pl-3 hover:bg-white/[0.04]">
                <button
                  type="button"
                  onClick={() => onToggleFeature(feature.id)}
                  className="grid size-8 place-items-center rounded-md hover:bg-white/5"
                >
                  {openFeatureId === feature.id ? (
                    <ChevronDown className="size-3.5" />
                  ) : (
                    <ChevronRight className="size-3.5" />
                  )}
                </button>
                <Tip label={feature.title} className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left text-[13px]"
                    onClick={() =>
                      onOpenSpec({
                        kind: "feature",
                        id: feature.id,
                        title: feature.title,
                        docPath: feature.docPath,
                      })
                    }
                  >
                    {feature.title}
                  </button>
                </Tip>
                <span className="px-1 text-[10px] tabular-nums text-muted-foreground">
                  {feature.doneCount}/{feature.taskCount}
                </span>
                <RowActions>
                  <Tip label="Add task">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={`Add task to ${feature.title}`}
                      onClick={() => onAddTask(feature.id)}
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  </Tip>
                  <Tip label="Rename feature">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={`Rename ${feature.title}`}
                      onClick={() => onEdit({ kind: "feature", id: feature.id, title: feature.title })}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  </Tip>
                  <Tip label="Delete feature">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={`Delete ${feature.title}`}
                      onClick={() => onDelete({ kind: "feature", id: feature.id, title: feature.title })}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </Tip>
                </RowActions>
              </div>
              {openFeatureId === feature.id
                ? tasks.map((task) => {
                    const clock = taskClockLabel(task)
                    return (
                      <div
                        key={task.id}
                        className="group flex min-h-9 items-center gap-1 rounded-lg pr-1 pl-10 hover:bg-white/[0.04]"
                      >
                        <TimelineTip task={task}>
                          <button
                            type="button"
                            className="min-w-0 flex-1 truncate text-left text-[13px]"
                            onClick={() =>
                              onOpenSpec({ kind: "task", id: task.id, title: task.title, docPath: task.docPath })
                            }
                          >
                            {task.title}
                          </button>
                        </TimelineTip>
                        {clock ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[10px] text-muted-foreground">
                            <Clock className="size-3" />
                            {clock}
                          </span>
                        ) : (
                          <span className="shrink-0 text-[10px] whitespace-nowrap text-muted-foreground">
                            {task.sprintId ? STATUS_LABEL[task.status] : "Backlog"}
                          </span>
                        )}
                        <RowActions>
                          {task.sprintId === null ? (
                            <Tip label={activeSprint ? "Move to active sprint" : "Activate a sprint first"}>
                              <Button
                                size="icon-xs"
                                variant="ghost"
                                disabled={!activeSprint}
                                aria-label={`Move ${task.title} to sprint`}
                                onClick={() => onAssign(task.id)}
                              >
                                <ArrowRight className="size-3.5" />
                              </Button>
                            </Tip>
                          ) : null}
                          <Tip label="Rename task">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label={`Rename ${task.title}`}
                              onClick={() => onEdit({ kind: "task", id: task.id, title: task.title })}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                          </Tip>
                          <Tip label="Delete task">
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label={`Delete ${task.title}`}
                              onClick={() => onDelete({ kind: "task", id: task.id, title: task.title })}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </Tip>
                        </RowActions>
                      </div>
                    )
                  })
                : null}
              {openFeatureId === feature.id && taskTotal > tasks.length ? (
                <button
                  type="button"
                  className="ml-11 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                  onClick={onMoreTasks}
                >
                  Show more tasks ({tasks.length}/{taskTotal})
                </button>
              ) : null}
            </div>
          ))
        : null}
      {open && featureTotal > features.length ? (
        <button
          type="button"
          className="ml-6 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
          onClick={onMoreFeatures}
        >
          Show more features ({features.length}/{featureTotal})
        </button>
      ) : null}
    </div>
  )
}

function KanbanColumn({
  status,
  column,
  columnRef,
  onOpenSpec,
  onMove,
  onReturn,
  onDropTask,
  onMore,
}: {
  status: (typeof TASK_STATUSES)[number]
  column: BoardColumn
  columnRef: (node: HTMLDivElement | null) => void
  onOpenSpec: (target: SpecTarget) => void
  onMove: (taskId: string, status: (typeof TASK_STATUSES)[number]) => void
  onReturn: (taskId: string) => void
  onDropTask: (taskId: string) => void
  onMore: () => void
}) {
  const [menuTaskId, setMenuTaskId] = useState<string | null>(null)

  return (
    <div
      ref={columnRef}
      className="flex h-full w-[min(86vw,320px)] shrink-0 snap-start flex-col rounded-2xl bg-white/[0.03] xl:w-auto xl:min-w-[252px] xl:flex-1"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        const taskId = event.dataTransfer.getData("text/task-id")
        if (taskId) onDropTask(taskId)
      }}
    >
      <div className="flex items-center justify-between px-3 py-2.5">
        <h2 className="flex items-center gap-2 text-[13px] font-medium">
          <span className={`size-2 rounded-full ${STATUS_DOT[status]}`} />
          {STATUS_LABEL[status]}
        </h2>
        <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] tabular-nums text-muted-foreground">
          {column.total}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto px-2 pb-2">
        {column.tasks.map((task) => {
          const clock = taskClockLabel(task)
          const menuOpen = menuTaskId === task.id
          return (
            <article
              key={task.id}
              draggable
              onDragStart={(event) => event.dataTransfer.setData("text/task-id", task.id)}
              className="group relative min-w-0 shrink-0 rounded-xl border border-white/10 bg-[#181b22] p-3 transition-colors hover:border-white/20"
            >
              <div className="flex items-start gap-2">
                <TimelineTip task={task}>
                  <button
                    type="button"
                    className="w-full min-w-0 text-left"
                    onClick={() => onOpenSpec({ kind: "task", id: task.id, title: task.title, docPath: task.docPath })}
                  >
                    <p className="line-clamp-2 text-[13px] leading-snug font-medium">{task.title}</p>
                    <p className="mt-1 truncate text-[11px] text-muted-foreground">
                      {task.epicTitle} · {task.featureTitle}
                    </p>
                  </button>
                </TimelineTip>
                <button
                  type="button"
                  className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-white/5 hover:text-foreground"
                  aria-label={`Move ${task.title}`}
                  aria-expanded={menuOpen}
                  onClick={() => setMenuTaskId((current) => (current === task.id ? null : task.id))}
                >
                  <MoreHorizontal className="size-4" />
                </button>
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                {clock ? (
                  <span
                    suppressHydrationWarning
                    className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2 py-0.5 text-[10px] text-muted-foreground"
                  >
                    <Clock className="size-3" />
                    {task.completedAt ? clock : `Started ${clock}`}
                  </span>
                ) : null}
              </div>
              {menuOpen ? (
                <div className="absolute top-10 right-2 z-20 w-40 rounded-xl border border-white/10 bg-[#1c1f27] p-1 shadow-xl">
                  {TASK_STATUSES.filter((item) => item !== task.status).map((item) => (
                    <button
                      key={item}
                      type="button"
                      className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-xs hover:bg-white/[0.06]"
                      onClick={() => {
                        setMenuTaskId(null)
                        onMove(task.id, item)
                      }}
                    >
                      <span className={`size-1.5 rounded-full ${STATUS_DOT[item]}`} />
                      Move to {STATUS_LABEL[item]}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-xs text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                    onClick={() => {
                      setMenuTaskId(null)
                      onReturn(task.id)
                    }}
                  >
                    <Undo2 className="size-3.5" />
                    Return to backlog
                  </button>
                </div>
              ) : null}
            </article>
          )
        })}
        {column.total > column.tasks.length ? (
          <button
            type="button"
            className="rounded-lg px-2 py-2 text-left text-[12px] text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
            onClick={onMore}
          >
            Show more ({column.tasks.length}/{column.total})
          </button>
        ) : (
          <p className="px-2 py-2 text-[11px] text-muted-foreground">
            {column.tasks.length === 0 ? "Drop a task here" : `${column.tasks.length} shown`}
          </p>
        )}
      </div>
    </div>
  )
}

function CreateDialog({
  creating,
  product,
  onClose,
  onCreated,
}: {
  creating: { kind: CreateKind; parentId?: string } | null
  product: { id: string } | null
  onClose: () => void
  onCreated: () => Promise<void>
}) {
  const [title, setTitle] = useState("")
  const [goal, setGoal] = useState("")
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState(() => {
    const later = new Date()
    later.setDate(later.getDate() + 13)
    return later.toISOString().slice(0, 10)
  })
  const [activate, setActivate] = useState(true)
  const [pending, setPending] = useState(false)

  if (!creating) return null

  const labels: Record<CreateKind, { title: string; description: string; placeholder: string }> = {
    epic: {
      title: "New epic",
      description: "A large module such as RANS, LES, or the laminar core.",
      placeholder: "RANS turbulence",
    },
    feature: {
      title: "New feature",
      description: "A concrete capability inside this epic.",
      placeholder: "k-epsilon model",
    },
    task: {
      title: "New task",
      description: "A small coding unit. It starts in the product backlog, unassigned to any sprint.",
      placeholder: "Implement k transport equation",
    },
    sprint: {
      title: "New sprint",
      description: "A timebox. Only tasks can be pulled into the sprint backlog.",
      placeholder: "Sprint 1",
    },
  }

  async function submit() {
    if (!creating) return
    setPending(true)
    try {
      let response: Response
      if (creating.kind === "epic") {
        if (!product) return
        response = await fetch("/api/scrum/epics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: product.id, title }),
        })
      } else if (creating.kind === "feature") {
        response = await fetch("/api/scrum/features", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ epicId: creating.parentId, title }),
        })
      } else if (creating.kind === "task") {
        response = await fetch("/api/scrum/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ featureId: creating.parentId, title }),
        })
      } else {
        if (!product) return
        response = await fetch("/api/scrum/sprints", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: product.id,
            name: title,
            goal,
            startDate,
            endDate,
            isActive: activate,
          }),
        })
      }
      const payload = (await response.json()) as { error?: string }
      if (!response.ok) {
        toast.error(payload.error ?? "Could not create item")
        return
      }
      await onCreated()
    } catch {
      toast.error("Could not create item")
    } finally {
      setPending(false)
    }
  }

  const copy = labels[creating.kind]

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={copy.title} description={copy.description}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={copy.placeholder}
          aria-label={copy.title}
          dir="auto"
          autoFocus
        />
        {creating.kind === "sprint" ? (
          <>
            <Textarea
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="Build only the k-epsilon feature from the RANS epic"
              aria-label="Sprint goal"
              className="min-h-20"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} aria-label="Start date" />
              <Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} aria-label="End date" />
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={activate} onChange={(event) => setActivate(event.target.checked)} />
              Make this the active sprint
            </label>
          </>
        ) : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || !title.trim()}>
            {pending ? "Saving" : "Create"}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function RenameDialog({
  item,
  onClose,
  onRenamed,
}: {
  item: ItemRef | null
  onClose: () => void
  onRenamed: (title: string) => Promise<void>
}) {
  const [title, setTitle] = useState(item?.title ?? "")
  const [pending, setPending] = useState(false)

  if (!item) return null

  async function submit() {
    if (!item) return
    setPending(true)
    try {
      const response = await fetch(itemPath(item), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      })
      const payload = (await response.json()) as { error?: string }
      if (!response.ok) {
        toast.error(payload.error ?? "Could not rename item")
        return
      }
      await onRenamed(title.trim())
    } catch {
      toast.error("Could not rename item")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Rename ${item.kind}`}
      description="This changes the backlog name. The Markdown spec file stays in place."
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-label="New name"
          dir="auto"
          autoFocus
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || !title.trim()}>
            {pending ? "Saving" : "Save"}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function DeleteDialog({
  item,
  onClose,
  onDeleted,
}: {
  item: ItemRef | null
  onClose: () => void
  onDeleted: () => Promise<void>
}) {
  const [pending, setPending] = useState(false)

  if (!item) return null

  const detail =
    item.kind === "epic"
      ? `${item.title} and every feature and task inside it will be removed.`
      : item.kind === "feature"
        ? `${item.title} and every task inside it will be removed.`
        : `${item.title} will be removed from the backlog.`

  async function confirm() {
    if (!item) return
    setPending(true)
    try {
      const response = await fetch(itemPath(item), { method: "DELETE" })
      const payload = (await response.json()) as { error?: string }
      if (!response.ok) {
        toast.error(payload.error ?? "Could not delete item")
        return
      }
      await onDeleted()
    } catch {
      toast.error("Could not delete item")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`Delete this ${item.kind}?`} description={detail}>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Keep
        </Button>
        <Button variant="destructive" disabled={pending} onClick={() => void confirm()}>
          {pending ? "Deleting" : "Delete"}
        </Button>
      </div>
    </Dialog>
  )
}

function SprintEditDialog({
  sprint,
  onClose,
  onSaved,
}: {
  sprint: SprintDTO | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [name, setName] = useState(sprint?.name ?? "")
  const [goal, setGoal] = useState(sprint?.goal ?? "")
  const [startDate, setStartDate] = useState(sprint ? sprint.startDate.slice(0, 10) : "")
  const [endDate, setEndDate] = useState(sprint ? sprint.endDate.slice(0, 10) : "")
  const [isActive, setIsActive] = useState(sprint?.isActive ?? false)
  const [pending, setPending] = useState(false)

  if (!sprint) return null

  async function submit() {
    if (!sprint) return
    setPending(true)
    try {
      const response = await fetch(`/api/scrum/sprints/${sprint.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, goal, startDate, endDate, isActive }),
      })
      const payload = (await response.json()) as { error?: string }
      if (!response.ok) {
        toast.error(payload.error ?? "Could not update sprint")
        return
      }
      await onSaved()
    } catch {
      toast.error("Could not update sprint")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Edit sprint" description="Update the goal, dates, or active flag.">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Input value={name} onChange={(event) => setName(event.target.value)} aria-label="Sprint name" autoFocus />
        <Textarea
          value={goal}
          onChange={(event) => setGoal(event.target.value)}
          aria-label="Sprint goal"
          className="min-h-20"
        />
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} aria-label="Start date" />
          <Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} aria-label="End date" />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          Active sprint
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || !name.trim()}>
            {pending ? "Saving" : "Save"}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
