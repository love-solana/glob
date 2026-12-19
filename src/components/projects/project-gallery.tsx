"use client"

import { Menu } from "@base-ui/react/menu"
import { MoreHorizontal, Plus } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { createProject, deleteProject, updateProject } from "@/lib/actions"
import { formatWhen, PALETTE } from "@/lib/palette"
import type { ProjectCard } from "@/lib/types"
import { Mark } from "@/components/mark"
import { Swatches } from "@/components/swatches"
import { InstallButton } from "@/components/pwa"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export function ProjectGallery({ projects }: { projects: ProjectCard[] }) {
  const router = useRouter()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<ProjectCard | null>(null)
  const [removing, setRemoving] = useState<ProjectCard | null>(null)

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Mark className="size-5" />
            <span className="text-[11px] tracking-[0.22em] uppercase">Notebook</span>
          </div>
          <h1 className="mt-3 font-serif text-5xl tracking-tight sm:text-6xl">Glob</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
            Projects are fields of circles. Open one to read the note inside — prose, a diagram, or a drawing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <InstallButton />
          <Link
            href="/scrum"
            className="inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-sm hover:bg-muted"
          >
            Scrum
          </Link>
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            New project
          </Button>
        </div>
      </div>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => (
          <article
            key={project.id}
            className="group relative flex min-h-[280px] cursor-pointer flex-col overflow-hidden rounded-3xl border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.015))] transition duration-200 hover:-translate-y-0.5 hover:border-white/20"
            onClick={() => router.push(`/p/${project.id}`)}
          >
            <span
              aria-hidden
              className="absolute top-7 left-0 h-10 w-[2px]"
              style={{ background: project.accent }}
            />
            <div className="relative h-36">
              <Constellation colors={project.colors.length ? project.colors : [project.accent]} />
              <Menu.Root>
                <Menu.Trigger
                  aria-label={`Actions for ${project.name}`}
                  onClick={(event) => event.stopPropagation()}
                  className="absolute top-3 right-3 grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-white/5 hover:text-foreground"
                >
                  <MoreHorizontal className="size-4" />
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
                    <Menu.Popup className="min-w-36 rounded-xl border border-border bg-[#1c1f27] p-1 text-sm shadow-xl outline-none">
                      <Menu.Item
                        className="cursor-default rounded-lg px-2.5 py-1.5 outline-none data-[highlighted]:bg-muted"
                        onClick={(event) => {
                          event.stopPropagation()
                          setEditing(project)
                        }}
                      >
                        Rename
                      </Menu.Item>
                      <Menu.Item
                        className="cursor-default rounded-lg px-2.5 py-1.5 text-[#e7a096] outline-none data-[highlighted]:bg-muted"
                        onClick={(event) => {
                          event.stopPropagation()
                          setRemoving(project)
                        }}
                      >
                        Delete
                      </Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </div>
            <div className="flex flex-1 flex-col px-5 pb-5">
              <h2 dir="auto" className="font-serif text-[1.7rem] leading-tight tracking-tight">
                {project.name}
              </h2>
              <p dir="auto" className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                {project.summary || "No summary yet."}
              </p>
              <div className="mt-auto flex items-center justify-between pt-5 text-xs text-muted-foreground">
                <span>
                  {project.noteCount} {project.noteCount === 1 ? "circle" : "circles"}
                </span>
                <span>{formatWhen(project.updatedAt)}</span>
              </div>
            </div>
          </article>
        ))}

        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex min-h-[280px] flex-col justify-end rounded-3xl border border-dashed border-white/15 p-5 text-left transition hover:border-[#e08a4f]/60 hover:bg-white/[0.02]"
        >
          <Plus className="mb-4 size-5 text-[#e08a4f]" />
          <span className="font-serif text-[1.7rem] tracking-tight">New project</span>
          <span className="mt-2 text-sm text-muted-foreground">A fresh field for the next set of notes.</span>
        </button>
      </div>

      <ProjectForm
        open={creating || editing !== null}
        mode={editing ? "edit" : "create"}
        initial={editing}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false)
            setEditing(null)
          }
        }}
        onCreated={(id) => router.push(`/p/${id}`)}
      />

      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title="Delete this project?"
        description={removing ? `${removing.name} and every circle inside it will be removed.` : ""}
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRemoving(null)}>
            Keep
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (!removing) return
              void deleteProject(removing.id).then((result) => {
                if (!result.ok) {
                  toast.error(result.error)
                  return
                }
                setRemoving(null)
                router.refresh()
              })
            }}
          >
            Delete
          </Button>
        </div>
      </Dialog>
    </div>
  )
}

function ProjectForm({
  open,
  mode,
  initial,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  mode: "create" | "edit"
  initial: ProjectCard | null
  onOpenChange: (open: boolean) => void
  onCreated: (id: string) => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={mode === "create" ? "New project" : "Rename project"}
      description="A project is the field. Circles land on it afterwards."
    >
      {open ? (
        <ProjectFormFields
          mode={mode}
          initial={initial}
          onOpenChange={onOpenChange}
          onCreated={onCreated}
        />
      ) : null}
    </Dialog>
  )
}

function ProjectFormFields({
  mode,
  initial,
  onOpenChange,
  onCreated,
}: {
  mode: "create" | "edit"
  initial: ProjectCard | null
  onOpenChange: (open: boolean) => void
  onCreated: (id: string) => void
}) {
  const router = useRouter()
  const [name, setName] = useState(initial?.name ?? "")
  const [summary, setSummary] = useState(initial?.summary ?? "")
  const [accent, setAccent] = useState(initial?.accent ?? PALETTE[0].value)
  const [pending, setPending] = useState(false)

  async function submit() {
    setPending(true)
    if (mode === "create") {
      const result = await createProject({ name, summary, accent })
      setPending(false)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      onOpenChange(false)
      onCreated(result.data.id)
      return
    }
    if (!initial) return
    const result = await updateProject({ id: initial.id, name, summary, accent })
    setPending(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    onOpenChange(false)
    router.refresh()
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Project name" aria-label="Project name" dir="auto" autoFocus />
      <Textarea
        value={summary}
        onChange={(event) => setSummary(event.target.value)}
        placeholder="What is this field about?"
        aria-label="Summary"
        dir="auto"
        className="min-h-20"
      />
      <Swatches value={accent} onChange={setAccent} />
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving" : mode === "create" ? "Create" : "Save"}
        </Button>
      </div>
    </form>
  )
}

function Constellation({ colors }: { colors: string[] }) {
  const points = colors.slice(0, 7).map((color, index) => {
    const angle = index * 2.399963
    const radius = 16 + (index % 4) * 14
    return {
      color,
      x: 128 + Math.cos(angle) * radius,
      y: 74 + Math.sin(angle) * radius * 0.72,
      r: index === 0 ? 7 : 4.5,
    }
  })

  return (
    <svg viewBox="0 0 256 144" className="h-full w-full" aria-hidden>
      {points.map((point, index) => {
        const next = points[index + 1]
        if (!next) return null
        return (
          <line
            key={`${point.x}-${next.x}`}
            x1={point.x}
            y1={point.y}
            x2={next.x}
            y2={next.y}
            stroke="rgba(244,239,230,0.18)"
            strokeWidth="1"
          />
        )
      })}
      {points.map((point) => (
        <circle key={`${point.color}-${point.x}`} cx={point.x} cy={point.y} r={point.r} fill={point.color} />
      ))}
    </svg>
  )
}
