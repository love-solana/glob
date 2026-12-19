import { prisma } from "@/lib/prisma"
import { removeSpecDirectory } from "@/lib/docs-sync"
import { featureDTO, jsonError, pageParams, readJson, taskDTO } from "@/lib/scrum"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const feature = await prisma.feature.findUnique({
      where: { id },
      select: { id: true, epicId: true, title: true, priority: true, docPath: true },
    })
    if (!feature) return jsonError("Feature not found", 404)

    const url = new URL(request.url)
    const { limit, offset, q } = pageParams(url, 30, 80)
    const backlogOnly = url.searchParams.get("backlog") === "true"
    const where = {
      featureId: id,
      ...(backlogOnly ? { sprintId: null } : {}),
      ...(q ? { title: { contains: q } } : {}),
    }
    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
        skip: offset,
        take: limit,
      }),
      prisma.task.count({ where }),
    ])

    return Response.json({ feature, tasks: tasks.map(taskDTO), total, limit, offset })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load feature"
    return jsonError(message, 500)
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const existing = await prisma.feature.findUnique({ where: { id } })
    if (!existing) return jsonError("Feature not found", 404)

    const body = await readJson(request)
    const data: { title?: string; priority?: number; isHidden?: boolean } = {}

    if ("title" in body) {
      if (typeof body.title !== "string" || !body.title.trim()) {
        return jsonError("title must be a non-empty string")
      }
      data.title = body.title.trim()
    }
    if ("orderIndex" in body || "priority" in body) {
      const raw = "orderIndex" in body ? body.orderIndex : body.priority
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return jsonError("orderIndex must be a number")
      }
      data.priority = Math.trunc(raw)
    }
    if ("isHidden" in body) {
      if (typeof body.isHidden !== "boolean") return jsonError("isHidden must be a boolean")
      data.isHidden = body.isHidden
    }

    if (Object.keys(data).length === 0) {
      return jsonError("No updatable fields provided")
    }

    const feature = await prisma.feature.update({
      where: { id },
      data,
      include: { tasks: true },
    })
    return Response.json({ feature: featureDTO(feature) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update feature"
    return jsonError(message, message.includes("JSON") ? 400 : 500)
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const existing = await prisma.feature.findUnique({ where: { id } })
    if (!existing) return jsonError("Feature not found", 404)
    await prisma.feature.delete({ where: { id } })
    await removeSpecDirectory(existing.docPath)
    return Response.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete feature"
    return jsonError(message, 500)
  }
}
