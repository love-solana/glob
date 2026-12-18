import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { asKind, type ProjectDetail } from "@/lib/types"
import { NotebookApp } from "@/components/notebook/notebook-app"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const project = await prisma.project.findUnique({
    where: { id },
    select: { name: true },
  })
  return { title: project ? `${project.name} · Glob` : "Glob" }
}

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CanvasFallback />}>
      <ProjectScreen params={params} />
    </Suspense>
  )
}

async function ProjectScreen({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await params
  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      notes: { orderBy: { createdAt: "asc" } },
      links: true,
    },
  })
  if (!project) notFound()

  const detail: ProjectDetail = {
    id: project.id,
    name: project.name,
    summary: project.summary,
    accent: project.accent,
    notes: project.notes.map((note) => ({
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
    })),
    links: project.links.map((link) => ({
      id: link.id,
      sourceId: link.sourceId,
      targetId: link.targetId,
    })),
  }

  return <NotebookApp project={detail} />
}

function CanvasFallback() {
  return <div className="field h-dvh" />
}
