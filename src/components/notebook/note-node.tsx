"use client"

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react"
import { FileText, Spline, Waypoints } from "lucide-react"
import type { NoteKind } from "@/lib/types"

export type NoteNodeData = {
  title: string
  kind: NoteKind
  color: string
  dimmed: boolean
  active: boolean
}

export type NoteFlowNode = Node<NoteNodeData, "note">

const ICONS = {
  markdown: FileText,
  mermaid: Waypoints,
  svg: Spline,
}

export function NoteNode({ data, selected }: NodeProps<NoteFlowNode>) {
  const Icon = ICONS[data.kind] ?? FileText
  const hot = selected || data.active
  return (
    <div
      className="group w-[148px] transition-opacity duration-200"
      style={{ opacity: data.dimmed ? 0.28 : 1 }}
      aria-label={data.title || "Untitled note"}
    >
      <div
        className="relative mx-auto grid size-[78px] place-items-center rounded-full transition duration-200 group-hover:scale-[1.04]"
        style={{
          backgroundColor: data.color,
          backgroundImage: `radial-gradient(circle at 32% 28%, color-mix(in oklab, white 42%, ${data.color}), color-mix(in oklab, black 16%, ${data.color}))`,
          boxShadow: hot
            ? `0 0 0 5px color-mix(in oklab, ${data.color} 55%, transparent), 0 16px 30px rgba(0,0,0,0.38)`
            : "inset 0 1px 0 rgba(255,255,255,0.45), 0 12px 24px rgba(0,0,0,0.32)",
        }}
      >
        <Handle
          type="target"
          position={Position.Left}
          style={{ top: 39 }}
          className="!size-2.5 !border-[1.5px] !border-[#f4efe6] !bg-[#101114] opacity-0 transition group-hover:opacity-100"
        />
        <Handle
          type="source"
          position={Position.Right}
          style={{ top: 39 }}
          className="!size-2.5 !border-[1.5px] !border-[#f4efe6] !bg-[#e08a4f] opacity-0 transition group-hover:opacity-100"
        />
        <Icon className="size-[18px] text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]" strokeWidth={1.75} />
      </div>
      <p
        dir="auto"
        className="mt-2.5 line-clamp-2 text-center text-[12.5px] leading-snug font-medium tracking-tight text-[#f6f1e7]"
      >
        {data.title || "Untitled"}
      </p>
    </div>
  )
}

export const nodeTypes = { note: NoteNode }
