import { prisma } from "@/lib/prisma"
import { jsonError, productDTO, productTreeInclude, sprintDTO } from "@/lib/scrum"

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const productId = url.searchParams.get("productId")
    const [products, sprints] = await Promise.all([
      prisma.product.findMany({
        where: productId ? { id: productId } : undefined,
        include: productTreeInclude,
        orderBy: { updatedAt: "desc" },
      }),
      prisma.sprint.findMany({ orderBy: { startDate: "desc" } }),
    ])
    if (productId && products.length === 0) {
      return jsonError("Product not found", 404)
    }
    return Response.json({
      products: products.map(productDTO),
      sprints: sprints.map(sprintDTO),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load scrum tree"
    return jsonError(message, 500)
  }
}
