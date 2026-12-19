import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { BacklogView } from "@/components/scrum/backlog-view"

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
  return { title: product ? `Backlog · ${product.name}` : "Backlog · Scrum" }
}

export default function BacklogPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="h-full" />}>
      <BacklogScreen params={params} />
    </Suspense>
  )
}

async function BacklogScreen({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await params
  const product = await prisma.product.findUnique({
    where: { id },
    select: { id: true },
  })
  if (!product) notFound()
  return <BacklogView productId={product.id} />
}
