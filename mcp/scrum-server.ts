import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"

const TASK_STATUSES = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const
const ITEM_KINDS = ["epic", "feature", "task"] as const

function apiBase() {
  return (process.env.SCRUM_API_URL || "http://localhost:3600").replace(/\/$/, "")
}

function agentActor(actorName?: string) {
  const name = actorName?.trim() || process.env.MCP_ACTOR_NAME?.trim() || "Claude"
  return { actorType: "AGENT" as const, actorName: name }
}

async function api(path: string, init?: RequestInit) {
  const response = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  })
  const text = await response.text()
  let body: unknown = text
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? String((body as { error: unknown }).error)
        : text || response.statusText
    throw new Error(`${response.status} ${message}`)
  }
  return body
}

function ok(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  }
}

function fail(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  }
}

function itemPath(kind: (typeof ITEM_KINDS)[number], id: string) {
  if (kind === "epic") return `/api/scrum/epics/${encodeURIComponent(id)}`
  if (kind === "feature") return `/api/scrum/features/${encodeURIComponent(id)}`
  return `/api/scrum/tasks/${encodeURIComponent(id)}`
}

const server = new McpServer({
  name: "glob-scrum",
  version: "1.3.1",
})

server.registerTool(
  "get_project_tree",
  {
    description:
      "Return a paged Scrum summary: products, epic titles with feature counts, and sprints. Use list_features, list_tasks, search_items, or get_sprint_board to drill in. Pass full=true only for a small product.",
    inputSchema: {
      productId: z.string().optional().describe("Optional product id. Omit to return every product."),
      q: z.string().optional().describe("Optional keyword filter on epic, feature, or task titles."),
      limit: z.number().int().optional().describe("Max epics to return. Defaults to 20."),
      offset: z.number().int().optional().describe("Epic offset for paging."),
      full: z.boolean().optional().describe("When true, return the nested tree. Avoid this on large products."),
    },
  },
  async ({ productId, q, limit, offset, full }) => {
    try {
      const params = new URLSearchParams()
      if (productId) params.set("productId", productId)
      if (q) params.set("q", q)
      if (limit) params.set("limit", String(limit))
      if (offset) params.set("offset", String(offset))
      if (full) params.set("summary", "false")
      const query = params.toString() ? `?${params.toString()}` : ""
      return ok(await api(`/api/scrum/tree${query}`))
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "list_features",
  {
    description: "List a page of Features under one Epic, with task counts.",
    inputSchema: {
      epicId: z.string().describe("Epic id"),
      q: z.string().optional().describe("Optional title filter"),
      limit: z.number().int().optional().describe("Page size. Defaults to 20."),
      offset: z.number().int().optional().describe("Offset for paging."),
    },
  },
  async ({ epicId, q, limit, offset }) => {
    try {
      const params = new URLSearchParams()
      if (q) params.set("q", q)
      if (limit) params.set("limit", String(limit))
      if (offset) params.set("offset", String(offset))
      const query = params.toString() ? `?${params.toString()}` : ""
      return ok(await api(`/api/scrum/epics/${encodeURIComponent(epicId)}${query}`))
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "list_tasks",
  {
    description:
      "List a page of Tasks under one Feature, including startedAt, reviewAt, completedAt, assignedToSprintAt, and durationMinutes.",
    inputSchema: {
      featureId: z.string().describe("Feature id"),
      q: z.string().optional().describe("Optional title filter"),
      backlogOnly: z.boolean().optional().describe("When true, return only tasks still in the Product Backlog."),
      limit: z.number().int().optional().describe("Page size. Defaults to 30."),
      offset: z.number().int().optional().describe("Offset for paging."),
    },
  },
  async ({ featureId, q, backlogOnly, limit, offset }) => {
    try {
      const params = new URLSearchParams()
      if (q) params.set("q", q)
      if (backlogOnly) params.set("backlog", "true")
      if (limit) params.set("limit", String(limit))
      if (offset) params.set("offset", String(offset))
      const query = params.toString() ? `?${params.toString()}` : ""
      return ok(await api(`/api/scrum/features/${encodeURIComponent(featureId)}${query}`))
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "search_items",
  {
    description: "Search epics, features, and tasks in a product by keyword. Returns a short match list with lineage.",
    inputSchema: {
      productId: z.string().describe("Product id"),
      q: z.string().describe("Keyword"),
    },
  },
  async ({ productId, q }) => {
    try {
      return ok(
        await api(`/api/scrum/search?productId=${encodeURIComponent(productId)}&q=${encodeURIComponent(q)}`),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "get_sprint_board",
  {
    description:
      "Return a paged Kanban snapshot for a sprint, grouped by TODO, IN_PROGRESS, REVIEW, and DONE. Tasks include durationMinutes and lifecycle timestamps.",
    inputSchema: {
      sprintId: z.string().describe("Sprint id"),
      q: z.string().optional().describe("Optional keyword filter"),
      status: z.enum(TASK_STATUSES).optional().describe("Optional single column"),
      limit: z.number().int().optional().describe("Cards per column. Defaults to 12."),
      offset: z.number().int().optional().describe("Offset when status is set."),
    },
  },
  async ({ sprintId, q, status, limit, offset }) => {
    try {
      const params = new URLSearchParams()
      if (q) params.set("q", q)
      if (status) params.set("status", status)
      if (limit) params.set("limit", String(limit))
      if (offset) params.set("offset", String(offset))
      const query = params.toString() ? `?${params.toString()}` : ""
      return ok(await api(`/api/scrum/sprints/${encodeURIComponent(sprintId)}/board${query}`))
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "create_epic",
  {
    description: "Create an Epic under a Product. This also creates the Epic Markdown spec file.",
    inputSchema: {
      productId: z.string().describe("Parent product id"),
      title: z.string().describe("Epic title, for example RANS"),
      orderIndex: z.number().int().optional().describe("Optional sort order"),
    },
  },
  async ({ productId, title, orderIndex }) => {
    try {
      return ok(
        await api("/api/scrum/epics", {
          method: "POST",
          body: JSON.stringify({ productId, title, orderIndex }),
        }),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "create_feature",
  {
    description: "Create a Feature under an Epic. This also creates the Feature Markdown spec file.",
    inputSchema: {
      epicId: z.string().describe("Parent epic id"),
      title: z.string().describe("Feature title, for example k-epsilon"),
      priority: z.number().int().optional().describe("Optional priority. Lower numbers sort first."),
    },
  },
  async ({ epicId, title, priority }) => {
    try {
      return ok(
        await api("/api/scrum/features", {
          method: "POST",
          body: JSON.stringify({ epicId, title, priority }),
        }),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "create_task",
  {
    description:
      "Create a Task under a Feature. New tasks start in the Product Backlog with sprintId null. This also creates the Task Markdown spec file. Records the caller as an AGENT; pass actorName to identify the agent.",
    inputSchema: {
      featureId: z.string().describe("Parent feature id"),
      title: z.string().describe("Task title"),
      orderIndex: z.number().int().optional().describe("Optional sort order"),
      actorName: z.string().optional().describe('Agent name to record, for example "Claude Code". Defaults to MCP_ACTOR_NAME or Claude.'),
    },
  },
  async ({ featureId, title, orderIndex, actorName }) => {
    try {
      return ok(
        await api("/api/scrum/tasks", {
          method: "POST",
          body: JSON.stringify({ featureId, title, orderIndex, ...agentActor(actorName) }),
        }),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "assign_task_to_sprint",
  {
    description:
      "Move a Task into a Sprint backlog, or return it to the Product Backlog. Only Tasks can enter a Sprint. Records the caller as an AGENT; pass actorName to identify the agent.",
    inputSchema: {
      taskId: z.string().describe("Task id"),
      sprintId: z
        .string()
        .nullable()
        .describe("Sprint id to assign, or null to return the task to the Product Backlog"),
      actorName: z.string().optional().describe('Agent name to record, for example "Claude Desktop". Defaults to MCP_ACTOR_NAME or Claude.'),
    },
  },
  async ({ taskId, sprintId, actorName }) => {
    try {
      return ok(
        await api(`/api/scrum/tasks/${encodeURIComponent(taskId)}`, {
          method: "PATCH",
          body: JSON.stringify({ sprintId, ...agentActor(actorName) }),
        }),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "get_task",
  {
    description:
      "Fetch one Task by id, including actorType, actorName, lifecycle timestamps, and the activity timeline.",
    inputSchema: {
      taskId: z.string().describe("Task id"),
    },
  },
  async ({ taskId }) => {
    try {
      return ok(await api(`/api/scrum/tasks/${encodeURIComponent(taskId)}`))
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "update_task_actor",
  {
    description:
      "Correct a Task actor after a mistaken attribution. MCP calls record AGENT by default; pass actorName to set the agent name.",
    inputSchema: {
      taskId: z.string().describe("Task id"),
      actorName: z.string().optional().describe('Agent name to record, for example "Claude". Defaults to MCP_ACTOR_NAME or Claude.'),
    },
  },
  async ({ taskId, actorName }) => {
    try {
      return ok(
        await api(`/api/scrum/tasks/${encodeURIComponent(taskId)}`, {
          method: "PATCH",
          body: JSON.stringify(agentActor(actorName)),
        }),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "get_next_task",
  {
    description:
      "Fetch the next TODO or IN_PROGRESS task in the active Sprint, including parent lineage and docPaths for the task, feature, epic, and product specs.",
    inputSchema: {
      productId: z.string().optional().describe("Optional product id. Pass this when more than one product has an active sprint."),
    },
  },
  async ({ productId }) => {
    try {
      const query = productId ? `?productId=${encodeURIComponent(productId)}` : ""
      return ok(await api(`/api/scrum/sprints/active/next-task${query}`))
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "update_task_status",
  {
    description:
      "Update a Task status to TODO, IN_PROGRESS, REVIEW, or DONE. Records the caller as an AGENT; pass actorName to identify the agent.",
    inputSchema: {
      taskId: z.string().describe("Task id"),
      status: z.enum(TASK_STATUSES).describe("New task status"),
      actorName: z.string().optional().describe('Agent name to record, for example "Claude Code". Defaults to MCP_ACTOR_NAME or Claude.'),
    },
  },
  async ({ taskId, status, actorName }) => {
    try {
      return ok(
        await api(`/api/scrum/tasks/${encodeURIComponent(taskId)}`, {
          method: "PATCH",
          body: JSON.stringify({ status, ...agentActor(actorName) }),
        }),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "delete_item",
  {
    description: "Delete an Epic, Feature, or Task, including its Markdown spec files when safe.",
    inputSchema: {
      kind: z.enum(ITEM_KINDS).describe("Item type: epic, feature, or task"),
      id: z.string().describe("Item id"),
    },
  },
  async ({ kind, id }) => {
    try {
      return ok(await api(itemPath(kind, id), { method: "DELETE" }))
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "create_sprint",
  {
    description: "Create a Sprint for one product. Optionally mark it active; activating one sprint deactivates the other sprints in that product.",
    inputSchema: {
      productId: z.string().describe("Product id that owns this sprint"),
      name: z.string().describe("Sprint name"),
      goal: z.string().optional().describe("Sprint goal"),
      startDate: z.string().describe("Start date, ISO or YYYY-MM-DD"),
      endDate: z.string().describe("End date, ISO or YYYY-MM-DD"),
      isActive: z.boolean().optional().describe("Whether this sprint should become the active sprint"),
    },
  },
  async ({ productId, name, goal, startDate, endDate, isActive }) => {
    try {
      return ok(
        await api("/api/scrum/sprints", {
          method: "POST",
          body: JSON.stringify({ productId, name, goal, startDate, endDate, isActive }),
        }),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "activate_sprint",
  {
    description: "Mark a Sprint as the active sprint that MCP agents read.",
    inputSchema: {
      sprintId: z.string().describe("Sprint id to activate"),
    },
  },
  async ({ sprintId }) => {
    try {
      return ok(
        await api(`/api/scrum/sprints/${encodeURIComponent(sprintId)}`, {
          method: "PATCH",
          body: JSON.stringify({ isActive: true }),
        }),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "read_spec",
  {
    description: "Read the Markdown spec file for a product, epic, feature, or task docPath.",
    inputSchema: {
      docPath: z.string().describe("Spec path such as /docs/scrum/.../task-01.md"),
    },
  },
  async ({ docPath }) => {
    try {
      return ok(await api(`/api/scrum/docs?docPath=${encodeURIComponent(docPath)}`))
    } catch (error) {
      return fail(error)
    }
  },
)

server.registerTool(
  "update_spec",
  {
    description: "Write Markdown content to a spec file identified by docPath.",
    inputSchema: {
      docPath: z.string().describe("Spec path such as /docs/scrum/.../FEATURE.md"),
      content: z.string().describe("Full Markdown content to save"),
    },
  },
  async ({ docPath, content }) => {
    try {
      return ok(
        await api("/api/scrum/docs", {
          method: "PUT",
          body: JSON.stringify({ docPath, content }),
        }),
      )
    } catch (error) {
      return fail(error)
    }
  },
)

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error)
  console.error(message)
  process.exit(1)
})
