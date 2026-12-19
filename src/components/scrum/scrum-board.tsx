"use client"

import Link from "next/link"
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Plus,
  Undo2,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { SpecDrawer } from "@/components/scrum/spec-drawer"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  TASK_STATUSES,
  type EpicDTO,
  type FeatureDTO,
  type ProductDTO,
  type ScrumTreeDTO,
  type SpecTarget,
  type SprintDTO,
  type TaskDTO,
} from "@/lib/scrum"

type TreeFilter = "all" | "backlog"
type CreateKind = "epic" | "feature" | "task" | "sprint"

const STATUS_LABEL: Record<(typeof TASK_STATUSES)[number], string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  REVIEW: "Review",
  DONE: "Done",
}

export function ScrumBoard({ productId, productName }: { productId: string; productName: string }) {
  const [tree, setTree] = useState<ScrumTreeDTO | null>(null)
  const [filter, setFilter] = useState<TreeFilter>("all")
  const [openEpics, setOpenEpics] = useState<Record<string, boolean>>({})
  const [openFeatures, setOpenFeatures] = useState<Record<string, boolean>>({})
  const [selectedSprintId, setSelectedSprintId] = useState<string | null>(null)
  const [spec, setSpec] = useState<SpecTarget | null>(null)
  const [creating, setCreating] = useState<{ kind: CreateKind; parentId?: string } | null>(null)
  const [loading, setLoading] = useState(true)

  const applyTree = useCallback((payload: ScrumTreeDTO) => {
    setTree(payload)
    setSelectedSprintId((current) => {
      if (current && payload.sprints.some((sprint) => sprint.id === current)) return current
      return payload.sprints.find((sprint) => sprint.isActive)?.id ?? payload.sprints[0]?.id ?? null
    })
  }, [])

  const load = useCallback(async () => {
    const response = await fetch(`/api/scrum/tree?productId=${encodeURIComponent(productId)}`)
    const payload = (await response.json()) as ScrumTreeDTO & { error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not load backlog")
      return
    }
    applyTree(payload)
  }, [applyTree, productId])

  useEffect(() => {
    let cancelled = false
    void fetch(`/api/scrum/tree?productId=${encodeURIComponent(productId)}`)
      .then(async (response) => {
        const payload = (await response.json()) as ScrumTreeDTO & { error?: string }
        if (!response.ok) throw new Error(payload.error ?? "Could not load backlog")
        if (!cancelled) applyTree(payload)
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
  }, [applyTree, productId])

  const product = tree?.products[0] ?? null
  const sprints = tree?.sprints
  const selectedSprint = sprints?.find((sprint) => sprint.id === selectedSprintId) ?? null
  const activeSprint = sprints?.find((sprint) => sprint.isActive) ?? null

  const sprintNames = useMemo(() => {
    return new Map((sprints ?? []).map((sprint) => [sprint.id, sprint.name]))
  }, [sprints])

  const sprintTasks = useMemo(() => {
    if (!product || !selectedSprintId) return [] as Array<TaskDTO & { featureTitle: string; epicTitle: string }>
    const rows: Array<TaskDTO & { featureTitle: string; epicTitle: string }> = []
    for (const epic of product.epics) {
      for (const feature of epic.features) {
        for (const task of feature.tasks) {
          if (task.sprintId === selectedSprintId) {
            rows.push({ ...task, featureTitle: feature.title, epicTitle: epic.title })
          }
        }
      }
    }
    return rows.sort((a, b) => a.orderIndex - b.orderIndex)
  }, [product, selectedSprintId])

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
    await load()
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
    await load()
  }

  return (
    <div className="field flex min-h-dvh flex-col">
      <header className="border-b border-white/10 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Link href="/scrum" className="hover:text-foreground">
                Products
              </Link>
              <span>/</span>
              <span>{productName}</span>
            </div>
            <h1 className="mt-1 font-serif text-3xl tracking-tight">{productName}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {product ? (
              <Button
                variant="outline"
                onClick={() =>
                  setSpec({
                    kind: "product",
                    id: product.id,
                    title: product.name,
                    docPath: product.docPath,
                  })
                }
              >
                <FileText className="size-4" />
                Product spec
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => setCreating({ kind: "sprint" })}>
              <Plus className="size-4" />
              Sprint
            </Button>
          </div>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <aside className="border-b border-white/10 lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <div>
              <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Product backlog</p>
              <p className="text-xs text-muted-foreground">Master tree. Only tasks can enter a sprint.</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setCreating({ kind: "epic" })}>
              <Plus className="size-3.5" />
              Epic
            </Button>
          </div>
          <div className="flex gap-1 px-4 pb-3">
            <Button size="sm" variant={filter === "all" ? "secondary" : "ghost"} onClick={() => setFilter("all")}>
              All hierarchy
            </Button>
            <Button
              size="sm"
              variant={filter === "backlog" ? "secondary" : "ghost"}
              onClick={() => setFilter("backlog")}
            >
              Unassigned only
            </Button>
          </div>
          <div className="max-h-[42vh] overflow-auto px-3 pb-4 lg:max-h-[calc(100dvh-180px)]">
            {loading || !product ? (
              <p className="px-2 text-sm text-muted-foreground">Loading hierarchy…</p>
            ) : product.epics.length === 0 ? (
              <p className="px-2 text-sm text-muted-foreground">No epics yet. Add the first large module.</p>
            ) : (
              product.epics.map((epic) => (
                <EpicNode
                  key={epic.id}
                  epic={epic}
                  filter={filter}
                  open={openEpics[epic.id] ?? true}
                  openFeatures={openFeatures}
                  sprintNames={sprintNames}
                  activeSprint={activeSprint}
                  onToggle={() => setOpenEpics((state) => ({ ...state, [epic.id]: !(state[epic.id] ?? true) }))}
                  onToggleFeature={(id) =>
                    setOpenFeatures((state) => ({ ...state, [id]: !(state[id] ?? true) }))
                  }
                  onOpenSpec={setSpec}
                  onAddFeature={() => setCreating({ kind: "feature", parentId: epic.id })}
                  onAddTask={(featureId) => setCreating({ kind: "task", parentId: featureId })}
                  onAssign={(taskId) => {
                    if (!activeSprint) {
                      toast.error("Activate a sprint before pulling tasks from the product backlog")
                      return
                    }
                    void patchTask(taskId, { sprintId: activeSprint.id })
                  }}
                />
              ))
            )}
          </div>
        </aside>

        <section className="flex min-h-0 flex-col">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
            <div>
              <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Sprint backlog</p>
              <p className="text-sm text-muted-foreground">
                Kanban shows only tasks pulled into the selected sprint.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="h-8 rounded-lg border border-input bg-background px-2 text-sm"
                value={selectedSprintId ?? ""}
                onChange={(event) => setSelectedSprintId(event.target.value || null)}
                aria-label="Select sprint"
              >
                <option value="">No sprint selected</option>
                {(sprints ?? []).map((sprint) => (
                  <option key={sprint.id} value={sprint.id}>
                    {sprint.name}
                    {sprint.isActive ? " · active" : ""}
                  </option>
                ))}
              </select>
              {selectedSprint && !selectedSprint.isActive ? (
                <Button size="sm" variant="outline" onClick={() => void activateSprint(selectedSprint.id)}>
                  Make active
                </Button>
              ) : null}
            </div>
          </div>

          {selectedSprint ? (
            <div className="px-4 py-3 text-sm text-muted-foreground sm:px-6">
              <span className="text-foreground">{selectedSprint.name}</span>
              {selectedSprint.goal ? ` — ${selectedSprint.goal}` : ""}
              {selectedSprint.isActive ? " · MCP agents read this active sprint" : ""}
            </div>
          ) : (
            <div className="px-4 py-6 text-sm text-muted-foreground sm:px-6">
              Create a sprint, then pull unassigned tasks from the product backlog.
            </div>
          )}

          <div className="grid min-h-0 flex-1 gap-3 overflow-auto px-4 pb-6 sm:grid-cols-2 sm:px-6 xl:grid-cols-4">
            {TASK_STATUSES.map((status) => (
              <KanbanColumn
                key={status}
                status={status}
                tasks={sprintTasks.filter((task) => task.status === status)}
                onOpenSpec={setSpec}
                onMove={(taskId, next) => void patchTask(taskId, { status: next })}
                onReturn={(taskId) => void patchTask(taskId, { sprintId: null })}
                onDropTask={(taskId) => void patchTask(taskId, { status })}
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
          await load()
        }}
      />
      <SpecDrawer key={spec?.docPath ?? "none"} target={spec} onClose={() => setSpec(null)} />
    </div>
  )
}

function EpicNode({
  epic,
  filter,
  open,
  openFeatures,
  sprintNames,
  activeSprint,
  onToggle,
  onToggleFeature,
  onOpenSpec,
  onAddFeature,
  onAddTask,
  onAssign,
}: {
  epic: EpicDTO
  filter: TreeFilter
  open: boolean
  openFeatures: Record<string, boolean>
  sprintNames: Map<string, string>
  activeSprint: SprintDTO | null
  onToggle: () => void
  onToggleFeature: (id: string) => void
  onOpenSpec: (target: SpecTarget) => void
  onAddFeature: () => void
  onAddTask: (featureId: string) => void
  onAssign: (taskId: string) => void
}) {
  const features =
    filter === "backlog"
      ? epic.features
          .map((feature) => ({
            ...feature,
            tasks: feature.tasks.filter((task) => task.sprintId === null),
          }))
          .filter((feature) => feature.tasks.length > 0)
      : epic.features

  if (filter === "backlog" && features.length === 0) return null

  return (
    <div className="mb-2 rounded-2xl border border-white/8 bg-white/[0.02]">
      <div className="flex items-center gap-1 px-2 py-2">
        <button type="button" onClick={onToggle} className="grid size-7 place-items-center rounded-md hover:bg-white/5">
          {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
        </button>
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left text-sm font-medium"
          onClick={() => onOpenSpec({ kind: "epic", id: epic.id, title: epic.title, docPath: epic.docPath })}
        >
          {epic.title}
        </button>
        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] tracking-wide text-muted-foreground uppercase">
          {epic.status.replace("_", " ")}
        </span>
        <Button size="icon-xs" variant="ghost" aria-label={`Add feature to ${epic.title}`} onClick={onAddFeature}>
          <Plus className="size-3.5" />
        </Button>
      </div>
      {open
        ? features.map((feature) => (
            <FeatureNode
              key={feature.id}
              feature={feature}
              open={openFeatures[feature.id] ?? true}
              sprintNames={sprintNames}
              activeSprint={activeSprint}
              onToggle={() => onToggleFeature(feature.id)}
              onOpenSpec={onOpenSpec}
              onAddTask={() => onAddTask(feature.id)}
              onAssign={onAssign}
            />
          ))
        : null}
    </div>
  )
}

function FeatureNode({
  feature,
  open,
  sprintNames,
  activeSprint,
  onToggle,
  onOpenSpec,
  onAddTask,
  onAssign,
}: {
  feature: FeatureDTO
  open: boolean
  sprintNames: Map<string, string>
  activeSprint: SprintDTO | null
  onToggle: () => void
  onOpenSpec: (target: SpecTarget) => void
  onAddTask: () => void
  onAssign: (taskId: string) => void
}) {
  return (
    <div className="border-t border-white/6 px-2 py-1.5">
      <div className="flex items-center gap-1 pl-5">
        <button type="button" onClick={onToggle} className="grid size-7 place-items-center rounded-md hover:bg-white/5">
          {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
        </button>
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left text-sm"
          onClick={() =>
            onOpenSpec({ kind: "feature", id: feature.id, title: feature.title, docPath: feature.docPath })
          }
        >
          {feature.title}
        </button>
        <Button size="icon-xs" variant="ghost" aria-label={`Add task to ${feature.title}`} onClick={onAddTask}>
          <Plus className="size-3.5" />
        </Button>
      </div>
      {open
        ? feature.tasks.map((task) => (
            <div key={task.id} className="mt-1 ml-12 flex items-start gap-2 rounded-xl px-2 py-1.5 hover:bg-white/[0.03]">
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => onOpenSpec({ kind: "task", id: task.id, title: task.title, docPath: task.docPath })}
              >
                <p className="truncate text-sm">{task.title}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {task.sprintId
                    ? `Assigned to ${sprintNames.get(task.sprintId) ?? "sprint"}`
                    : "In product backlog"}
                  {` · ${STATUS_LABEL[task.status]}`}
                </p>
              </button>
              {task.sprintId === null ? (
                <Button
                  size="xs"
                  variant="outline"
                  disabled={!activeSprint}
                  onClick={() => onAssign(task.id)}
                >
                  To sprint
                </Button>
              ) : null}
            </div>
          ))
        : null}
    </div>
  )
}

function KanbanColumn({
  status,
  tasks,
  onOpenSpec,
  onMove,
  onReturn,
  onDropTask,
}: {
  status: (typeof TASK_STATUSES)[number]
  tasks: Array<TaskDTO & { featureTitle: string; epicTitle: string }>
  onOpenSpec: (target: SpecTarget) => void
  onMove: (taskId: string, status: (typeof TASK_STATUSES)[number]) => void
  onReturn: (taskId: string) => void
  onDropTask: (taskId: string) => void
}) {
  return (
    <div
      className="flex min-h-[280px] flex-col rounded-2xl border border-white/10 bg-white/[0.02] p-3"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        const taskId = event.dataTransfer.getData("text/task-id")
        if (taskId) onDropTask(taskId)
      }}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium">{STATUS_LABEL[status]}</h2>
        <span className="text-xs text-muted-foreground">{tasks.length}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2">
        {tasks.map((task) => (
          <article
            key={task.id}
            draggable
            onDragStart={(event) => event.dataTransfer.setData("text/task-id", task.id)}
            className="rounded-xl border border-white/10 bg-[#181b22] p-3"
          >
            <button
              type="button"
              className="w-full text-left"
              onClick={() => onOpenSpec({ kind: "task", id: task.id, title: task.title, docPath: task.docPath })}
            >
              <p className="text-sm leading-snug">{task.title}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {task.epicTitle} · {task.featureTitle}
              </p>
            </button>
            <div className="mt-3 flex flex-wrap gap-1">
              {TASK_STATUSES.filter((item) => item !== task.status).map((item) => (
                <Button key={item} size="xs" variant="ghost" onClick={() => onMove(task.id, item)}>
                  {STATUS_LABEL[item]}
                </Button>
              ))}
              <Button size="xs" variant="outline" onClick={() => onReturn(task.id)}>
                <Undo2 className="size-3" />
                Product backlog
              </Button>
            </div>
          </article>
        ))}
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
  product: ProductDTO | null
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
        response = await fetch("/api/scrum/sprints", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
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
