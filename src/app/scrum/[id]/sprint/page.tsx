import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { SprintView } from "@/components/scrum/sprint-view"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const product = await prisma.product.findUnique({
    where: { id },
    select: { name: true },
  })
  return { title: product ? `Sprint · ${product.name}` : "Sprint · Scrum" }
}

export default function SprintPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="h-full" />}>
      <SprintScreen params={params} />
    </Suspense>
  )
}

async function SprintScreen({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await params
  const product = await prisma.product.findUnique({
    where: { id },
    select: { id: true },
  })
  if (!product) notFound()
  return <SprintView productId={product.id} />
}
