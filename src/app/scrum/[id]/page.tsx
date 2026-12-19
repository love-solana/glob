import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { ScrumBoard } from "@/components/scrum/scrum-board"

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
    <Suspense fallback={<div className="field h-dvh" />}>
      <ProductScreen params={params} />
    </Suspense>
  )
}

async function ProductScreen({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await params
  const product = await prisma.product.findUnique({
    where: { id },
    select: { id: true, name: true },
  })
  if (!product) notFound()
  return <ScrumBoard productId={product.id} productName={product.name} />
}
