import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { EpicView } from "@/components/scrum/epic-view"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const epic = await prisma.epic.findUnique({
    where: { id },
    select: { title: true },
  })
  return { title: epic ? `${epic.title} · Scrum` : "Epic · Scrum" }
}

export default function EpicPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="h-full" />}>
      <EpicScreen params={params} />
    </Suspense>
  )
}

async function EpicScreen({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await params
  const epic = await prisma.epic.findUnique({
    where: { id },
    select: { id: true },
  })
  if (!epic) notFound()
  return <EpicView epicId={epic.id} />
}
