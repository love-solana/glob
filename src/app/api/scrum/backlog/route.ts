import { prisma } from "@/lib/prisma"
import { jsonError, pageParams, sprintDTO, TASK_STATUSES, type EpicSummaryDTO } from "@/lib/scrum"
import type { TaskStatus } from "@prisma/client"

function summarizeEpic(epic: {
  id: string
  productId: string
  title: string
  orderIndex: number
  docPath: string
  features: Array<{ tasks: Array<{ status: TaskStatus; sprintId: string | null }> }>
}): EpicSummaryDTO {
  const tasks = epic.features.flatMap((feature) => feature.tasks)
  const statusCounts = Object.fromEntries(TASK_STATUSES.map((status) => [status, 0])) as EpicSummaryDTO["statusCounts"]
  for (const task of tasks) statusCounts[task.status] += 1
  return {
    id: epic.id,
    productId: epic.productId,
    title: epic.title,
    orderIndex: epic.orderIndex,
    docPath: epic.docPath,
    featureCount: epic.features.length,
    taskCount: tasks.length,
    doneCount: statusCounts.DONE,
    backlogCount: tasks.filter((task) => task.sprintId === null).length,
    statusCounts,
    taskStatuses: tasks.slice(0, 48).map((task) => task.status),
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const productId = url.searchParams.get("productId")
    if (!productId) return jsonError("productId is required")
    const { limit, offset, q } = pageParams(url, 24, 50)
    const backlogOnly = url.searchParams.get("backlog") === "true"

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, description: true, docPath: true },
    })
    if (!product) return jsonError("Product not found", 404)

    const where = {
      productId,
      ...(backlogOnly ? { features: { some: { tasks: { some: { sprintId: null } } } } } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q } },
              { features: { some: { title: { contains: q } } } },
              { features: { some: { tasks: { some: { title: { contains: q } } } } } },
            ],
          }
        : {}),
    }

    const [epics, total, epicCount, featureCount, taskCount, backlogTasks, sprints] = await Promise.all([
      prisma.epic.findMany({
        where,
        orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
        skip: offset,
        take: limit,
        include: {
          features: { select: { tasks: { select: { status: true, sprintId: true } } } },
        },
      }),
      prisma.epic.count({ where }),
      prisma.epic.count({ where: { productId } }),
      prisma.feature.count({ where: { epic: { productId } } }),
      prisma.task.count({ where: { feature: { epic: { productId } } } }),
      prisma.task.count({ where: { sprintId: null, feature: { epic: { productId } } } }),
      prisma.sprint.findMany({ where: { productId }, orderBy: { startDate: "desc" } }),
    ])

    return Response.json({
      product,
      totals: { epics: epicCount, features: featureCount, tasks: taskCount, backlogTasks },
      epics: epics.map(summarizeEpic),
      total,
      limit,
      offset,
      sprints: sprints.map(sprintDTO),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load backlog"
    return jsonError(message, 500)
  }
}
