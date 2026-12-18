import { Suspense } from "react"
import { connection } from "next/server"
import { prisma } from "@/lib/prisma"
import { ProjectGallery } from "@/components/projects/project-gallery"
import type { ProjectCard } from "@/lib/types"

export default function HomePage() {
  return (
    <main className="field relative min-h-dvh overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-28 -right-24 size-[420px] rounded-full border border-white/10"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-8 -right-2 size-[250px] rounded-full border border-white/10"
      />
      <div className="relative mx-auto w-full max-w-6xl px-5 pt-10 pb-20 sm:px-10">
        <Suspense fallback={<GalleryFallback />}>
          <ProjectList />
        </Suspense>
      </div>
    </main>
  )
}

async function ProjectList() {
  await connection()
  const projects = await prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      notes: { select: { color: true }, orderBy: { createdAt: "asc" }, take: 7 },
      _count: { select: { notes: true } },
    },
  })
  const cards: ProjectCard[] = projects.map((project) => ({
    id: project.id,
    name: project.name,
    summary: project.summary,
    accent: project.accent,
    updatedAt: project.updatedAt.toISOString(),
    noteCount: project._count.notes,
    colors: project.notes.map((note) => note.color),
  }))
  return <ProjectGallery projects={cards} />
}

function GalleryFallback() {
  return (
    <div>
      <div className="h-8 w-28 rounded-full bg-white/5" />
      <div className="mt-4 h-14 w-40 rounded-2xl bg-white/5" />
      <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="h-[280px] rounded-3xl border border-white/10 bg-white/[0.03]" />
        <div className="h-[280px] rounded-3xl border border-white/10 bg-white/[0.03]" />
      </div>
    </div>
  )
}
