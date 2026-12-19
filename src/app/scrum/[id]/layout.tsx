import { Suspense } from "react"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { ProductShell } from "@/components/scrum/product-shell"

export default function ScrumProductLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<div className="field h-dvh" />}>
      <ProductFrame params={params}>{children}</ProductFrame>
    </Suspense>
  )
}

async function ProductFrame({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ id: string }>
}) {
  await connection()
  const { id } = await params
  const product = await prisma.product.findUnique({
    where: { id },
    select: { id: true, name: true },
  })
  if (!product) notFound()
  return (
    <ProductShell productId={product.id} productName={product.name}>
      {children}
    </ProductShell>
  )
}
