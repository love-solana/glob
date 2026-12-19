"use client"

import Link from "next/link"
import { X } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { MarkdownView } from "@/components/notebook/renderers"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  TASK_STATUSES,
  epicColor,
  formatDuration,
  type SprintDTO,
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
      body: JSON.stringify(body),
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

        <div className="min-h-0 flex-1 overflow-auto">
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
                  <p className="mt-1.5 font-mono text-lg">{formatDuration(task.durationMinutes)}</p>
                </div>
                <div className="flex items-end justify-end gap-2">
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
