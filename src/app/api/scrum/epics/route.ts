import { prisma } from "@/lib/prisma"
import { ensureSpecFile, epicDocPath } from "@/lib/docs-sync"
import { epicDTO, jsonError, readJson, requiredString } from "@/lib/scrum"

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    const productId = requiredString(body.productId, "productId")
    const title = requiredString(body.title, "title")
    const product = await prisma.product.findUnique({ where: { id: productId } })
    if (!product) return jsonError("Product not found", 404)

    const last = await prisma.epic.findFirst({
      where: { productId },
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
        : epicDocPath(product.docPath, title, orderIndex)

    const epic = await prisma.epic.create({
      data: {
        productId,
        title,
        orderIndex,
        docPath,
      },
      include: { features: { include: { tasks: true } } },
    })
    await ensureSpecFile(epic.docPath, "epic", epic.title)
    return Response.json({ epic: epicDTO(epic) }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create epic"
    return jsonError(message, message.includes("required") || message.includes("JSON") ? 400 : 500)
  }
}
