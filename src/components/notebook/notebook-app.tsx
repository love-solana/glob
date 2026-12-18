"use client"

import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type OnNodeDrag,
} from "@xyflow/react"
import { ArrowLeft, Download, Plus, Search } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { toast } from "sonner"
import { createLink, createNote, deleteLink, deleteNote, updateNote, updateProject } from "@/lib/actions"
import { PALETTE, STARTERS } from "@/lib/palette"
import type { NoteDTO, NoteKind, ProjectDetail } from "@/lib/types"
import { ImportDialog } from "@/components/notebook/import-dialog"
import { NoteReader } from "@/components/notebook/note-reader"
import { nodeTypes, type NoteFlowNode, type NoteNodeData } from "@/components/notebook/note-node"
import { InstallButton } from "@/components/pwa"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import "@xyflow/react/dist/style.css"

const edgeStyle = { stroke: "rgba(244,239,230,0.38)", strokeWidth: 1.5 }
const PANEL_KEY = "glob-panel-width"

function clampPanel(value: number) {
  const max = typeof window === "undefined" ? 960 : Math.min(1100, window.innerWidth - 240)
  return Math.min(Math.max(360, value), max)
}

let panelWidth = 560
let panelLoaded = false
const panelListeners = new Set<() => void>()

function loadPanel() {
  if (panelLoaded || typeof window === "undefined") return
  panelLoaded = true
  const saved = Number(window.localStorage.getItem(PANEL_KEY))
  if (Number.isFinite(saved) && saved > 0) panelWidth = clampPanel(saved)
}

function subscribePanel(listener: () => void) {
  panelListeners.add(listener)
  return () => panelListeners.delete(listener)
}

function getPanel() {
  loadPanel()
  return panelWidth
}

function setPanel(next: number, persist = false) {
  panelWidth = clampPanel(next)
  if (persist) window.localStorage.setItem(PANEL_KEY, String(panelWidth))
  panelListeners.forEach((listener) => listener())
  return panelWidth
}

function usePanelWidth() {
  return useSyncExternalStore(subscribePanel, getPanel, () => 560)
}

export function NotebookApp({ project }: { project: ProjectDetail }) {
  return (
    <ReactFlowProvider>
      <NotebookScreen project={project} />
    </ReactFlowProvider>
  )
}

function NotebookScreen({ project }: { project: ProjectDetail }) {
  const flow = useReactFlow()
  const [notes, setNotes] = useState(project.notes)
  const [name, setName] = useState(project.name)
  const [summary, setSummary] = useState(project.summary)
  const [query, setQuery] = useState("")
  const [openId, setOpenId] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null)
  const [deleting, setDeleting] = useState(false)
  const panelWidth = usePanelWidth()
  const notesRef = useRef(notes)
  const canvasRef = useRef<HTMLDivElement>(null)
  const savedProject = useRef({ name: project.name, summary: project.summary })
  const alive = useRef(true)

  const [nodes, setNodes, onNodesChange] = useNodesState<NoteFlowNode>(
    project.notes.map((note) => toNode(note, false, false)),
  )
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    project.links.map((link) => ({
      id: link.id,
      source: link.sourceId,
      target: link.targetId,
      style: edgeStyle,
    })),
  )

  useEffect(() => {
    document.title = `${name || "Project"} · Glob`
  }, [name])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    notesRef.current = notes
  })

  useEffect(() => {
    const q = query.trim().toLowerCase()
    setNodes((current) =>
      current.map((node) => {
        const note = notes.find((item) => item.id === node.id)
        if (!note) return node
        const dimmed = q.length > 0 && !matches(note, q)
        const active = node.id === openId
        if (
          node.data.dimmed === dimmed &&
          node.data.active === active &&
          node.data.title === note.title &&
          node.data.kind === note.kind &&
          node.data.color === note.color
        ) {
          return node
        }
        return {
          ...node,
          data: {
            title: note.title,
            kind: note.kind,
            color: note.color,
            dimmed,
            active,
          },
        }
      }),
    )
  }, [notes, query, openId, setNodes])

  const addRef = useRef<(kind: NoteKind, at?: { x: number; y: number }) => Promise<void>>(async () => {})
  const deleteRef = useRef<() => void>(() => {})

  const openNote = notes.find((note) => note.id === openId) ?? null
  const selectedEdges = edges.filter((edge) => edge.selected)
  const selectedNodes = nodes.filter((node) => node.selected)
  const styledEdges = useMemo(
    () =>
      edges.map((edge) => ({
        ...edge,
        style: edge.selected ? { stroke: "#e08a4f", strokeWidth: 2 } : edgeStyle,
        animated: false,
      })),
    [edges],
  )
  const anyMatch = query.trim() === "" || notes.some((note) => matches(note, query.trim().toLowerCase()))

  function place(client?: { x: number; y: number }) {
    const bounds = canvasRef.current?.getBoundingClientRect()
    const point = client ?? {
      x: (bounds?.left ?? 0) + (bounds?.width ?? 800) * 0.42,
      y: (bounds?.top ?? 0) + (bounds?.height ?? 600) * 0.46,
    }
    const center = flow.screenToFlowPosition(point)
    const index = notesRef.current.length
    const angle = index * 2.399963
    const radius = client ? 0 : 24 + (index % 5) * 28
    return {
      x: center.x + Math.cos(angle) * radius - 74,
      y: center.y + Math.sin(angle) * radius - 48,
    }
  }

  async function addBlank(kind: NoteKind, at?: { x: number; y: number }) {
    const spot = at ?? place()
    const color = PALETTE[notesRef.current.length % PALETTE.length].value
    const result = await createNote({
      projectId: project.id,
      title: "Untitled",
      content: STARTERS[kind],
      kind,
      color,
      x: spot.x,
      y: spot.y,
    })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setNotes((current) => [...current, result.data])
    setNodes((current) => [...current, toNode(result.data, false, true)])
    setOpenId(result.data.id)
  }

  useEffect(() => {
    addRef.current = addBlank
    deleteRef.current = () => {
      const edgeIds = edges.filter((edge) => edge.selected).map((edge) => edge.id)
      const nodeIds = nodes.filter((node) => node.selected).map((node) => node.id)
      if (nodeIds.length === 0 && edgeIds.length > 0) {
        void unlink(edgeIds)
        return
      }
      if (nodeIds.length > 0) setPendingDelete(nodeIds)
    }
  })

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target
      if (target instanceof HTMLElement && target.closest("input, textarea, [contenteditable='true']")) return
      if (event.key.toLowerCase() === "n" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault()
        void addRef.current("markdown")
      }
      if (event.key === "Escape") setOpenId(null)
      if ((event.key === "Delete" || event.key === "Backspace") && !event.metaKey && !event.ctrlKey) {
        event.preventDefault()
        deleteRef.current()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function applyNote(next: NoteDTO) {
    if (!alive.current) return
    setNotes((current) => current.map((note) => (note.id === next.id ? { ...note, ...next, x: note.x, y: note.y } : note)))
  }

  function removeNote(id: string) {
    setNotes((current) => current.filter((note) => note.id !== id))
    setNodes((current) => current.filter((node) => node.id !== id))
    setEdges((current) => current.filter((edge) => edge.source !== id && edge.target !== id))
    setOpenId((current) => (current === id ? null : current))
  }

  const onDragStop: OnNodeDrag<NoteFlowNode> = (_, node) => {
    setNotes((current) =>
      current.map((note) => (note.id === node.id ? { ...note, x: node.position.x, y: node.position.y } : note)),
    )
    void updateNote({ id: node.id, x: node.position.x, y: node.position.y })
  }

  async function connect(connection: Connection) {
    if (!connection.source || !connection.target || connection.source === connection.target) return
    const result = await createLink({
      projectId: project.id,
      sourceId: connection.source,
      targetId: connection.target,
    })
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setEdges((current) => addEdge({ ...connection, id: result.data.id, style: edgeStyle }, current))
  }

  async function unlink(ids = selectedEdges.map((edge) => edge.id)) {
    if (ids.length === 0) return
    setEdges((current) => current.filter((edge) => !ids.includes(edge.id)))
    await Promise.all(ids.map((id) => deleteLink(id)))
  }

  async function confirmDelete() {
    if (!pendingDelete || deleting) return
    setDeleting(true)
    const ids = pendingDelete
    const results = await Promise.all(ids.map((id) => deleteNote(id)))
    setDeleting(false)
    results.forEach((result, index) => {
      if (result.ok) removeNote(ids[index])
      else toast.error(result.error)
    })
    setPendingDelete(null)
  }

  async function saveProject(next: { name?: string; summary?: string }) {
    const result = await updateProject({ id: project.id, ...next })
    if (!result.ok) {
      toast.error(result.error)
      setName(savedProject.current.name)
      setSummary(savedProject.current.summary)
      return
    }
    savedProject.current = { ...savedProject.current, ...result.data }
  }

  return (
    <div className="field flex h-dvh flex-col overflow-hidden">
      <header className="z-10 flex items-center gap-3 border-b border-white/10 px-3 py-2.5 sm:px-4">
        <Link
          href="/"
          aria-label="All projects"
          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-white/5 hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <input
            dir="auto"
            value={name}
            aria-label="Project name"
            onChange={(event) => setName(event.target.value)}
            onBlur={() => {
              const next = name.trim()
              if (!next) {
                setName(savedProject.current.name)
                return
              }
              if (next !== savedProject.current.name) void saveProject({ name: next })
            }}
            className="w-full truncate bg-transparent font-serif text-xl tracking-tight outline-none"
          />
          <input
            dir="auto"
            value={summary}
            aria-label="Project summary"
            placeholder="What is this field about?"
            onChange={(event) => setSummary(event.target.value)}
            onBlur={() => {
              if (summary !== savedProject.current.summary) void saveProject({ summary })
            }}
            className="w-full truncate bg-transparent text-xs text-muted-foreground outline-none placeholder:text-muted-foreground/70"
          />
        </div>
        <label className="relative hidden min-w-0 sm:block">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a circle"
            aria-label="Find a circle"
            className="h-8 w-44 rounded-lg border border-white/10 bg-white/5 pr-3 pl-8 text-sm outline-none focus:border-[#e08a4f]/70"
          />
        </label>
        <InstallButton compact />
        <Button variant="outline" size="sm" onClick={() => setImporting(true)}>
          <Download className="size-3.5" />
          Import
        </Button>
        <Button size="sm" onClick={() => void addBlank("markdown")}>
          <Plus className="size-3.5" />
          Note
        </Button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <div ref={canvasRef} className="relative min-w-0 flex-1">
          <ReactFlow
            nodes={nodes}
            edges={styledEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={(connection) => void connect(connection)}
            onNodeClick={(_, node) => setOpenId(node.id)}
            onNodeDragStop={onDragStop}
            onPaneClick={() => {
              if (window.matchMedia("(max-width: 879px)").matches) setOpenId(null)
            }}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.28 }}
            minZoom={0.25}
            maxZoom={1.75}
            deleteKeyCode={null}
            zoomOnDoubleClick={false}
            connectionRadius={32}
            connectionLineStyle={{ stroke: "#e08a4f", strokeWidth: 1.6 }}
            proOptions={{ hideAttribution: false }}
            onDoubleClick={(event) => {
              const target = event.target
              if (!(target instanceof HTMLElement) || !target.classList.contains("react-flow__pane")) return
              void addBlank("markdown", place({ x: event.clientX, y: event.clientY }))
            }}
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.15} color="rgba(244,239,230,0.16)" />
            <Controls showInteractive={false} position="bottom-left" />
            <MiniMap
              pannable
              zoomable
              position="bottom-right"
              maskColor="rgba(16,17,20,0.72)"
              nodeColor={(node) => (node.data as NoteNodeData).color}
              bgColor="#14161c"
            />
            <Panel position="bottom-center" className="mb-1">
              {selectedNodes.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setPendingDelete(selectedNodes.map((node) => node.id))}
                  className="rounded-full border border-white/15 bg-[#181b22]/90 px-3 py-1.5 text-xs text-[#f4efe6] backdrop-blur"
                >
                  Delete {selectedNodes.length === 1 ? "circle" : `${selectedNodes.length} circles`}
                </button>
              ) : selectedEdges.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void unlink()}
                  className="rounded-full border border-white/15 bg-[#181b22]/90 px-3 py-1.5 text-xs text-[#f4efe6] backdrop-blur"
                >
                  Remove {selectedEdges.length === 1 ? "link" : "links"}
                </button>
              ) : (
                <p className="rounded-full bg-[#101114]/55 px-3 py-1 text-[11px] text-[#f4efe6]/55 backdrop-blur">
                  Drag a circle to place it. Drag from its edge to connect. Delete removes the selection.
                </p>
              )}
            </Panel>
            {!anyMatch ? (
              <Panel position="top-center">
                <p className="rounded-full bg-[#181b22] px-3 py-1 text-xs text-muted-foreground">
                  Nothing matches that search.
                </p>
              </Panel>
            ) : null}
            {notes.length === 0 ? (
              <Panel position="top-center" className="mt-16">
                <div className="w-[min(360px,80vw)] rounded-3xl border border-white/10 bg-[#181b22]/90 p-6 text-center backdrop-blur">
                  <p className="font-serif text-3xl tracking-tight">An empty field</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Add a note, or import a page, a mermaid diagram, or an SVG. It lands here as a circle.
                  </p>
                  <div className="mt-4 flex justify-center gap-2">
                    <Button size="sm" onClick={() => void addBlank("markdown")}>
                      New note
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setImporting(true)}>
                      Import
                    </Button>
                  </div>
                </div>
              </Panel>
            ) : null}
          </ReactFlow>
        </div>

        {openNote ? (
          <div className="note-panel" style={{ "--panel-width": `${panelWidth}px` } as React.CSSProperties}>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize the note"
              className="note-panel-grip absolute top-0 bottom-0 left-0 z-30 w-3 -translate-x-1/2 cursor-col-resize items-center justify-center"
              onPointerDown={(event) => {
                event.preventDefault()
                const startX = event.clientX
                const startW = panelWidth
                let latest = startW
                const grip = event.currentTarget
                grip.setPointerCapture(event.pointerId)
                const move = (pointer: PointerEvent) => {
                  latest = setPanel(startW + (startX - pointer.clientX))
                }
                const up = (pointer: PointerEvent) => {
                  if (grip.hasPointerCapture(pointer.pointerId)) grip.releasePointerCapture(pointer.pointerId)
                  grip.removeEventListener("pointermove", move)
                  grip.removeEventListener("pointerup", up)
                  setPanel(latest, true)
                }
                grip.addEventListener("pointermove", move)
                grip.addEventListener("pointerup", up)
              }}
            >
              <span className="h-10 w-1 rounded-full bg-[#1e1a16]/25" />
            </div>
            <NoteReader
              key={openNote.id}
              note={openNote}
              onChange={applyNote}
              onDelete={removeNote}
              onClose={() => setOpenId(null)}
            />
          </div>
        ) : null}
      </div>

      <Dialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null)
        }}
        title={pendingDelete && pendingDelete.length > 1 ? `Delete ${pendingDelete.length} circles?` : "Delete this circle?"}
        description="The note and its links are removed from the project."
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={deleting} onClick={() => setPendingDelete(null)}>
            Keep
          </Button>
          <Button variant="destructive" disabled={deleting} onClick={() => void confirmDelete()}>
            {deleting ? "Deleting" : "Delete"}
          </Button>
        </div>
      </Dialog>

      <ImportDialog
        open={importing}
        onOpenChange={setImporting}
        projectId={project.id}
        position={place}
        onCreated={(note) => {
          setNotes((current) => [...current, note])
          setNodes((current) => [...current, toNode(note, false, true)])
          setOpenId(note.id)
        }}
      />
    </div>
  )
}

function toNode(note: NoteDTO, dimmed: boolean, active: boolean): NoteFlowNode {
  return {
    id: note.id,
    type: "note",
    position: { x: note.x, y: note.y },
    width: 148,
    height: 118,
    data: {
      title: note.title,
      kind: note.kind,
      color: note.color,
      dimmed,
      active,
    },
  }
}

function matches(note: NoteDTO, query: string) {
  return (
    note.title.toLowerCase().includes(query) ||
    note.kind.includes(query) ||
    note.content.toLowerCase().includes(query)
  )
}
