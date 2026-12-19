import { Suspense } from "react"
import type { Metadata } from "next"
import { connection } from "next/server"
import { prisma } from "@/lib/prisma"
import { ScrumHome } from "@/components/scrum/scrum-home"
import type { ProductCardDTO } from "@/lib/scrum"

export const metadata: Metadata = {
  title: "Scrum · Glob",
  description: "Define products, then open one to manage epics, features, tasks, and sprints.",
}

export default function ScrumPage() {
  return (
    <main className="field relative min-h-dvh overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-28 -right-24 size-[420px] rounded-full border border-white/10"
      />
      <div className="relative mx-auto w-full max-w-6xl px-5 pt-10 pb-20 sm:px-10">
        <Suspense fallback={<HomeFallback />}>
          <ProductList />
        </Suspense>
      </div>
    </main>
  )
}

async function ProductList() {
  await connection()
  const products = await prisma.product.findMany({
    include: {
      epics: {
        include: {
          features: { include: { tasks: { select: { id: true, sprintId: true } } } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  })
  const cards: ProductCardDTO[] = products.map((product) => {
    const features = product.epics.flatMap((epic) => epic.features)
    const tasks = features.flatMap((feature) => feature.tasks)
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      docPath: product.docPath,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
      epicCount: product.epics.length,
      featureCount: features.length,
      taskCount: tasks.length,
      backlogCount: tasks.filter((task) => task.sprintId === null).length,
    }
  })
  return <ScrumHome products={cards} />
}

function HomeFallback() {
  return (
    <div>
      <div className="h-8 w-28 rounded-full bg-white/5" />
      <div className="mt-4 h-14 w-48 rounded-2xl bg-white/5" />
      <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="h-[240px] rounded-3xl border border-white/10 bg-white/[0.03]" />
        <div className="h-[240px] rounded-3xl border border-white/10 bg-white/[0.03]" />
      </div>
    </div>
  )
}
