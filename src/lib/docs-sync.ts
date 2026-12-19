import { mkdir, readFile, writeFile, access, rm } from "fs/promises"
import path from "path"

const DOCS_PREFIX = "docs/"

export type SpecKind = "product" | "epic" | "feature" | "task"

function projectRoot() {
  return process.cwd()
}

export function slugify(value: string) {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return slug || "item"
}

export function padIndex(value: number) {
  return String(value).padStart(2, "0")
}

export function productDocPath(name: string, id: string) {
  return `/docs/scrum/${slugify(name)}-${id.slice(-6)}/PRODUCT.md`
}

export function epicDocPath(productDocPathValue: string, title: string, orderIndex: number) {
  const dir = path.posix.dirname(productDocPathValue.replace(/\\/g, "/"))
  return `${dir}/epics/epic-${padIndex(orderIndex)}-${slugify(title)}/EPIC.md`
}

export function featureDocPath(epicDocPathValue: string, title: string, priority: number) {
  const dir = path.posix.dirname(epicDocPathValue.replace(/\\/g, "/"))
  return `${dir}/feat-${padIndex(priority)}-${slugify(title)}/FEATURE.md`
}

export function taskDocPath(featureDocPathValue: string, orderIndex: number) {
  const dir = path.posix.dirname(featureDocPathValue.replace(/\\/g, "/"))
  return `${dir}/task-${padIndex(orderIndex)}.md`
}

export function specTemplate(kind: SpecKind, title: string, extra?: string) {
  if (kind === "product") {
    return `# ${title}

## Vision

${extra?.trim() || "Describe the product this backlog is building."}

## Scope

## Success criteria

## Architecture notes
`
  }
  if (kind === "epic") {
    return `# ${title}

## Goal

## Scope

## Out of scope

## Acceptance criteria

## Features
`
  }
  if (kind === "feature") {
    return `# ${title}

## Summary

## Acceptance criteria

## Design notes

## Tasks
`
  }
  return `# ${title}

## Spec

Write the mathematical or technical specification before any code.

## Implementation notes

## Acceptance criteria

## Benchmark
`
}

function toRelativeDocPath(docPath: string) {
  const normalized = docPath.replace(/\\/g, "/").replace(/^\/+/, "")
  if (!normalized.startsWith(DOCS_PREFIX)) {
    throw new Error("docPath must live under /docs")
  }
  if (normalized.includes("..") || path.isAbsolute(normalized)) {
    throw new Error("Invalid docPath")
  }
  if (!normalized.toLowerCase().endsWith(".md")) {
    throw new Error("docPath must point to a Markdown file")
  }
  return normalized
}

export function resolveDocPath(docPath: string) {
  const relative = toRelativeDocPath(docPath)
  const absolute = path.resolve(projectRoot(), relative)
  const docsRoot = path.resolve(projectRoot(), "docs")
  const relativeToDocs = path.relative(docsRoot, absolute)
  if (relativeToDocs.startsWith("..") || path.isAbsolute(relativeToDocs)) {
    throw new Error("docPath escapes the docs directory")
  }
  return { relative, absolute }
}

async function exists(filePath: string) {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

export async function ensureSpecFile(docPath: string, kind: SpecKind, title: string, extra?: string) {
  const { absolute } = resolveDocPath(docPath)
  await mkdir(path.dirname(absolute), { recursive: true })
  if (await exists(absolute)) return
  await writeFile(absolute, specTemplate(kind, title, extra), "utf8")
}

export async function readSpec(docPath: string) {
  const { absolute, relative } = resolveDocPath(docPath)
  if (!(await exists(absolute))) {
    return { docPath: `/${relative}`, content: "", exists: false }
  }
  const content = await readFile(absolute, "utf8")
  return { docPath: `/${relative}`, content, exists: true }
}

export async function writeSpec(docPath: string, content: string) {
  const { absolute, relative } = resolveDocPath(docPath)
  await mkdir(path.dirname(absolute), { recursive: true })
  await writeFile(absolute, content, "utf8")
  return { docPath: `/${relative}`, content }
}

function assertInsideDocs(target: string) {
  const docsRoot = path.resolve(projectRoot(), "docs")
  const relative = path.relative(docsRoot, target)
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Refusing to delete outside the docs directory")
  }
}

export async function removeSpecFile(docPath: string) {
  const { absolute } = resolveDocPath(docPath)
  assertInsideDocs(absolute)
  await rm(absolute, { force: true })
}

export async function removeSpecDirectory(docPath: string) {
  const { absolute } = resolveDocPath(docPath)
  const directory = path.dirname(absolute)
  assertInsideDocs(directory)
  await rm(directory, { recursive: true, force: true })
}
