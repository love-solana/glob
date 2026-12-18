"use client"

import { useEffect, useRef, useState } from "react"
import { FileText, Pencil, Spline, Trash2, Waypoints, X } from "lucide-react"
import { toast } from "sonner"
import { deleteNote, updateNote } from "@/lib/actions"
import { formatWhen } from "@/lib/palette"
import type { NoteDTO, NoteKind } from "@/lib/types"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Swatches } from "@/components/swatches"
import { MarkdownView, MermaidView, SvgView } from "@/components/notebook/renderers"

const KINDS: { id: NoteKind; label: string; hint: string; icon: typeof FileText }[] = [
  { id: "markdown", label: "Note", hint: "Prose, lists, tables, and math.", icon: FileText },
  { id: "mermaid", label: "Diagram", hint: "A chart written as text.", icon: Waypoints },
  { id: "svg", label: "Drawing", hint: "SVG markup, shown as a picture.", icon: Spline },
]

export function NoteReader({
  note,
  onChange,
  onDelete,
  onClose,
}: {
  note: NoteDTO
  onChange: (note: NoteDTO) => void
  onDelete: (id: string) => void
  onClose: () => void
}) {
  const [title, setTitle] = useState(note.title)
  const [content, setContent] = useState(note.content)
  const [kind, setKind] = useState<NoteKind>(note.kind)
  const [color, setColor] = useState(note.color)
  const [sourceUrl, setSourceUrl] = useState(note.sourceUrl)
  const [editing, setEditing] = useState(note.content.trim() === "")
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const [confirming, setConfirming] = useState(false)
  const [removing, setRemoving] = useState(false)
  const dirty = useRef(false)
  const version = useRef(0)
  const onChangeRef = useRef(onChange)
  const snapshot = useRef({ title, content, kind, color, sourceUrl })

  useEffect(() => {
    onChangeRef.current = onChange
    snapshot.current = { title, content, kind, color, sourceUrl }
  })

  function touch() {
    version.current += 1
    dirty.current = true
  }

  async function persist(silent = false) {
    if (!dirty.current) return
    const stamp = version.current
    const payload = snapshot.current
    if (!silent) setStatus("saving")
    const result = await updateNote({ id: note.id, ...payload })
    if (stamp !== version.current) return
    dirty.current = false
    if (!result.ok) {
      if (!silent) {
        setStatus("error")
        toast.error(result.error)
      }
      return
    }
    if (!silent) setStatus("saved")
    onChangeRef.current({ ...result.data, x: note.x, y: note.y })
  }

  useEffect(() => {
    if (!dirty.current) return
    const handle = window.setTimeout(() => {
      void persist()
    }, 700)
    return () => window.clearTimeout(handle)
    // persist reads refs; the fields above are the save inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, content, kind, color, sourceUrl])

  useEffect(() => {
    return () => {
      if (dirty.current) void persist(true)
    }
    // Flush the note that is leaving.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function remove() {
    setRemoving(true)
    const result = await deleteNote(note.id)
    setRemoving(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    dirty.current = false
    onDelete(note.id)
  }

  const sourceHref = safeHttp(sourceUrl)
  const KindIcon = KINDS.find((item) => item.id === kind)?.icon ?? FileText

  return (
    <aside className="flex h-full min-h-0 flex-col bg-paper text-paper-ink shadow-[-24px_0_60px_rgba(0,0,0,0.28)]">
      <div className="flex items-center justify-between gap-3 border-b border-paper-ink/10 px-5 py-3">
        <div className="flex items-center gap-2 text-[11px] tracking-[0.16em] text-paper-muted uppercase">
          <KindIcon className="size-3.5" />
          {kind}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEditing((value) => !value)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm text-paper-ink hover:bg-paper-ink/5"
          >
            <Pencil className="size-3.5" />
            {editing ? "Reading" : "Edit"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label="Delete circle"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm text-[#8a3b32] hover:bg-[#8a3b32]/10"
          >
            <Trash2 className="size-3.5" />
            Delete
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close note"
            className="grid size-8 place-items-center rounded-lg text-paper-ink hover:bg-paper-ink/5"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="paper-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <input
          dir="auto"
          value={title}
          aria-label="Note title"
          onChange={(event) => {
            touch()
            setTitle(event.target.value)
          }}
          className="w-full bg-transparent font-serif text-[2rem] leading-none tracking-tight text-paper-ink outline-none placeholder:text-paper-ink/30"
          placeholder="Untitled"
        />
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Swatches
            surface="paper"
            value={color}
            onChange={(next) => {
              touch()
              setColor(next)
            }}
          />
          <span className="text-xs text-paper-muted">
            {status === "saving" ? "Saving" : status === "saved" ? "Saved" : status === "error" ? "Not saved" : `Edited ${formatWhen(note.updatedAt)}`}
          </span>
        </div>

        {editing ? (
          <div className="mt-5 space-y-3">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-paper-ink/5 p-1">
              {KINDS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    touch()
                    setKind(item.id)
                  }}
                  className={`h-8 rounded-lg text-sm ${kind === item.id ? "bg-paper text-paper-ink shadow-sm" : "text-paper-muted"}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-paper-muted">{KINDS.find((item) => item.id === kind)?.hint}</p>
            <label className="block text-xs text-paper-muted">
              Source
              <input
                dir="ltr"
                value={sourceUrl}
                onChange={(event) => {
                  touch()
                  setSourceUrl(event.target.value)
                }}
                placeholder="https://"
                className="mt-1 h-9 w-full rounded-lg border border-paper-ink/10 bg-white/50 px-3 text-left text-sm text-paper-ink outline-none focus:border-[#e08a4f]"
              />
            </label>
            <textarea
              dir="auto"
              value={content}
              spellCheck={kind === "markdown"}
              onChange={(event) => {
                touch()
                setContent(event.target.value)
              }}
              aria-label="Note content"
              className="min-h-[48vh] w-full resize-y rounded-xl border border-paper-ink/10 bg-white/45 px-3 py-3 font-mono text-[13px] leading-relaxed text-paper-ink outline-none focus:border-[#e08a4f]"
            />
          </div>
        ) : (
          <div className="mt-6">
            {sourceHref ? (
              <a
                href={sourceHref}
                target="_blank"
                rel="noreferrer"
                className="mb-4 block truncate text-xs text-[#9a4e22] underline-offset-2 hover:underline"
              >
                {sourceHref}
              </a>
            ) : null}
            {kind === "markdown" ? <MarkdownView content={content} title={title} /> : null}
            {kind === "mermaid" ? <MermaidView chart={content} /> : null}
            {kind === "svg" ? <SvgView source={content} /> : null}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end border-t border-paper-ink/10 px-5 py-3">
        <span className="font-mono text-[10px] tracking-[0.14em] text-paper-muted uppercase">
          {content.length.toLocaleString()} chars
        </span>
      </div>

      <Dialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this circle?"
        description="The note and its links are removed from the project."
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirming(false)}>
            Keep
          </Button>
          <Button variant="destructive" disabled={removing} onClick={() => void remove()}>
            {removing ? "Deleting" : "Delete"}
          </Button>
        </div>
      </Dialog>
    </aside>
  )
}

function safeHttp(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol === "http:" || url.protocol === "https:") return url.toString()
  } catch {
    return ""
  }
  return ""
}
