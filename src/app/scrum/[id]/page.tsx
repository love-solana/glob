import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { OverviewView } from "@/components/scrum/overview-view"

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
  return { title: product ? `${product.name} · Scrum` : "Scrum · Glob" }
}

export default function ScrumProductPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="h-full" />}>
      <OverviewScreen params={params} />
    </Suspense>
  )
}

async function OverviewScreen({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await params
  const product = await prisma.product.findUnique({
    where: { id },
    select: { id: true },
  })
  if (!product) notFound()
  return <OverviewView productId={product.id} />
}
