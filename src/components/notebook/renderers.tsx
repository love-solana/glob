"use client"

import DOMPurify from "dompurify"
import { useEffect, useId, useState, useSyncExternalStore } from "react"
import ReactMarkdown from "react-markdown"
import rehypeKatex from "rehype-katex"
import remarkGfm from "remark-gfm"
import remarkMath from "remark-math"
import "katex/dist/katex.min.css"

export function MarkdownView({ content, title }: { content: string; title?: string }) {
  const body = stripMatchingTitle(content, title)
  if (!body.trim()) {
    return (
      <p className="text-[15px] leading-relaxed text-paper-muted">
        This circle is still empty. Switch to edit and write the note, or paste a page into it.
      </p>
    )
  }

  return (
    <article dir="auto" className="note-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a: ({ href, children }) => {
            const safe = typeof href === "string" && /^https?:/i.test(href) ? href : undefined
            if (!safe) return <span>{children}</span>
            return (
              <a href={safe} target="_blank" rel="noreferrer">
                {children}
              </a>
            )
          },
          img: ({ src, alt }) => {
            if (typeof src !== "string" || !/^https?:/i.test(src)) return null
            return (
              // Remote figures in a note are part of the source the author pasted.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={alt ?? ""} />
            )
          },
        }}
      >
        {body}
      </ReactMarkdown>
    </article>
  )
}

export function MermaidView({ chart }: { chart: string }) {
  const reactId = useId().replace(/:/g, "")
  const [svg, setSvg] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    const source = chart.trim()
    if (!source) {
      return
    }

    ;(async () => {
      const mermaid = (await import("mermaid")).default
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "base",
        fontFamily: "var(--font-geist-sans), var(--font-vazirmatn), sans-serif",
        themeVariables: {
          background: "#f6f1e7",
          primaryColor: "#f3e2d4",
          primaryTextColor: "#1e1a16",
          primaryBorderColor: "#c47b6a",
          secondaryColor: "#efe6d6",
          tertiaryColor: "#f6f1e7",
          lineColor: "#8a8175",
          textColor: "#1e1a16",
          fontSize: "14px",
        },
      })
      try {
        const drawn = await mermaid.render(`glob-${reactId}-${Date.now()}`, source)
        if (!cancelled) {
          setSvg(drawn.svg)
          setError("")
        }
      } catch (caught) {
        if (!cancelled) {
          setSvg("")
          setError(caught instanceof Error ? caught.message : "This diagram could not be drawn.")
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [chart, reactId])

  if (!chart.trim()) {
    return <p className="text-[15px] text-paper-muted">Add a mermaid diagram in edit.</p>
  }
  if (error) {
    return (
      <p className="rounded-xl bg-[#1e1a16]/5 px-3 py-2 text-sm leading-relaxed text-[#8a3b32]">
        {error}
      </p>
    )
  }
  if (!svg) {
    return <p className="text-sm text-paper-muted">Drawing the diagram…</p>
  }
  return (
    <div
      className="overflow-x-auto [&_svg]:h-auto [&_svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

function stripMatchingTitle(content: string, title?: string) {
  if (!title) return content
  const match = content.match(/^#\s+([^\n]+)\n?/)
  if (!match) return content
  if (match[1].trim() !== title.trim()) return content
  return content.slice(match[0].length).replace(/^\n+/, "")
}

function useIsClient() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
}

export function SvgView({ source }: { source: string }) {
  const isClient = useIsClient()
  const markup = isClient
    ? DOMPurify.sanitize(source, {
        USE_PROFILES: { svg: true, svgFilters: true },
        FORBID_TAGS: ["foreignObject", "script"],
      })
    : ""

  if (!source.trim()) {
    return <p className="text-[15px] text-paper-muted">Paste an SVG in edit.</p>
  }
  if (!markup) {
    return <p className="text-sm text-paper-muted">Preparing the drawing…</p>
  }
  return (
    <div
      className="overflow-x-auto [&_svg]:h-auto [&_svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  )
}
