import { readSpec, writeSpec } from "@/lib/docs-sync"
import { jsonError, readJson, requiredString } from "@/lib/scrum"

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const docPath = url.searchParams.get("docPath")
    if (!docPath) return jsonError("docPath is required")
    const spec = await readSpec(docPath)
    return Response.json(spec)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to read spec"
    const status = message.includes("docPath") || message.includes("Markdown") ? 400 : 500
    return jsonError(message, status)
  }
}

export async function PUT(request: Request) {
  try {
    const body = await readJson(request)
    const docPath = requiredString(body.docPath, "docPath")
    if (typeof body.content !== "string") {
      return jsonError("content must be a string")
    }
    const spec = await writeSpec(docPath, body.content)
    return Response.json(spec)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to write spec"
    const status =
      message.includes("required") ||
      message.includes("JSON") ||
      message.includes("docPath") ||
      message.includes("Markdown")
        ? 400
        : 500
    return jsonError(message, status)
  }
}
