import { prisma } from "@/lib/prisma"
import { ensureSpecFile, taskDocPath } from "@/lib/docs-sync"
import { jsonError, readJson, requiredString, taskDTO } from "@/lib/scrum"

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    const featureId = requiredString(body.featureId, "featureId")
    const title = requiredString(body.title, "title")
    const feature = await prisma.feature.findUnique({ where: { id: featureId } })
    if (!feature) return jsonError("Feature not found", 404)

    if (body.sprintId != null && body.sprintId !== "") {
      return jsonError("New tasks start in the Product Backlog. Assign them to a Sprint afterwards.")
    }

    const last = await prisma.task.findFirst({
      where: { featureId },
      orderBy: { orderIndex: "desc" },
      select: { orderIndex: true },
    })
    const orderIndex =
      typeof body.orderIndex === "number" && Number.isFinite(body.orderIndex)
        ? Math.trunc(body.orderIndex)
        : (last?.orderIndex ?? 0) + 1
    const docPath =
      typeof body.docPath === "string" && body.docPath.trim()
        ? body.docPath.trim()
        : taskDocPath(feature.docPath, orderIndex)

    const task = await prisma.task.create({
      data: {
        featureId,
        title,
        orderIndex,
        docPath,
        sprintId: null,
      },
    })
    await ensureSpecFile(task.docPath, "task", task.title)
    return Response.json({ task: taskDTO(task) }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create task"
    return jsonError(message, message.includes("required") || message.includes("JSON") ? 400 : 500)
  }
}
