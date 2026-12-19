import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { ProfileView } from "@/components/scrum/profile-view"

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
  return { title: product ? `Profile · ${product.name}` : "Profile · Scrum" }
}

export default function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="h-full" />}>
      <ProfileScreen params={params} />
    </Suspense>
  )
}

async function ProfileScreen({ params }: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await params
  const product = await prisma.product.findUnique({
    where: { id },
    select: { id: true },
  })
  if (!product) notFound()
  return <ProfileView productId={product.id} />
}
