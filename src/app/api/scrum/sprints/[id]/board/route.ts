import { prisma } from "@/lib/prisma"
import { isTaskStatus, jsonError, pageParams, sprintDTO, taskDTO, TASK_STATUSES } from "@/lib/scrum"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const sprint = await prisma.sprint.findUnique({ where: { id } })
    if (!sprint) return jsonError("Sprint not found", 404)

    const url = new URL(request.url)
    const { limit, q } = pageParams(url, 16, 40)
    const statusParam = url.searchParams.get("status")
    const statuses = statusParam && isTaskStatus(statusParam) ? [statusParam] : [...TASK_STATUSES]
    const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0)

    const columns = await Promise.all(
      statuses.map(async (status) => {
        const where = {
          sprintId: id,
          status,
          feature: { epic: { productId: sprint.productId } },
          ...(q
            ? {
                OR: [
                  { title: { contains: q } },
                  { feature: { title: { contains: q } } },
                  { feature: { epic: { title: { contains: q } } } },
                ],
              }
            : {}),
        }
        const [total, tasks] = await Promise.all([
          prisma.task.count({ where }),
          prisma.task.findMany({
            where,
            orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
            skip: statusParam ? offset : 0,
            take: limit,
            include: {
              feature: { select: { title: true, epic: { select: { id: true, title: true } } } },
            },
          }),
        ])
        return {
          status,
          total,
          tasks: tasks.map((task) => ({
            ...taskDTO(task),
            featureTitle: task.feature.title,
            epicTitle: task.feature.epic.title,
            epicId: task.feature.epic.id,
          })),
        }
      }),
    )

    return Response.json({
      sprint: sprintDTO(sprint),
      limit,
      columns: Object.fromEntries(columns.map((column) => [column.status, column])),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load sprint board"
    return jsonError(message, 500)
  }
}
