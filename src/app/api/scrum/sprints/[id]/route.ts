import { prisma } from "@/lib/prisma"
import { jsonError, readJson, sprintDTO } from "@/lib/scrum"

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const existing = await prisma.sprint.findUnique({ where: { id } })
    if (!existing) return jsonError("Sprint not found", 404)

    const body = await readJson(request)
    const data: {
      name?: string
      goal?: string
      isActive?: boolean
      startDate?: Date
      endDate?: Date
    } = {}

    if ("name" in body) {
      if (typeof body.name !== "string" || !body.name.trim()) {
        return jsonError("name must be a non-empty string")
      }
      data.name = body.name.trim()
    }
    if ("goal" in body) {
      if (typeof body.goal !== "string") return jsonError("goal must be a string")
      data.goal = body.goal.trim()
    }
    if ("isActive" in body) {
      if (typeof body.isActive !== "boolean") return jsonError("isActive must be a boolean")
      data.isActive = body.isActive
    }
    if ("startDate" in body) {
      if (typeof body.startDate !== "string") return jsonError("startDate must be a date string")
      const startDate = new Date(body.startDate)
      if (Number.isNaN(startDate.getTime())) return jsonError("startDate must be a valid date")
      data.startDate = startDate
    }
    if ("endDate" in body) {
      if (typeof body.endDate !== "string") return jsonError("endDate must be a date string")
      const endDate = new Date(body.endDate)
      if (Number.isNaN(endDate.getTime())) return jsonError("endDate must be a valid date")
      data.endDate = endDate
    }

    if (Object.keys(data).length === 0) {
      return jsonError("No updatable fields provided")
    }

    const sprint = await prisma.$transaction(async (tx) => {
      if (data.isActive) {
        await tx.sprint.updateMany({
          where: { id: { not: id }, productId: existing.productId },
          data: { isActive: false },
        })
      }
      return tx.sprint.update({ where: { id }, data })
    })
    return Response.json({ sprint: sprintDTO(sprint) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update sprint"
    return jsonError(message, message.includes("JSON") ? 400 : 500)
  }
}
