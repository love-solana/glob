import { prisma } from "@/lib/prisma"
import { ensureSpecFile, taskDocPath } from "@/lib/docs-sync"
import { isTaskStatus, jsonError, pageParams, parseActorType, readJson, requiredString, taskDTO } from "@/lib/scrum"
import type { ActorType } from "@prisma/client"

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const productId = url.searchParams.get("productId")
    const epicId = url.searchParams.get("epicId")
    const featureId = url.searchParams.get("featureId")
    if (!productId && !epicId && !featureId) {
      return jsonError("productId, epicId, or featureId is required")
    }

    const { limit, offset, q } = pageParams(url, 40, 80)
    const status = url.searchParams.get("status")
    const unassigned = url.searchParams.get("unassigned") === "true"
    const sprintId = url.searchParams.get("sprintId")

    const where = {
      ...(featureId ? { featureId } : {}),
      ...(epicId || productId
        ? {
            feature: {
              ...(epicId ? { epicId } : {}),
              ...(productId ? { epic: { productId } } : {}),
            },
          }
        : {}),
      ...(status && isTaskStatus(status) ? { status } : {}),
      ...(unassigned ? { sprintId: null } : {}),
      ...(sprintId ? { sprintId } : {}),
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

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        orderBy: [{ feature: { epic: { orderIndex: "asc" } } }, { orderIndex: "asc" }, { createdAt: "asc" }],
        skip: offset,
        take: limit,
        include: {
          sprint: { select: { name: true } },
          feature: {
            select: {
              title: true,
              epic: { select: { id: true, title: true, productId: true } },
            },
          },
        },
      }),
      prisma.task.count({ where }),
    ])

    return Response.json({
      tasks: tasks.map((task) => ({
        ...taskDTO(task),
        featureTitle: task.feature.title,
        epicId: task.feature.epic.id,
        epicTitle: task.feature.epic.title,
        productId: task.feature.epic.productId,
        sprintName: task.sprint?.name ?? null,
      })),
      total,
      limit,
      offset,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to list tasks"
    return jsonError(message, 500)
  }
}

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

    let actorType: ActorType = "HUMAN"
    if ("actorType" in body) {
      const parsed = parseActorType(body.actorType)
      if (!parsed) return jsonError("actorType must be human or agent")
      actorType = parsed
    }
    const actorName =
      typeof body.actorName === "string" && body.actorName.trim()
        ? body.actorName.trim()
        : actorType === "AGENT"
          ? "Claude"
          : "Human"

    const task = await prisma.$transaction(async (tx) => {
      const created = await tx.task.create({
        data: {
          featureId,
          title,
          orderIndex,
          docPath,
          sprintId: null,
          actorType,
          actorName,
        },
      })
      await tx.taskActivity.create({
        data: {
          taskId: created.id,
          kind: "CREATE",
          fromStatus: null,
          toStatus: "TODO",
          actorType,
          actorName,
        },
      })
      return created
    })
    await ensureSpecFile(task.docPath, "task", task.title)
    return Response.json({ task: taskDTO(task) }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create task"
    return jsonError(message, message.includes("required") || message.includes("JSON") ? 400 : 500)
  }
}
