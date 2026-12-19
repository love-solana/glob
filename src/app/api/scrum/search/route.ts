import { prisma } from "@/lib/prisma"
import { jsonError, taskDTO } from "@/lib/scrum"

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const productId = url.searchParams.get("productId")
    const q = (url.searchParams.get("q") ?? "").trim()
    if (!productId) return jsonError("productId is required")
    if (!q) return jsonError("q is required")

    const [epics, features, tasks] = await Promise.all([
      prisma.epic.findMany({
        where: { productId, title: { contains: q } },
        orderBy: { orderIndex: "asc" },
        take: 12,
        select: { id: true, title: true, docPath: true },
      }),
      prisma.feature.findMany({
        where: { title: { contains: q }, epic: { productId } },
        orderBy: { priority: "asc" },
        take: 16,
        select: {
          id: true,
          title: true,
          docPath: true,
          epic: { select: { id: true, title: true } },
        },
      }),
      prisma.task.findMany({
        where: { title: { contains: q }, feature: { epic: { productId } } },
        orderBy: { updatedAt: "desc" },
        take: 24,
        include: {
          feature: { select: { id: true, title: true, epic: { select: { id: true, title: true } } } },
        },
      }),
    ])

    return Response.json({
      epics,
      features: features.map((feature) => ({
        id: feature.id,
        title: feature.title,
        docPath: feature.docPath,
        epicId: feature.epic.id,
        epicTitle: feature.epic.title,
      })),
      tasks: tasks.map((task) => ({
        ...taskDTO(task),
        featureTitle: task.feature.title,
        epicId: task.feature.epic.id,
        epicTitle: task.feature.epic.title,
      })),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to search backlog"
    return jsonError(message, 500)
  }
}
