"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { isPaletteColor, PALETTE } from "@/lib/palette"
import { pullSource } from "@/lib/source"
import {
  asKind,
  type ActionResult,
  type LinkDTO,
  type NoteDTO,
  type NoteKind,
  type ProjectCard,
} from "@/lib/types"

const TITLE_MAX = 140
const CONTENT_MAX = 200_000

function noteDTO(note: {
  id: string
  projectId: string
  title: string
  content: string
  kind: string
  x: number
  y: number
  color: string
  sourceUrl: string
  updatedAt: Date
}): NoteDTO {
  return {
    id: note.id,
    projectId: note.projectId,
    title: note.title,
    content: note.content,
    kind: asKind(note.kind),
    x: note.x,
    y: note.y,
    color: note.color,
    sourceUrl: note.sourceUrl,
    updatedAt: note.updatedAt.toISOString(),
  }
}

export async function createProject(input: {
  name: string
  summary?: string
  accent?: string
}): Promise<ActionResult<{ id: string }>> {
  const name = input.name.trim()
  if (!name) return { ok: false, error: "Give the project a name." }
  if (name.length > 80) return { ok: false, error: "Keep the name under 80 characters." }
  const summary = (input.summary ?? "").trim().slice(0, 280)
  const accent = input.accent && isPaletteColor(input.accent) ? input.accent : PALETTE[0].value
  const project = await prisma.project.create({
    data: { name, summary, accent },
  })
  revalidatePath("/")
  return { ok: true, data: { id: project.id } }
}

export async function updateProject(input: {
  id: string
  name?: string
  summary?: string
  accent?: string
}): Promise<ActionResult<{ name: string; summary: string; accent: string }>> {
  const data: { name?: string; summary?: string; accent?: string } = {}
  if (input.name !== undefined) {
    const name = input.name.trim()
    if (!name) return { ok: false, error: "Give the project a name." }
    data.name = name.slice(0, 80)
  }
  if (input.summary !== undefined) data.summary = input.summary.trim().slice(0, 280)
  if (input.accent !== undefined) {
    if (!isPaletteColor(input.accent)) return { ok: false, error: "Pick a color from the set." }
    data.accent = input.accent
  }
  const project = await prisma.project.update({ where: { id: input.id }, data })
  revalidatePath("/")
  revalidatePath(`/p/${project.id}`)
  return {
    ok: true,
    data: { name: project.name, summary: project.summary, accent: project.accent },
  }
}

export async function deleteProject(id: string): Promise<ActionResult<{ id: string }>> {
  await prisma.project.delete({ where: { id } })
  revalidatePath("/")
  return { ok: true, data: { id } }
}

export async function createNote(input: {
  projectId: string
  title?: string
  content?: string
  kind?: NoteKind
  color?: string
  sourceUrl?: string
  x: number
  y: number
}): Promise<ActionResult<NoteDTO>> {
  const project = await prisma.project.findUnique({ where: { id: input.projectId }, select: { id: true } })
  if (!project) return { ok: false, error: "That project is gone." }
  const title = (input.title ?? "Untitled").trim().slice(0, TITLE_MAX) || "Untitled"
  const content = (input.content ?? "").slice(0, CONTENT_MAX)
  const kind = asKind(input.kind ?? "markdown")
  const color = input.color && isPaletteColor(input.color) ? input.color : PALETTE[0].value
  const sourceUrl = cleanSource(input.sourceUrl ?? "")
  const note = await prisma.note.create({
    data: {
      projectId: input.projectId,
      title,
      content,
      kind,
      color,
      sourceUrl,
      x: finite(input.x),
      y: finite(input.y),
    },
  })
  await prisma.project.update({ where: { id: input.projectId }, data: { updatedAt: new Date() } })
  revalidatePath("/")
  revalidatePath(`/p/${input.projectId}`)
  return { ok: true, data: noteDTO(note) }
}

export async function updateNote(input: {
  id: string
  title?: string
  content?: string
  kind?: string
  color?: string
  sourceUrl?: string
  x?: number
  y?: number
}): Promise<ActionResult<NoteDTO>> {
  const data: {
    title?: string
    content?: string
    kind?: string
    color?: string
    sourceUrl?: string
    x?: number
    y?: number
  } = {}
  if (input.title !== undefined) {
    const title = input.title.trim().slice(0, TITLE_MAX)
    if (!title) return { ok: false, error: "A note needs a title." }
    data.title = title
  }
  if (input.content !== undefined) data.content = input.content.slice(0, CONTENT_MAX)
  if (input.kind !== undefined) data.kind = asKind(input.kind)
  if (input.color !== undefined) {
    if (!isPaletteColor(input.color)) return { ok: false, error: "Pick a color from the set." }
    data.color = input.color
  }
  if (input.sourceUrl !== undefined) data.sourceUrl = cleanSource(input.sourceUrl)
  if (input.x !== undefined) data.x = finite(input.x)
  if (input.y !== undefined) data.y = finite(input.y)

  const note = await prisma.note.update({ where: { id: input.id }, data })
  await prisma.project.update({
    where: { id: note.projectId },
    data: { updatedAt: new Date() },
  })
  revalidatePath("/")
  revalidatePath(`/p/${note.projectId}`)
  return { ok: true, data: noteDTO(note) }
}

export async function deleteNote(id: string): Promise<ActionResult<{ id: string }>> {
  const note = await prisma.note.delete({ where: { id } })
  await prisma.project.update({
    where: { id: note.projectId },
    data: { updatedAt: new Date() },
  })
  revalidatePath("/")
  revalidatePath(`/p/${note.projectId}`)
  return { ok: true, data: { id } }
}

export async function createLink(input: {
  projectId: string
  sourceId: string
  targetId: string
}): Promise<ActionResult<LinkDTO>> {
  if (input.sourceId === input.targetId) {
    return { ok: false, error: "A note cannot link to itself." }
  }
  const notes = await prisma.note.findMany({
    where: { id: { in: [input.sourceId, input.targetId] }, projectId: input.projectId },
    select: { id: true },
  })
  if (notes.length !== 2) return { ok: false, error: "Both circles need to live in this project." }
  try {
    const link = await prisma.link.create({
      data: {
        projectId: input.projectId,
        sourceId: input.sourceId,
        targetId: input.targetId,
      },
    })
    revalidatePath(`/p/${input.projectId}`)
    return { ok: true, data: { id: link.id, sourceId: link.sourceId, targetId: link.targetId } }
  } catch {
    return { ok: false, error: "Those notes are already linked." }
  }
}

export async function deleteLink(id: string): Promise<ActionResult<{ id: string }>> {
  const link = await prisma.link.delete({ where: { id } })
  revalidatePath(`/p/${link.projectId}`)
  return { ok: true, data: { id } }
}

export async function fetchSource(url: string): Promise<
  ActionResult<{ title: string; content: string; kind: NoteKind }>
> {
  try {
    const data = await pullSource(url)
    return { ok: true, data }
  } catch (error) {
    const message = error instanceof Error ? error.message : "The source could not be reached."
    return { ok: false, error: message }
  }
}

export async function listProjects(): Promise<ProjectCard[]> {
  const projects = await prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      notes: { select: { color: true }, orderBy: { createdAt: "asc" }, take: 7 },
      _count: { select: { notes: true } },
    },
  })
  return projects.map((project) => ({
    id: project.id,
    name: project.name,
    summary: project.summary,
    accent: project.accent,
    updatedAt: project.updatedAt.toISOString(),
    noteCount: project._count.notes,
    colors: project.notes.map((note) => note.color),
  }))
}

function finite(value: number) {
  return Number.isFinite(value) ? value : 0
}

function cleanSource(value: string) {
  const trimmed = value.trim().slice(0, 2000)
  if (!trimmed) return ""
  try {
    const url = new URL(trimmed)
    if (url.protocol === "http:" || url.protocol === "https:") return url.toString()
  } catch {
    return ""
  }
  return ""
}
