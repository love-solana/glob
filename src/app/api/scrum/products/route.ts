import { prisma } from "@/lib/prisma"
import { ensureSpecFile, productDocPath } from "@/lib/docs-sync"
import {
  jsonError,
  optionalString,
  productDTO,
  productTreeInclude,
  readJson,
  requiredString,
} from "@/lib/scrum"

export async function GET() {
  try {
    const products = await prisma.product.findMany({
      include: {
        epics: {
          include: {
            features: { include: { tasks: { select: { id: true, sprintId: true } } } },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    })
    return Response.json({
      products: products.map((product) => {
        const features = product.epics.flatMap((epic) => epic.features)
        const tasks = features.flatMap((feature) => feature.tasks)
        return {
          id: product.id,
          name: product.name,
          description: product.description,
          docPath: product.docPath,
          createdAt: product.createdAt.toISOString(),
          updatedAt: product.updatedAt.toISOString(),
          epicCount: product.epics.length,
          featureCount: features.length,
          taskCount: tasks.length,
          backlogCount: tasks.filter((task) => task.sprintId === null).length,
        }
      }),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to list products"
    return jsonError(message, 500)
  }
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    const name = requiredString(body.name, "name")
    const description = optionalString(body.description)
    const created = await prisma.product.create({
      data: {
        name,
        description,
        docPath: "/docs/pending.md",
      },
    })
    const docPath =
      typeof body.docPath === "string" && body.docPath.trim()
        ? body.docPath.trim()
        : productDocPath(name, created.id)
    const product = await prisma.product.update({
      where: { id: created.id },
      data: { docPath },
      include: productTreeInclude,
    })
    await ensureSpecFile(product.docPath, "product", product.name, product.description)
    return Response.json({ product: productDTO(product) }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create product"
    return jsonError(message, message.includes("required") || message.includes("JSON") ? 400 : 500)
  }
}
