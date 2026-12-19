import type {
  Epic,
  EpicStatus,
  Feature,
  FeatureStatus,
  Product,
  Sprint,
  Task,
  TaskStatus,
} from "@prisma/client"

export const EPIC_STATUSES = ["BACKLOG", "IN_PROGRESS", "DONE"] as const
export const FEATURE_STATUSES = ["BACKLOG", "IN_PROGRESS", "DONE"] as const
export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const

export type TaskDTO = {
  id: string
  featureId: string
  sprintId: string | null
  title: string
  status: TaskStatus
  orderIndex: number
  docPath: string
  createdAt: string
  updatedAt: string
}

export type FeatureDTO = {
  id: string
  epicId: string
  title: string
  priority: number
  status: FeatureStatus
  docPath: string
  createdAt: string
  updatedAt: string
  tasks: TaskDTO[]
}

export type EpicDTO = {
  id: string
  productId: string
  title: string
  status: EpicStatus
  orderIndex: number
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

export function taskDTO(task: Task): TaskDTO {
  return {
    id: task.id,
    featureId: task.featureId,
    sprintId: task.sprintId,
    title: task.title,
    status: task.status,
    orderIndex: task.orderIndex,
    docPath: task.docPath,
    createdAt: iso(task.createdAt),
    updatedAt: iso(task.updatedAt),
  }
}

export function featureDTO(feature: Feature & { tasks: Task[] }): FeatureDTO {
  return {
    id: feature.id,
    epicId: feature.epicId,
    title: feature.title,
    priority: feature.priority,
    status: feature.status,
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
    status: epic.status,
    orderIndex: epic.orderIndex,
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
