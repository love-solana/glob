"use client"

import Link from "next/link"
import { Bot, User, X } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ActorBadge } from "@/components/scrum/actor-badge"
import { MarkdownView } from "@/components/notebook/renderers"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { actorPayload, writeActorPreference } from "@/lib/actor-client"
import {
  TASK_STATUSES,
  epicColor,
  formatDuration,
  type ActorKind,
  type SprintDTO,
  type TaskActivityDTO,
  type TaskDetailDTO,
} from "@/lib/scrum"

const STATUS_LABEL: Record<(typeof TASK_STATUSES)[number], string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  REVIEW: "Review",
  DONE: "Done",
}

export function TaskDrawer({
  taskId,
  sprints,
  onClose,
  onChanged,
}: {
  taskId: string | null
  sprints: SprintDTO[]
  onClose: () => void
  onChanged: () => Promise<void> | void
}) {
  const [task, setTask] = useState<TaskDetailDTO | null>(null)
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [saved, setSaved] = useState("")
  const [mode, setMode] = useState<"edit" | "preview">("preview")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [logMinutes, setLogMinutes] = useState("15")

  useEffect(() => {
    if (!taskId) return
    let cancelled = false
    void Promise.all([
      fetch(`/api/scrum/tasks/${taskId}`).then(async (response) => {
        const payload = (await response.json()) as { task?: TaskDetailDTO; error?: string }
        if (!response.ok || !payload.task) throw new Error(payload.error ?? "Could not load task")
        return payload.task
      }),
    ])
      .then(async ([next]) => {
        const specResponse = await fetch(`/api/scrum/docs?docPath=${encodeURIComponent(next.docPath)}`)
        const spec = (await specResponse.json()) as { content?: string; error?: string }
        if (!specResponse.ok) throw new Error(spec.error ?? "Could not read spec")
        if (cancelled) return
        setTask(next)
        setTitle(next.title)
        setContent(spec.content ?? "")
        setSaved(spec.content ?? "")
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "Could not load task")
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [taskId])

  if (!taskId) return null

  const activeSprint = sprints.find((sprint) => sprint.isActive) ?? null
  const dirty = content !== saved
  const color = task ? epicColor(task.epicId) : "#e08a4f"

  async function patch(body: Record<string, unknown>) {
    if (!taskId) return
    const response = await fetch(`/api/scrum/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        "status" in body || "logMinutes" in body || "actorType" in body ? { ...actorPayload(), ...body } : body,
      ),
    })
    const payload = (await response.json()) as { error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not update task")
      return false
    }
    const detail = await fetch(`/api/scrum/tasks/${taskId}`)
    const next = (await detail.json()) as { task?: TaskDetailDTO }
    if (next.task) {
      setTask(next.task)
      setTitle(next.task.title)
    }
    await onChanged()
    return true
  }

  async function saveTitle() {
    if (!task || title.trim() === task.title) return
    await patch({ title: title.trim() })
  }

  async function assignActor(actorType: ActorKind) {
    if (!task) return
    const actorName = actorType === "agent" ? (task.actorType === "agent" ? task.actorName : "Grok") : "Human"
    writeActorPreference({ actorType, actorName })
    await patch({ actorType, actorName })
  }

  async function saveSpec() {
    if (!task) return
    setSaving(true)
    try {
      const response = await fetch("/api/scrum/docs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docPath: task.docPath, content }),
      })
      const payload = (await response.json()) as { error?: string }
      if (!response.ok) {
        toast.error(payload.error ?? "Could not save spec")
        return
      }
      setSaved(content)
      toast.success("Spec saved")
    } catch {
      toast.error("Could not save spec")
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!task) return
    const response = await fetch(`/api/scrum/tasks/${task.id}`, { method: "DELETE" })
    const payload = (await response.json()) as { error?: string }
    if (!response.ok) {
      toast.error(payload.error ?? "Could not delete task")
      return
    }
    await onChanged()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button type="button" aria-label="Close task" className="absolute inset-0 bg-[#07080b]/55" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl flex-col border-l border-border bg-[#16181e] shadow-[-24px_0_80px_rgba(0,0,0,0.35)]">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Task</p>
            {task ? (
              <Link
                href={`/epics/${task.epicId}`}
                className="mt-2 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium"
                style={{ background: `${color}22`, color }}
              >
                {task.epicTitle}
              </Link>
            ) : null}
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={() => void saveTitle()}
              className="mt-3 h-auto border-0 bg-transparent px-0 font-serif text-2xl tracking-tight"
              dir="auto"
              aria-label="Task title"
            />
            {task ? (
              <p dir="auto" className="mt-1 truncate text-sm text-muted-foreground">
                {task.featureTitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="quiet-scroll min-h-0 flex-1 overflow-auto">
          {loading || !task ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">Loading task…</p>
          ) : (
            <>
              <div className="grid gap-4 border-b border-border px-5 py-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1.5 block text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Status</span>
                  <select
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none"
                    value={task.status}
                    onChange={(event) => void patch({ status: event.target.value })}
                  >
                    {TASK_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABEL[status]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Sprint</span>
                  <select
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none"
                    value={task.sprintId ?? ""}
                    onChange={(event) => void patch({ sprintId: event.target.value || null })}
                  >
                    <option value="">Product backlog</option>
                    {sprints.map((sprint) => (
                      <option key={sprint.id} value={sprint.id}>
                        {sprint.name}
                        {sprint.isActive ? " · active" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <div>
                  <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Time logged</p>
                  <p className="mt-1.5 flex items-center gap-2 font-mono text-lg">
                    <ActorBadge actorType={task.actorType} actorName={task.actorName} />
                    {formatDuration(task.durationMinutes)}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      value={logMinutes}
                      onChange={(event) => setLogMinutes(event.target.value)}
                      className="h-8 w-20"
                      inputMode="numeric"
                      aria-label="Minutes to log"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const minutes = Number(logMinutes)
                        if (!Number.isFinite(minutes) || minutes < 1) {
                          toast.error("Enter minutes to log")
                          return
                        }
                        void patch({ logMinutes: Math.trunc(minutes) })
                      }}
                    >
                      Log time
                    </Button>
                  </div>
                </div>
                <div>
                  <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Handled by</p>
                  <div className="mt-1.5 flex gap-2">
                    <ActorToggle
                      active={task.actorType === "human"}
                      label="Human"
                      icon="human"
                      onClick={() => void assignActor("human")}
                    />
                    <ActorToggle
                      active={task.actorType === "agent"}
                      label="Agent"
                      icon="agent"
                      onClick={() => void assignActor("agent")}
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">{task.actorName}</p>
                </div>
                <div className="flex items-end justify-end gap-2 sm:col-span-2">
                  {activeSprint && task.sprintId !== activeSprint.id ? (
                    <Button size="sm" onClick={() => void patch({ sprintId: activeSprint.id })}>
                      Move to sprint
                    </Button>
                  ) : null}
                  {task.sprintId ? (
                    <Button size="sm" variant="outline" onClick={() => void patch({ sprintId: null })}>
                      Return to backlog
                    </Button>
                  ) : null}
                </div>
              </div>

              <ActivityTimeline activities={task.activities ?? []} />

              <div className="flex items-center gap-2 border-b border-border px-5 py-2">
                <Button size="sm" variant={mode === "edit" ? "secondary" : "ghost"} onClick={() => setMode("edit")}>
                  Edit
                </Button>
                <Button size="sm" variant={mode === "preview" ? "secondary" : "ghost"} onClick={() => setMode("preview")}>
                  Preview
                </Button>
                <div className="ml-auto flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => void remove()}>
                    Delete
                  </Button>
                  <Button size="sm" onClick={() => void saveSpec()} disabled={!dirty || saving}>
                    {saving ? "Saving" : dirty ? "Save spec" : "Saved"}
                  </Button>
                </div>
              </div>

              <div className="p-5">
                {mode === "edit" ? (
                  <Textarea
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    className="spec-edit min-h-[calc(100dvh-420px)] border-white/10 bg-[#101114] font-mono text-[13px] leading-relaxed text-[#f4efe6]"
                    dir="auto"
                    aria-label="Markdown spec"
                  />
                ) : (
                  <div className="spec-preview rounded-2xl border border-white/10 bg-[#101114] px-5 py-4">
                    <MarkdownView content={content} title={task.title} />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  )
}

function ActorToggle({
  active,
  label,
  icon,
  onClick,
}: {
  active: boolean
  label: string
  icon: ActorKind
  onClick: () => void
}) {
  const Icon = icon === "agent" ? Bot : User
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs ${
        active ? "border-white/20 bg-white/[0.06] text-foreground" : "border-white/10 text-muted-foreground hover:border-white/20"
      }`}
    >
      <Icon className="size-3.5" />
      {label}
    </button>
  )
}

function ActivityTimeline({ activities }: { activities: TaskActivityDTO[] }) {
  if (!activities.length) {
    return (
      <div className="border-b border-border px-5 py-4">
        <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Activity</p>
        <p className="mt-2 text-sm text-muted-foreground">No status changes yet.</p>
      </div>
    )
  }

  return (
    <div className="border-b border-border px-5 py-4">
      <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Activity</p>
      <ol className="mt-3 space-y-3">
        {[...activities].reverse().map((activity) => (
          <li key={activity.id} className="flex items-start gap-3">
            <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#e08a4f]" />
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                {activityLabel(activity)}
                <span className="text-muted-foreground"> · {activity.actorName}</span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{formatActivityTime(activity.timestamp)}</p>
            </div>
            <ActorBadge actorType={activity.actorType} actorName={activity.actorName} />
          </li>
        ))}
      </ol>
    </div>
  )
}

function activityLabel(activity: TaskActivityDTO) {
  if (activity.kind === "TIME") return `Logged ${formatDuration(activity.durationMinutes)}`
  if (activity.kind === "ASSIGN") return `Assigned to ${activity.actorType === "agent" ? "agent" : "human"}`
  const from = activity.fromStatus ? STATUS_LABEL[activity.fromStatus] : "—"
  const to = activity.toStatus ? STATUS_LABEL[activity.toStatus] : "—"
  return `${from} → ${to}`
}

function formatActivityTime(value: string) {
  const date = new Date(value)
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
}
