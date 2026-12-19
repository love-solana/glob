import { prisma } from "@/lib/prisma"
import { removeSpecDirectory } from "@/lib/docs-sync"
import { epicDTO, jsonError, pageParams, readJson, type FeatureSummaryDTO } from "@/lib/scrum"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const epic = await prisma.epic.findUnique({
      where: { id },
      select: {
        id: true,
        productId: true,
        title: true,
        orderIndex: true,
        docPath: true,
        product: { select: { id: true, name: true } },
      },
    })
    if (!epic) return jsonError("Epic not found", 404)

    const url = new URL(request.url)
    const { limit, offset, q } = pageParams(url, 20, 50)
    const backlogOnly = url.searchParams.get("backlog") === "true"
    const where = {
      epicId: id,
      ...(backlogOnly ? { tasks: { some: { sprintId: null } } } : {}),
      ...(q
        ? {
            OR: [{ title: { contains: q } }, { tasks: { some: { title: { contains: q } } } }],
          }
        : {}),
    }
    const [features, total, taskCount, doneCount] = await Promise.all([
      prisma.feature.findMany({
        where,
        orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
        skip: offset,
        take: limit,
        include: { tasks: { select: { status: true, sprintId: true } } },
      }),
      prisma.feature.count({ where }),
      prisma.task.count({ where: { feature: { epicId: id } } }),
      prisma.task.count({ where: { feature: { epicId: id }, status: "DONE" } }),
    ])

    const summaries: FeatureSummaryDTO[] = features.map((feature) => ({
      id: feature.id,
      epicId: feature.epicId,
      title: feature.title,
      priority: feature.priority,
      docPath: feature.docPath,
      taskCount: feature.tasks.length,
      doneCount: feature.tasks.filter((task) => task.status === "DONE").length,
      backlogCount: feature.tasks.filter((task) => task.sprintId === null).length,
    }))

    return Response.json({
      epic,
      features: summaries,
      total,
      limit,
      offset,
      taskCount,
      doneCount,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load epic"
    return jsonError(message, 500)
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const existing = await prisma.epic.findUnique({ where: { id } })
    if (!existing) return jsonError("Epic not found", 404)

    const body = await readJson(request)
    const data: { title?: string; orderIndex?: number; isHidden?: boolean } = {}

    if ("title" in body) {
      if (typeof body.title !== "string" || !body.title.trim()) {
        return jsonError("title must be a non-empty string")
      }
      data.title = body.title.trim()
    }
    if ("orderIndex" in body) {
      if (typeof body.orderIndex !== "number" || !Number.isFinite(body.orderIndex)) {
        return jsonError("orderIndex must be a number")
      }
      data.orderIndex = Math.trunc(body.orderIndex)
    }
    if ("isHidden" in body) {
      if (typeof body.isHidden !== "boolean") return jsonError("isHidden must be a boolean")
      data.isHidden = body.isHidden
    }

    if (Object.keys(data).length === 0) {
      return jsonError("No updatable fields provided")
    }

    const epic = await prisma.epic.update({
      where: { id },
      data,
      include: { features: { include: { tasks: true } } },
    })
    return Response.json({ epic: epicDTO(epic) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update epic"
    return jsonError(message, message.includes("JSON") ? 400 : 500)
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const existing = await prisma.epic.findUnique({ where: { id } })
    if (!existing) return jsonError("Epic not found", 404)
    await prisma.epic.delete({ where: { id } })
    await removeSpecDirectory(existing.docPath)
    return Response.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete epic"
    return jsonError(message, 500)
  }
}
