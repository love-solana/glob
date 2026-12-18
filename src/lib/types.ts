export const NOTE_KINDS = ["markdown", "mermaid", "svg"] as const

export type NoteKind = (typeof NOTE_KINDS)[number]

export type NoteDTO = {
  id: string
  projectId: string
  title: string
  content: string
  kind: NoteKind
  x: number
  y: number
  color: string
  sourceUrl: string
  updatedAt: string
}

export type LinkDTO = {
  id: string
  sourceId: string
  targetId: string
}

export type ProjectCard = {
  id: string
  name: string
  summary: string
  accent: string
  updatedAt: string
  noteCount: number
  colors: string[]
}

export type ProjectDetail = {
  id: string
  name: string
  summary: string
  accent: string
  notes: NoteDTO[]
  links: LinkDTO[]
}

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string }

export function asKind(value: string): NoteKind {
  if (value === "mermaid" || value === "svg" || value === "markdown") return value
  return "markdown"
}
