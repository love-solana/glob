import { prisma } from "@/lib/prisma"
import { jsonError, optionalString, readJson, requiredString, sprintDTO } from "@/lib/scrum"

function parseDate(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${field} is required`)
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${field} must be a valid date`)
  }
  return date
}

export async function GET() {
  try {
    const sprints = await prisma.sprint.findMany({ orderBy: { startDate: "desc" } })
    return Response.json({ sprints: sprints.map(sprintDTO) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to list sprints"
    return jsonError(message, 500)
  }
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    const name = requiredString(body.name, "name")
    const goal = optionalString(body.goal)
    const startDate = parseDate(body.startDate, "startDate")
    const endDate = parseDate(body.endDate, "endDate")
    if (endDate < startDate) {
      return jsonError("endDate must be on or after startDate")
    }
    const isActive = body.isActive === true

    const sprint = await prisma.$transaction(async (tx) => {
      if (isActive) {
        await tx.sprint.updateMany({ data: { isActive: false } })
      }
      return tx.sprint.create({
        data: { name, goal, startDate, endDate, isActive },
      })
    })
    return Response.json({ sprint: sprintDTO(sprint) }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create sprint"
    return jsonError(message, message.includes("required") || message.includes("JSON") || message.includes("date") ? 400 : 500)
  }
}
