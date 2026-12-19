"use client"

import { X } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { MarkdownView } from "@/components/notebook/renderers"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { SpecTarget } from "@/lib/scrum"

export function SpecDrawer({
  target,
  onClose,
}: {
  target: SpecTarget | null
  onClose: () => void
}) {
  const [content, setContent] = useState("")
  const [saved, setSaved] = useState("")
  const [mode, setMode] = useState<"edit" | "preview">("edit")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!target) return
    let cancelled = false
    void fetch(`/api/scrum/docs?docPath=${encodeURIComponent(target.docPath)}`)
      .then(async (response) => {
        const payload = (await response.json()) as { content?: string; error?: string }
        if (!response.ok) throw new Error(payload.error ?? "Could not read spec")
        if (cancelled) return
        const next = payload.content ?? ""
        setContent(next)
        setSaved(next)
      })
      .catch((error: unknown) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Could not read spec")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [target])

  if (!target) return null

  const dirty = content !== saved

  async function save() {
    if (!target) return
    setSaving(true)
    try {
      const response = await fetch("/api/scrum/docs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docPath: target.docPath, content }),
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

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Close spec editor"
        className="absolute inset-0 bg-[#07080b]/55"
        onClick={onClose}
      />
      <aside className="relative flex h-full w-full max-w-xl flex-col border-l border-border bg-[#16181e] shadow-[-24px_0_80px_rgba(0,0,0,0.35)]">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">{target.kind} spec</p>
            <h2 dir="auto" className="mt-1 truncate font-serif text-2xl tracking-tight">
              {target.title}
            </h2>
            <p className="mt-1 truncate font-mono text-xs text-muted-foreground">{target.docPath}</p>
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

        <div className="flex items-center gap-2 border-b border-border px-5 py-2">
          <Button size="sm" variant={mode === "edit" ? "secondary" : "ghost"} onClick={() => setMode("edit")}>
            Edit
          </Button>
          <Button size="sm" variant={mode === "preview" ? "secondary" : "ghost"} onClick={() => setMode("preview")}>
            Preview
          </Button>
          <div className="ml-auto">
            <Button size="sm" onClick={() => void save()} disabled={!dirty || saving || loading}>
              {saving ? "Saving" : dirty ? "Save spec" : "Saved"}
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-5">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading Markdown…</p>
          ) : mode === "edit" ? (
            <Textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              className="spec-edit min-h-[calc(100dvh-220px)] border-white/10 bg-[#101114] font-mono text-[13px] leading-relaxed text-[#f4efe6]"
              dir="auto"
              aria-label="Markdown spec"
            />
          ) : (
            <div className="spec-preview rounded-2xl border border-white/10 bg-[#101114] px-5 py-4">
              <MarkdownView content={content} title={target.title} />
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
