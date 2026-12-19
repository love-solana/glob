import { PrismaClient, type TaskStatus } from "@prisma/client"

const prisma = new PrismaClient()

const PRODUCT_ID = "cmxtltehz0000uvbsv4l7ovvy"
const EPIC_COUNT = 20
const FEATURE_COUNT = 1000
const TASKS_PER_FEATURE = 2
const STATUSES: TaskStatus[] = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"]

function pick<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)]
}

async function main() {
  const product = await prisma.product.findUnique({ where: { id: PRODUCT_ID } })
  if (!product) throw new Error("CFD Solver product not found")
  const sprint = await prisma.sprint.findFirst({ where: { isActive: true, productId: PRODUCT_ID } })
  if (!sprint) throw new Error("No active sprint")

  await prisma.epic.deleteMany({
    where: { productId: PRODUCT_ID, title: { startsWith: "Scale epic " } },
  })

  const epicRows = Array.from({ length: EPIC_COUNT }, (_, index) => {
    const n = String(index + 1).padStart(2, "0")
    return {
      productId: PRODUCT_ID,
      title: `Scale epic ${n}`,
      orderIndex: 100 + index,
      docPath: `/docs/scrum/scale-load/epic-${n}/EPIC.md`,
    }
  })
  await prisma.epic.createMany({ data: epicRows })
  const epics = await prisma.epic.findMany({
    where: { productId: PRODUCT_ID, title: { startsWith: "Scale epic " } },
    orderBy: { orderIndex: "asc" },
  })

  const featureRows = Array.from({ length: FEATURE_COUNT }, (_, index) => {
    const epic = epics[index % epics.length]
    const n = String(index + 1).padStart(4, "0")
    return {
      epicId: epic.id,
      title: `Scale feature ${n}`,
      priority: Math.floor(index / epics.length) + 1,
      docPath: `/docs/scrum/scale-load/${epic.id}/feat-${n}/FEATURE.md`,
    }
  })

  const chunk = 200
  for (let i = 0; i < featureRows.length; i += chunk) {
    await prisma.feature.createMany({ data: featureRows.slice(i, i + chunk) })
  }

  const features = await prisma.feature.findMany({
    where: { title: { startsWith: "Scale feature " } },
    select: { id: true, title: true },
  })

  const now = new Date()
  const taskRows = features.flatMap((feature, featureIndex) =>
    Array.from({ length: TASKS_PER_FEATURE }, (_, taskIndex) => {
      const inSprint = Math.random() < 0.5
      const status = inSprint ? pick(STATUSES) : "TODO"
      const started = status === "TODO" ? null : new Date(now.getTime() - Math.floor(Math.random() * 8_640_000))
      const review = status === "REVIEW" || status === "DONE" ? new Date(now.getTime() - 60_000) : null
      const completed = status === "DONE" ? now : null
      const n = String(featureIndex * TASKS_PER_FEATURE + taskIndex + 1).padStart(4, "0")
      return {
        featureId: feature.id,
        sprintId: inSprint ? sprint.id : null,
        title: `Scale task ${n}`,
        status,
        orderIndex: taskIndex + 1,
        docPath: `/docs/scrum/scale-load/${feature.id}/task-${String(taskIndex + 1).padStart(2, "0")}.md`,
        assignedToSprintAt: inSprint ? now : null,
        startedAt: started,
        reviewAt: review,
        completedAt: completed,
      }
    }),
  )

  for (let i = 0; i < taskRows.length; i += chunk) {
    await prisma.task.createMany({ data: taskRows.slice(i, i + chunk) })
  }

  const sprintTasks = taskRows.filter((task) => task.sprintId).length
  console.log(
    JSON.stringify(
      {
        epics: epics.length,
        features: features.length,
        tasks: taskRows.length,
        sprintTasks,
        backlogTasks: taskRows.length - sprintTasks,
      },
      null,
      2,
    ),
  )
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
