import { prisma } from "@/lib/prisma"
import { ensureSpecFile, featureDocPath } from "@/lib/docs-sync"
import { featureDTO, jsonError, readJson, requiredString } from "@/lib/scrum"

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    const epicId = requiredString(body.epicId, "epicId")
    const title = requiredString(body.title, "title")
    const epic = await prisma.epic.findUnique({ where: { id: epicId } })
    if (!epic) return jsonError("Epic not found", 404)

    const last = await prisma.feature.findFirst({
      where: { epicId },
      orderBy: { priority: "desc" },
      select: { priority: true },
    })
    const priority =
      typeof body.priority === "number" && Number.isFinite(body.priority)
        ? Math.trunc(body.priority)
        : (last?.priority ?? 0) + 1
    const docPath =
      typeof body.docPath === "string" && body.docPath.trim()
        ? body.docPath.trim()
        : featureDocPath(epic.docPath, title, priority)

    const feature = await prisma.feature.create({
      data: {
        epicId,
        title,
        priority,
        docPath,
      },
      include: { tasks: true },
    })
    await ensureSpecFile(feature.docPath, "feature", feature.title)
    return Response.json({ feature: featureDTO(feature) }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create feature"
    return jsonError(message, message.includes("required") || message.includes("JSON") ? 400 : 500)
  }
}
