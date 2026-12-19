import { prisma } from "@/lib/prisma"
import { jsonError, pageParams, productDTO, productTreeInclude, sprintDTO } from "@/lib/scrum"

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const productId = url.searchParams.get("productId")
    const summary = url.searchParams.get("summary") !== "false"
    const { limit, offset, q } = pageParams(url, 20, 50)
    const sprints = await prisma.sprint.findMany({
      where: productId ? { productId } : undefined,
      orderBy: { startDate: "desc" },
    })

    if (!summary) {
      const products = await prisma.product.findMany({
        where: productId ? { id: productId } : undefined,
        include: productTreeInclude,
        orderBy: { updatedAt: "desc" },
      })
      if (productId && products.length === 0) return jsonError("Product not found", 404)
      return Response.json({
        products: products.map(productDTO),
        sprints: sprints.map(sprintDTO),
      })
    }

    const products = await prisma.product.findMany({
      where: productId ? { id: productId } : undefined,
      orderBy: { updatedAt: "desc" },
      select: { id: true, name: true, description: true, docPath: true, createdAt: true, updatedAt: true },
    })
    if (productId && products.length === 0) return jsonError("Product not found", 404)

    const trees = await Promise.all(
      products.map(async (product) => {
        const where = {
          productId: product.id,
          ...(q
            ? {
                OR: [
                  { title: { contains: q } },
                  { features: { some: { title: { contains: q } } } },
                  { features: { some: { tasks: { some: { title: { contains: q } } } } } },
                ],
              }
            : {}),
        }
        const [epics, total, featureCount, taskCount] = await Promise.all([
          prisma.epic.findMany({
            where,
            orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
            skip: productId ? offset : 0,
            take: productId ? limit : 8,
            include: { _count: { select: { features: true } } },
          }),
          prisma.epic.count({ where }),
          prisma.feature.count({ where: { epic: { productId: product.id } } }),
          prisma.task.count({ where: { feature: { epic: { productId: product.id } } } }),
        ])
        return {
          ...product,
          createdAt: product.createdAt.toISOString(),
          updatedAt: product.updatedAt.toISOString(),
          totals: { epics: total, features: featureCount, tasks: taskCount },
          epics: epics.map((epic) => ({
            id: epic.id,
            productId: epic.productId,
            title: epic.title,
            orderIndex: epic.orderIndex,
            docPath: epic.docPath,
            featureCount: epic._count.features,
          })),
          page: { total, limit: productId ? limit : 8, offset: productId ? offset : 0 },
        }
      }),
    )

    return Response.json({ products: trees, sprints: sprints.map(sprintDTO) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load scrum tree"
    return jsonError(message, 500)
  }
}
