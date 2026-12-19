"use client"

import Link from "next/link"
import { ChevronDown, ChevronRight, Plus } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { CreateDialog, DeleteDialog, RenameDialog, type ItemRef } from "@/components/scrum/scrum-dialogs"
import { SpecDrawer } from "@/components/scrum/spec-drawer"
import { TaskDrawer } from "@/components/scrum/task-drawer"
import { Button } from "@/components/ui/button"
import {
  epicColor,
  formatDuration,
  type FeatureSummaryDTO,
  type SpecTarget,
  type SprintDTO,
  type TaskDTO,
} from "@/lib/scrum"

type EpicPayload = {
  epic: {
    id: string
    productId: string
    title: string
    docPath: string
    product: { id: string; name: string }
  }
  features: FeatureSummaryDTO[]
  total: number
  taskCount: number
  doneCount: number
}

export function EpicView({ epicId }: { epicId: string }) {
  const [data, setData] = useState<EpicPayload | null>(null)
  const [features, setFeatures] = useState<FeatureSummaryDTO[]>([])
  const [openFeature, setOpenFeature] = useState<string | null>(null)
  const [tasksByFeature, setTasksByFeature] = useState<Record<string, TaskDTO[]>>({})
  const [sprints, setSprints] = useState<SprintDTO[]>([])
  const [creating, setCreating] = useState<{ kind: "feature" | "task"; parentId?: string } | null>(null)
  const [renaming, setRenaming] = useState<ItemRef | null>(null)
  const [deleting, setDeleting] = useState<ItemRef | null>(null)
  const [spec, setSpec] = useState<SpecTarget | null>(null)
  const [openTask, setOpenTask] = useState<string | null>(null)

  async function load() {
    const response = await fetch(`/api/scrum/epics/${epicId}?limit=40`)
    const payload = (await response.json()) as EpicPayload & { error?: string }
    if (!response.ok) throw new Error(payload.error ?? "Could not load epic")
    setData(payload)
    setFeatures(payload.features)
  }

  useEffect(() => {
    let cancelled = false
    void fetch(`/api/scrum/epics/${epicId}?limit=40`)
      .then(async (response) => {
        const payload = (await response.json()) as EpicPayload & { error?: string }
        if (!response.ok) throw new Error(payload.error ?? "Could not load epic")
        const sprintResponse = await fetch(`/api/scrum/sprints?productId=${encodeURIComponent(payload.epic.productId)}`)
        const sprintPayload = (await sprintResponse.json()) as { sprints?: SprintDTO[] }
        return { payload, nextSprints: sprintPayload.sprints ?? [] }
      })
      .then(({ payload, nextSprints }) => {
        if (cancelled) return
        setData(payload)
        setFeatures(payload.features)
        setSprints(nextSprints)
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not load epic")
      })
    return () => {
      cancelled = true
    }
  }, [epicId])

  async function loadTasks(featureId: string) {
    const response = await fetch(`/api/scrum/features/${featureId}?limit=40`)
    const payload = (await response.json()) as { tasks?: TaskDTO[]; error?: string }
    if (!response.ok) throw new Error(payload.error ?? "Could not load tasks")
    setTasksByFeature((current) => ({ ...current, [featureId]: payload.tasks ?? [] }))
  }

  const color = epicColor(epicId)
  const ratio = data?.taskCount ? Math.round((data.doneCount / data.taskCount) * 100) : 0

  return (
    <div className="quiet-scroll h-full overflow-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl">
        {data ? (
          <>
            <Link href={`/scrum/${data.epic.productId}`} className="text-sm text-muted-foreground hover:text-foreground">
              Back to overview
            </Link>
            <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: `${color}22`, color }}>
                  Epic
                </span>
                <h2 dir="auto" className="mt-3 font-serif text-4xl tracking-tight">
                  {data.epic.title}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {data.doneCount}/{data.taskCount} tasks complete
                </p>
                <div className="mt-4 h-1.5 w-56 overflow-hidden rounded-full bg-white/8">
                  <div className="h-full rounded-full" style={{ width: `${ratio}%`, background: color }} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => setSpec({ kind: "epic", id: data.epic.id, title: data.epic.title, docPath: data.epic.docPath })}
                >
                  Spec
                </Button>
                <Button variant="outline" onClick={() => setRenaming({ kind: "epic", id: data.epic.id, title: data.epic.title })}>
                  Rename
                </Button>
                <Button variant="ghost" onClick={() => setDeleting({ kind: "epic", id: data.epic.id, title: data.epic.title })}>
                  Delete
                </Button>
                <Button onClick={() => setCreating({ kind: "feature", parentId: data.epic.id })}>
                  <Plus className="size-4" />
                  New feature
                </Button>
              </div>
            </div>

            <div className="mt-8 space-y-3">
              {features.map((feature) => {
                const open = openFeature === feature.id
                const tasks = tasksByFeature[feature.id] ?? []
                return (
                  <section key={feature.id} className="rounded-2xl border border-white/10 bg-white/[0.03]">
                    <div className="flex items-center gap-2 px-4 py-3">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        onClick={() => {
                          const next = open ? null : feature.id
                          setOpenFeature(next)
                          if (next) void loadTasks(feature.id).catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Could not load tasks"))
                        }}
                      >
                        {open ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
                        <span dir="auto" className="truncate font-medium">
                          {feature.title}
                        </span>
                        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                          {feature.doneCount}/{feature.taskCount}
                        </span>
                      </button>
                      <Button size="sm" variant="ghost" onClick={() => setCreating({ kind: "task", parentId: feature.id })}>
                        Task
                      </Button>
                    </div>
                    {open ? (
                      <div className="border-t border-white/8 px-2 py-2">
                        {tasks.map((task) => (
                          <button
                            key={task.id}
                            type="button"
                            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/[0.04]"
                            onClick={() => setOpenTask(task.id)}
                          >
                            <span dir="auto" className="min-w-0 flex-1 truncate">
                              {task.title}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">{formatDuration(task.durationMinutes)}</span>
                          </button>
                        ))}
                        {tasks.length === 0 ? <p className="px-3 py-2 text-sm text-muted-foreground">No tasks yet.</p> : null}
                      </div>
                    ) : null}
                  </section>
                )
              })}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Loading epic…</p>
        )}
      </div>

      <CreateDialog
        creating={creating}
        productId={data?.epic.productId ?? ""}
        onClose={() => setCreating(null)}
        onCreated={async () => {
          const parent = creating?.parentId
          setCreating(null)
          await load()
          if (parent) await loadTasks(parent)
        }}
      />
      <RenameDialog
        item={renaming}
        onClose={() => setRenaming(null)}
        onRenamed={async () => {
          setRenaming(null)
          await load()
        }}
      />
      <DeleteDialog
        item={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={async () => {
          const productId = data?.epic.productId
          setDeleting(null)
          if (productId) window.location.href = `/scrum/${productId}`
        }}
      />
      <SpecDrawer key={spec?.docPath ?? "spec"} target={spec} onClose={() => setSpec(null)} />
      {openTask ? (
        <TaskDrawer
          key={openTask}
          taskId={openTask}
          sprints={sprints}
          onClose={() => setOpenTask(null)}
          onChanged={async () => {
            await load()
            if (openFeature) await loadTasks(openFeature)
          }}
        />
      ) : null}
    </div>
  )
}
