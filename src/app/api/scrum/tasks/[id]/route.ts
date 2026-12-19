import { prisma } from "@/lib/prisma"
import { isTaskStatus, jsonError, readJson, taskDTO } from "@/lib/scrum"

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const existing = await prisma.task.findUnique({ where: { id } })
    if (!existing) return jsonError("Task not found", 404)

    const body = await readJson(request)
    const data: {
      status?: typeof existing.status
      orderIndex?: number
      sprintId?: string | null
      title?: string
    } = {}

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
    if ("sprintId" in body) {
      if (body.sprintId === null || body.sprintId === "") {
        data.sprintId = null
      } else if (typeof body.sprintId === "string") {
        const sprint = await prisma.sprint.findUnique({ where: { id: body.sprintId } })
        if (!sprint) return jsonError("Sprint not found", 404)
        data.sprintId = sprint.id
      } else {
        return jsonError("sprintId must be a sprint id or null")
      }
    }

    if (Object.keys(data).length === 0) {
      return jsonError("No updatable fields provided")
    }

    const task = await prisma.task.update({ where: { id }, data })
    return Response.json({ task: taskDTO(task) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update task"
    return jsonError(message, message.includes("JSON") ? 400 : 500)
  }
}
