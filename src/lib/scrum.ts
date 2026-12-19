import type { ActorType, Epic, Feature, Product, Sprint, Task, TaskActivity, TaskStatus } from "@prisma/client"

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const
export const ACTOR_TYPES = ["human", "agent"] as const
export type ActorKind = (typeof ACTOR_TYPES)[number]

export type TaskDTO = {
  id: string
  featureId: string
  sprintId: string | null
  title: string
  status: TaskStatus
  orderIndex: number
  isHidden: boolean
  docPath: string
  assignedToSprintAt: string | null
  startedAt: string | null
  reviewAt: string | null
  completedAt: string | null
  durationMinutes: number | null
  actorType: ActorKind
  actorName: string
  createdAt: string
  updatedAt: string
}

export type TaskActivityDTO = {
  id: string
  taskId: string
  kind: string
  fromStatus: TaskStatus | null
  toStatus: TaskStatus | null
  actorType: ActorKind
  actorName: string
  durationMinutes: number | null
  timestamp: string
}

export type FeatureDTO = {
  id: string
  epicId: string
  title: string
  priority: number
  isHidden: boolean
  docPath: string
  createdAt: string
  updatedAt: string
  tasks: TaskDTO[]
}

export type EpicDTO = {
  id: string
  productId: string
  title: string
  orderIndex: number
  isHidden: boolean
  docPath: string
  createdAt: string
  updatedAt: string
  features: FeatureDTO[]
}

export type ProductDTO = {
  id: string
  name: string
  description: string
  docPath: string
  createdAt: string
  updatedAt: string
  epics: EpicDTO[]
}

export type ProductCardDTO = {
  id: string
  name: string
  description: string
  docPath: string
  createdAt: string
  updatedAt: string
  epicCount: number
  featureCount: number
  taskCount: number
  backlogCount: number
}

export type SprintDTO = {
  id: string
  productId: string
  name: string
  goal: string
  startDate: string
  endDate: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type ScrumTreeDTO = {
  products: ProductDTO[]
  sprints: SprintDTO[]
}

export type SpecTarget = {
  kind: "product" | "epic" | "feature" | "task"
  id: string
  title: string
  docPath: string
}

type ProductWithTree = Product & {
  epics: (Epic & {
    features: (Feature & { tasks: Task[] })[]
  })[]
}

export function iso(value: Date) {
  return value.toISOString()
}

export function isoOrNull(value: Date | null) {
  return value ? value.toISOString() : null
}

export function taskDurationMinutes(task: Pick<Task, "startedAt" | "completedAt">) {
  if (!task.startedAt) return null
  const end = task.completedAt ?? new Date()
  return Math.max(0, Math.round((end.getTime() - task.startedAt.getTime()) / 60000))
}

export function taskDTO(task: Task): TaskDTO {
  return {
    id: task.id,
    featureId: task.featureId,
    sprintId: task.sprintId,
    title: task.title,
    status: task.status,
    orderIndex: task.orderIndex,
    isHidden: task.isHidden,
    docPath: task.docPath,
    assignedToSprintAt: isoOrNull(task.assignedToSprintAt),
    startedAt: isoOrNull(task.startedAt),
    reviewAt: isoOrNull(task.reviewAt),
    completedAt: isoOrNull(task.completedAt),
    durationMinutes: taskDurationMinutes(task),
    actorType: actorKind(task.actorType),
    actorName: task.actorName,
    createdAt: iso(task.createdAt),
    updatedAt: iso(task.updatedAt),
  }
}

export function actorKind(value: ActorType | string): ActorKind {
  return value === "AGENT" || value === "agent" ? "agent" : "human"
}

export function parseActorType(value: unknown): ActorType | null {
  if (value === "agent" || value === "AGENT") return "AGENT"
  if (value === "human" || value === "HUMAN") return "HUMAN"
  return null
}

export function activityDTO(activity: TaskActivity): TaskActivityDTO {
  return {
    id: activity.id,
    taskId: activity.taskId,
    kind: activity.kind,
    fromStatus: activity.fromStatus,
    toStatus: activity.toStatus,
    actorType: actorKind(activity.actorType),
    actorName: activity.actorName,
    durationMinutes: activity.durationMinutes,
    timestamp: iso(activity.createdAt),
  }
}

export function featureDTO(feature: Feature & { tasks: Task[] }): FeatureDTO {
  return {
    id: feature.id,
    epicId: feature.epicId,
    title: feature.title,
    priority: feature.priority,
    isHidden: feature.isHidden,
    docPath: feature.docPath,
    createdAt: iso(feature.createdAt),
    updatedAt: iso(feature.updatedAt),
    tasks: [...feature.tasks]
      .sort((a, b) => a.orderIndex - b.orderIndex || a.createdAt.getTime() - b.createdAt.getTime())
      .map(taskDTO),
  }
}

export function epicDTO(epic: Epic & { features: (Feature & { tasks: Task[] })[] }): EpicDTO {
  return {
    id: epic.id,
    productId: epic.productId,
    title: epic.title,
    orderIndex: epic.orderIndex,
    isHidden: epic.isHidden,
    docPath: epic.docPath,
    createdAt: iso(epic.createdAt),
    updatedAt: iso(epic.updatedAt),
    features: [...epic.features]
      .sort((a, b) => a.priority - b.priority || a.createdAt.getTime() - b.createdAt.getTime())
      .map(featureDTO),
  }
}

export function productDTO(product: ProductWithTree): ProductDTO {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    docPath: product.docPath,
    createdAt: iso(product.createdAt),
    updatedAt: iso(product.updatedAt),
    epics: [...product.epics]
      .sort((a, b) => a.orderIndex - b.orderIndex || a.createdAt.getTime() - b.createdAt.getTime())
      .map(epicDTO),
  }
}

export function sprintDTO(sprint: Sprint): SprintDTO {
  return {
    id: sprint.id,
    productId: sprint.productId,
    name: sprint.name,
    goal: sprint.goal,
    startDate: iso(sprint.startDate),
    endDate: iso(sprint.endDate),
    isActive: sprint.isActive,
    createdAt: iso(sprint.createdAt),
    updatedAt: iso(sprint.updatedAt),
  }
}

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && TASK_STATUSES.includes(value as TaskStatus)
}

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status })
}

export async function readJson(request: Request) {
  try {
    return (await request.json()) as Record<string, unknown>
  } catch {
    throw new Error("Invalid JSON body")
  }
}

export function requiredString(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${field} is required`)
  }
  return value.trim()
}

export function optionalString(value: unknown) {
  return typeof value === "string" ? value.trim() : ""
}

export const productTreeInclude = {
  epics: {
    include: {
      features: {
        include: {
          tasks: true,
        },
      },
    },
  },
} as const

export type EpicSummaryDTO = {
  id: string
  productId: string
  title: string
  orderIndex: number
  docPath: string
  featureCount: number
  taskCount: number
  doneCount: number
  backlogCount: number
  statusCounts: Record<(typeof TASK_STATUSES)[number], number>
  taskStatuses: Array<(typeof TASK_STATUSES)[number]>
}

export type FeatureSummaryDTO = {
  id: string
  epicId: string
  title: string
  priority: number
  docPath: string
  taskCount: number
  doneCount: number
  backlogCount: number
}

export type BoardTaskDTO = TaskDTO & {
  featureTitle: string
  epicTitle: string
  epicId: string
}

export type TaskListItemDTO = BoardTaskDTO & {
  productId: string
  sprintName: string | null
}

export type TaskDetailDTO = TaskListItemDTO & {
  productName: string
  featureDocPath: string
  epicDocPath: string
  activities: TaskActivityDTO[]
}

export type ActivityDayDTO = {
  date: string
  total: number
  human: number
  agent: number
  completed: number
  loggedMinutes: number
  humanCompleted: number
  agentCompleted: number
  completionsByActor: Record<string, number>
}

export type ActorCompletionDTO = {
  name: string
  actorType: ActorKind
  completed: number
}

export type ProfileStatsDTO = {
  joinedDays: number
  createdAt: string
  agentCount: number
  longestAgent: string | null
  longestStreak: number
  currentStreak: number
  completedTotal: number
  loggedMinutes: number
  humanCompleted: number
  agentCompleted: number
  actorCompletions: ActorCompletionDTO[]
}

export function formatDuration(minutes: number | null) {
  if (minutes == null) return "—"
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}

const EPIC_COLORS = ["#e08a4f", "#6aa8c9", "#6fbf8a", "#c9a36a", "#b48ad4", "#d47a8a", "#7aa0d4"]

export function epicColor(id: string) {
  let hash = 0
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0
  }
  return EPIC_COLORS[hash % EPIC_COLORS.length]
}

export type BacklogPageDTO = {
  product: {
    id: string
    name: string
    description: string
    docPath: string
  }
  totals: {
    epics: number
    features: number
    tasks: number
    backlogTasks: number
  }
  epics: EpicSummaryDTO[]
  total: number
  limit: number
  offset: number
  sprints: SprintDTO[]
}

export function pageParams(url: URL, fallbackLimit = 20, maxLimit = 100) {
  const rawLimit = Number(url.searchParams.get("limit") ?? fallbackLimit)
  const rawOffset = Number(url.searchParams.get("offset") ?? 0)
  const limit = Math.min(maxLimit, Math.max(1, Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : fallbackLimit))
  const offset = Math.max(0, Number.isFinite(rawOffset) ? Math.trunc(rawOffset) : 0)
  const q = (url.searchParams.get("q") ?? "").trim()
  return { limit, offset, q }
}
