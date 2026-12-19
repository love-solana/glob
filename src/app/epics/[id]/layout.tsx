import { Suspense } from "react"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { ProductShell } from "@/components/scrum/product-shell"

export default function EpicLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<div className="field h-dvh" />}>
      <EpicFrame params={params}>{children}</EpicFrame>
    </Suspense>
  )
}

async function EpicFrame({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  await connection()
  const { id } = await params
  const epic = await prisma.epic.findUnique({
    where: { id },
    select: { product: { select: { id: true, name: true } } },
  })
  if (!epic) notFound()
  return (
    <ProductShell productId={epic.product.id} productName={epic.product.name}>
      {children}
    </ProductShell>
  )
}
