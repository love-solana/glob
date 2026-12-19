import { prisma } from "@/lib/prisma"
import { jsonError, sprintDTO, taskDTO } from "@/lib/scrum"

export async function GET(request: Request) {
  try {
    const productId = new URL(request.url).searchParams.get("productId")
    const sprint = await prisma.sprint.findFirst({
      where: { isActive: true, ...(productId ? { productId } : {}) },
      orderBy: { updatedAt: "desc" },
    })
    if (!sprint) {
      return jsonError("No active sprint", 404)
    }

    const task = await prisma.task.findFirst({
      where: {
        sprintId: sprint.id,
        status: { in: ["TODO", "IN_PROGRESS"] },
      },
      orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
      include: {
        feature: {
          include: {
            epic: {
              include: { product: true },
            },
          },
        },
      },
    })

    if (!task) {
      return Response.json({
        sprint: sprintDTO(sprint),
        task: null,
        message: "Active sprint has no incomplete TODO or IN_PROGRESS tasks",
      })
    }

    const { feature } = task
    const { epic } = feature
    const { product } = epic

    return Response.json({
      sprint: sprintDTO(sprint),
      task: taskDTO(task),
      lineage: {
        product: {
          id: product.id,
          name: product.name,
          docPath: product.docPath,
        },
        epic: {
          id: epic.id,
          title: epic.title,
          docPath: epic.docPath,
        },
        feature: {
          id: feature.id,
          title: feature.title,
          docPath: feature.docPath,
        },
      },
      docs: {
        task: task.docPath,
        feature: feature.docPath,
        epic: epic.docPath,
        product: product.docPath,
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load next task"
    return jsonError(message, 500)
  }
}
