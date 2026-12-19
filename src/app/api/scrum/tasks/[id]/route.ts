import { prisma } from "@/lib/prisma"
import { removeSpecFile } from "@/lib/docs-sync"
import { activityDTO, isTaskStatus, jsonError, parseActorType, readJson, taskDTO } from "@/lib/scrum"
import type { ActorType, TaskStatus } from "@prisma/client"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        sprint: { select: { name: true } },
        feature: {
          select: {
            title: true,
            docPath: true,
            epic: {
              select: {
                id: true,
                title: true,
                docPath: true,
                productId: true,
                product: { select: { name: true } },
              },
            },
          },
        },
        activities: { orderBy: { createdAt: "asc" } },
      },
    })
    if (!task) return jsonError("Task not found", 404)

    return Response.json({
      task: {
        ...taskDTO(task),
        featureTitle: task.feature.title,
        featureDocPath: task.feature.docPath,
        epicId: task.feature.epic.id,
        epicTitle: task.feature.epic.title,
        epicDocPath: task.feature.epic.docPath,
        productId: task.feature.epic.productId,
        productName: task.feature.epic.product.name,
        sprintName: task.sprint?.name ?? null,
        activities: task.activities.map(activityDTO),
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load task"
    return jsonError(message, 500)
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const existing = await prisma.task.findUnique({
      where: { id },
      include: { feature: { select: { epic: { select: { productId: true } } } } },
    })
    if (!existing) return jsonError("Task not found", 404)

    const body = await readJson(request)
    const data: {
      status?: TaskStatus
      orderIndex?: number
      sprintId?: string | null
      title?: string
      isHidden?: boolean
      actorType?: ActorType
      actorName?: string
      assignedToSprintAt?: Date | null
      startedAt?: Date | null
      reviewAt?: Date | null
      completedAt?: Date | null
    } = {}

    const actorType = parseActorType(body.actorType) ?? existing.actorType
    const actorName =
      typeof body.actorName === "string" && body.actorName.trim() ? body.actorName.trim() : existing.actorName
    if ("actorType" in body || "actorName" in body) {
      data.actorType = actorType
      data.actorName = actorName
    }

    const logMinutes =
      typeof body.logMinutes === "number" && Number.isFinite(body.logMinutes) ? Math.max(1, Math.trunc(body.logMinutes)) : null

    if ("status" in body) {
      if (!isTaskStatus(body.status)) {
        return jsonError("status must be TODO, IN_PROGRESS, REVIEW, or DONE")
      }
      data.status = body.status
    }
    if ("orderIndex" in body) {
      if (typeof body.orderIndex !== "number" || !Number.isFinite(body.orderIndex)) {
        return jsonError("orderIndex must be a number")
      }
      data.orderIndex = Math.trunc(body.orderIndex)
    }
    if ("title" in body) {
      if (typeof body.title !== "string" || !body.title.trim()) {
        return jsonError("title must be a non-empty string")
      }
      data.title = body.title.trim()
    }
    if ("isHidden" in body) {
      if (typeof body.isHidden !== "boolean") return jsonError("isHidden must be a boolean")
      data.isHidden = body.isHidden
    }
    if ("sprintId" in body) {
      if (body.sprintId === null || body.sprintId === "") {
        data.sprintId = null
      } else if (typeof body.sprintId === "string") {
        const sprint = await prisma.sprint.findUnique({ where: { id: body.sprintId } })
        if (!sprint) return jsonError("Sprint not found", 404)
        if (sprint.productId !== existing.feature.epic.productId) {
          return jsonError("Sprint belongs to another product", 400)
        }
        data.sprintId = sprint.id
      } else {
        return jsonError("sprintId must be a sprint id or null")
      }
    }

    if (Object.keys(data).length === 0 && logMinutes == null) {
      return jsonError("No updatable fields provided")
    }

    const now = new Date()
    const nextStatus = data.status ?? existing.status
    const nextSprintId = "sprintId" in data ? data.sprintId : existing.sprintId

    if ("sprintId" in data) {
      if (existing.sprintId === null && nextSprintId) {
        data.assignedToSprintAt = now
      } else if (nextSprintId === null) {
        data.assignedToSprintAt = null
      }
    }

    if (data.status && data.status !== existing.status) {
      if (nextStatus === "IN_PROGRESS" && !existing.startedAt) {
        data.startedAt = now
      }
      if (nextStatus === "REVIEW") {
        data.reviewAt = now
      }
      if (nextStatus === "DONE") {
        data.completedAt = now
        if (!existing.startedAt && !data.startedAt) {
          data.startedAt = now
        }
      }
    }

    const task = await prisma.$transaction(async (tx) => {
      const updated =
        Object.keys(data).length > 0 ? await tx.task.update({ where: { id }, data }) : existing

      if (data.status && data.status !== existing.status) {
        await tx.taskActivity.create({
          data: {
            taskId: id,
            kind: "STATUS",
            fromStatus: existing.status,
            toStatus: data.status,
            actorType,
            actorName,
          },
        })
      }

      if (("actorType" in body || "actorName" in body) && (actorType !== existing.actorType || actorName !== existing.actorName)) {
        await tx.taskActivity.create({
          data: {
            taskId: id,
            kind: "ASSIGN",
            fromStatus: existing.status,
            toStatus: data.status ?? existing.status,
            actorType,
            actorName,
          },
        })
      }

      if (logMinutes != null) {
        await tx.taskActivity.create({
          data: {
            taskId: id,
            kind: "TIME",
            fromStatus: existing.status,
            toStatus: data.status ?? existing.status,
            actorType,
            actorName,
            durationMinutes: logMinutes,
          },
        })
      }

      return updated
    })
    return Response.json({ task: taskDTO(task) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update task"
    return jsonError(message, message.includes("JSON") ? 400 : 500)
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const existing = await prisma.task.findUnique({ where: { id } })
    if (!existing) return jsonError("Task not found", 404)
    await prisma.task.delete({ where: { id } })
    await removeSpecFile(existing.docPath)
    return Response.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete task"
    return jsonError(message, 500)
  }
}
