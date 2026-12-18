"use client"

import { useState } from "react"
import { toast } from "sonner"
import { createNote, fetchSource } from "@/lib/actions"
import { PALETTE } from "@/lib/palette"
import type { NoteDTO, NoteKind } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Swatches } from "@/components/swatches"

export function ImportDialog({
  open,
  onOpenChange,
  projectId,
  position,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  position: () => { x: number; y: number }
  onCreated: (note: NoteDTO) => void
}) {
  const [title, setTitle] = useState("")
  const [url, setUrl] = useState("")
  const [content, setContent] = useState("")
  const [kind, setKind] = useState<NoteKind>("markdown")
  const [color, setColor] = useState<string>(PALETTE[1].value)
  const [pulling, setPulling] = useState(false)
  const [saving, setSaving] = useState(false)

  function reset() {
    setTitle("")
    setUrl("")
    setContent("")
    setKind("markdown")
    setColor(PALETTE[1].value)
  }

  async function pull() {
    setPulling(true)
    const result = await fetchSource(url)
    setPulling(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setContent(result.data.content)
    setKind(result.data.kind)
    if (!title.trim()) setTitle(result.data.title)
  }

  async function save() {
    const nextTitle = title.trim() || "Untitled"
    if (!content.trim()) {
      toast.error("Paste something, or pull it from a link.")
      return
    }
    setSaving(true)
    const spot = position()
    const result = await createNote({
      projectId,
      title: nextTitle,
      content,
      kind,
      color,
      sourceUrl: url,
      x: spot.x,
      y: spot.y,
    })
    setSaving(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    onCreated(result.data)
    reset()
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Bring a source in"
      description="Paste markdown, a mermaid diagram, or SVG. A link can be pulled in as text."
      className="w-[min(560px,calc(100vw-2rem))]"
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Title"
          aria-label="Title"
          dir="auto"
        />
        <div className="flex gap-2">
          <Input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://…"
            aria-label="Source URL"
            dir="ltr"
            className="text-left"
          />
          <Button type="button" variant="outline" disabled={pulling || !url.trim()} onClick={() => void pull()}>
            {pulling ? "Pulling" : "Pull"}
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
          {(
            [
              ["markdown", "Note"],
              ["mermaid", "Diagram"],
              ["svg", "Drawing"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setKind(id)}
              className={`h-8 rounded-lg text-sm ${kind === id ? "bg-background text-foreground" : "text-muted-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <Swatches value={color} onChange={setColor} />
        <Textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="Paste the note here"
          aria-label="Content"
          dir="auto"
          className="min-h-48 font-mono text-[13px]"
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving" : "Add circle"}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
