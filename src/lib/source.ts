import { asKind, type NoteKind } from "@/lib/types"

const MAX_BYTES = 500_000

export async function pullSource(rawUrl: string): Promise<{
  title: string
  content: string
  kind: NoteKind
}> {
  let url: URL
  try {
    url = new URL(rawUrl.trim())
  } catch {
    throw new Error("That URL could not be read.")
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http and https links can be pulled in.")
  }
  if (url.username || url.password) {
    throw new Error("Remove the username and password from the link.")
  }
  if (isPrivateHost(url.hostname)) {
    throw new Error("That address is on a private network.")
  }

  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
    headers: {
      accept: "text/plain, text/markdown, text/html, image/svg+xml, */*;q=0.1",
      "user-agent": "GlobNotebook/0.1",
    },
  })

  if (!response.ok) {
    throw new Error(`The source replied with ${response.status}.`)
  }

  const finalUrl = new URL(response.url)
  if (isPrivateHost(finalUrl.hostname)) {
    throw new Error("That link redirected to a private network.")
  }

  const length = Number(response.headers.get("content-length") ?? "0")
  if (length > MAX_BYTES) {
    throw new Error("That source is larger than 500 KB.")
  }

  const bytes = await response.arrayBuffer()
  if (bytes.byteLength > MAX_BYTES) {
    throw new Error("That source is larger than 500 KB.")
  }

  const type = (response.headers.get("content-type") ?? "").toLowerCase()
  if (
    type.startsWith("image/") &&
    !type.includes("svg") ||
    type.includes("pdf") ||
    type.includes("octet-stream")
  ) {
    throw new Error("This importer keeps text, markdown, mermaid, and SVG.")
  }

  const text = new TextDecoder().decode(bytes).slice(0, 200_000)
  const kind = guessKind(finalUrl, type, text)
  const title = guessTitle(finalUrl, text, kind)
  const content = kind === "markdown" && /<html[\s>]/i.test(text) ? htmlToMarkdown(text) : text.trim()

  if (!content) {
    throw new Error("The source came back empty.")
  }

  return { title, content, kind }
}

function guessKind(url: URL, type: string, text: string): NoteKind {
  const path = url.pathname.toLowerCase()
  if (type.includes("svg") || path.endsWith(".svg") || text.trimStart().startsWith("<svg")) {
    return "svg"
  }
  if (path.endsWith(".mmd") || path.endsWith(".mermaid")) return "mermaid"
  return asKind("markdown")
}

function guessTitle(url: URL, text: string, kind: NoteKind) {
  if (kind === "markdown") {
    const heading = text.match(/^#\s+(.+)$/m)?.[1]?.trim()
    if (heading) return heading.slice(0, 140)
    const htmlTitle = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
    if (htmlTitle) return decode(htmlTitle).replace(/\s+/g, " ").trim().slice(0, 140)
  }
  const file = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() ?? "")
  return (file || url.hostname).slice(0, 140)
}

function htmlToMarkdown(html: string) {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ""
  const region =
    html.match(/<article[\s\S]*?<\/article>/i)?.[0] ??
    html.match(/<main[\s\S]*?<\/main>/i)?.[0] ??
    html
  const withoutNoise = region
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
  const markdown = withoutNoise
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n# $1\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n## $1\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n### $1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, "\n```\n$1\n```\n")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<a [^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)")
    .replace(/<[^>]+>/g, "")
  const body = decode(markdown).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()
  const heading = decode(title).replace(/\s+/g, " ").trim()
  if (heading && !body.startsWith("# ")) return `# ${heading}\n\n${body}`.slice(0, 200_000)
  return body.slice(0, 200_000)
}

function decode(value: string) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
}

function isPrivateHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd")
  ) {
    return true
  }

  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!match) return false
  const a = Number(match[1])
  const b = Number(match[2])
  if (a === 10 || a === 127 || a === 0) return true
  if (a === 169 && b === 254) return true
  if (a === 192 && b === 168) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  return false
}
