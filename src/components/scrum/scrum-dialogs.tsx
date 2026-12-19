"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { SprintDTO } from "@/lib/scrum"

export type CreateKind = "epic" | "feature" | "task" | "sprint"
export type ItemKind = "epic" | "feature" | "task"
export type ItemRef = { kind: ItemKind; id: string; title: string }

function itemPath(item: { kind: ItemKind; id: string }) {
  if (item.kind === "epic") return `/api/scrum/epics/${item.id}`
  if (item.kind === "feature") return `/api/scrum/features/${item.id}`
  return `/api/scrum/tasks/${item.id}`
}

export function CreateDialog({
  creating,
  productId,
  onClose,
  onCreated,
}: {
  creating: { kind: CreateKind; parentId?: string } | null
  productId: string
  onClose: () => void
  onCreated: () => Promise<void> | void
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
      description: "A small coding unit. It starts in the product backlog.",
      placeholder: "Implement k transport equation",
    },
    sprint: {
      title: "New sprint",
      description: "A timebox. Only tasks can be pulled into the sprint.",
      placeholder: "Sprint 1",
    },
  }

  async function submit() {
    if (!creating) return
    setPending(true)
    try {
      let response: Response
      if (creating.kind === "epic") {
        response = await fetch("/api/scrum/epics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, title }),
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
            productId,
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

export function RenameDialog({
  item,
  onClose,
  onRenamed,
}: {
  item: ItemRef | null
  onClose: () => void
  onRenamed: (title: string) => Promise<void> | void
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
        <Input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="New name" dir="auto" autoFocus />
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

export function DeleteDialog({
  item,
  onClose,
  onDeleted,
}: {
  item: ItemRef | null
  onClose: () => void
  onDeleted: () => Promise<void> | void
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

export function SprintEditDialog({
  sprint,
  onClose,
  onSaved,
}: {
  sprint: SprintDTO | null
  onClose: () => void
  onSaved: () => Promise<void> | void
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
        <Textarea value={goal} onChange={(event) => setGoal(event.target.value)} aria-label="Sprint goal" className="min-h-20" />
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
