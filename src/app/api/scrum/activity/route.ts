import { prisma } from "@/lib/prisma"
import { actorKind, jsonError, type ActivityDayDTO, type ActorCompletionDTO, type ProfileStatsDTO } from "@/lib/scrum"

function dayKey(value: Date) {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, "0")
  const day = String(value.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function emptyDay(date: string): ActivityDayDTO {
  return {
    date,
    total: 0,
    human: 0,
    agent: 0,
    completed: 0,
    loggedMinutes: 0,
    humanCompleted: 0,
    agentCompleted: 0,
    completionsByActor: {},
  }
}

function streaks(days: ActivityDayDTO[]) {
  let longest = 0
  let current = 0
  let run = 0
  for (const day of days) {
    if (day.total > 0) {
      run += 1
      longest = Math.max(longest, run)
    } else {
      run = 0
    }
  }
  for (let index = days.length - 1; index >= 0; index -= 1) {
    if (days[index].total > 0) current += 1
    else break
  }
  return { longestStreak: longest, currentStreak: current }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const productId = url.searchParams.get("productId")
    if (!productId) return jsonError("productId is required")

    const days = Math.min(366, Math.max(28, Number(url.searchParams.get("days") ?? 140) || 140))
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    start.setDate(start.getDate() - (days - 1))

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, createdAt: true },
    })
    if (!product) return jsonError("Product not found", 404)

    const activities = await prisma.taskActivity.findMany({
      where: {
        createdAt: { gte: start },
        OR: [{ kind: "TIME" }, { kind: "STATUS", toStatus: "DONE" }],
        task: { feature: { epic: { productId } } },
      },
      select: { createdAt: true, actorType: true, actorName: true, kind: true, durationMinutes: true },
    })

    const byDay = new Map<string, ActivityDayDTO>()
    for (let index = 0; index < days; index += 1) {
      const date = new Date(start)
      date.setDate(start.getDate() + index)
      const key = dayKey(date)
      byDay.set(key, emptyDay(key))
    }

    const agentCounts = new Map<string, number>()
    const actorCompletions = new Map<string, ActorCompletionDTO>()
    let completedTotal = 0
    let loggedMinutes = 0
    let humanCompleted = 0
    let agentCompleted = 0

    for (const activity of activities) {
      const key = dayKey(activity.createdAt)
      const bucket = byDay.get(key)
      if (!bucket) continue
      const agent = actorKind(activity.actorType) === "agent"
      if (activity.kind === "TIME") {
        const minutes = Math.max(1, activity.durationMinutes ?? 1)
        bucket.loggedMinutes += minutes
        bucket.total += minutes
        loggedMinutes += minutes
        if (agent) bucket.agent += minutes
        else bucket.human += minutes
      } else {
        bucket.completed += 1
        bucket.total += 1
        completedTotal += 1
        bucket.completionsByActor[activity.actorName] = (bucket.completionsByActor[activity.actorName] ?? 0) + 1
        const current = actorCompletions.get(activity.actorName)
        actorCompletions.set(activity.actorName, {
          name: activity.actorName,
          actorType: agent ? "agent" : "human",
          completed: (current?.completed ?? 0) + 1,
        })
        if (agent) {
          bucket.agent += 1
          bucket.agentCompleted += 1
          agentCompleted += 1
          agentCounts.set(activity.actorName, (agentCounts.get(activity.actorName) ?? 0) + 1)
        } else {
          bucket.human += 1
          bucket.humanCompleted += 1
          humanCompleted += 1
        }
      }
    }

    const dayList = [...byDay.values()]
    const { longestStreak, currentStreak } = streaks(dayList)
    const longestAgent =
      [...agentCounts.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0]?.[0] ?? null
    const joinedDays = Math.max(1, Math.round((Date.now() - product.createdAt.getTime()) / 86400000))

    const profile: ProfileStatsDTO = {
      joinedDays,
      createdAt: product.createdAt.toISOString(),
      agentCount: agentCounts.size,
      longestAgent,
      longestStreak,
      currentStreak,
      completedTotal,
      loggedMinutes,
      humanCompleted,
      agentCompleted,
      actorCompletions: [...actorCompletions.values()].sort(
        (left, right) => right.completed - left.completed || left.name.localeCompare(right.name),
      ),
    }

    return Response.json({ days: dayList, profile })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load activity"
    return jsonError(message, 500)
  }
}
