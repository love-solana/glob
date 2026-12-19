"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Mark } from "@/components/mark"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { formatWhen } from "@/lib/palette"
import type { ProductCardDTO } from "@/lib/scrum"

export function ScrumHome({ products }: { products: ProductCardDTO[] }) {
  const router = useRouter()
  const [creating, setCreating] = useState(false)

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Mark className="size-5" />
            <span className="text-[11px] tracking-[0.22em] uppercase">Scrum</span>
          </div>
          <h1 className="mt-3 font-serif text-5xl tracking-tight sm:text-6xl">Products</h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
            Define a product, then open it to grow the epic tree, pull tasks into a sprint, and keep every spec in Markdown first.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="inline-flex h-8 items-center rounded-lg border border-border px-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            Notebook
          </Link>
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            New product
          </Button>
        </div>
      </div>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {products.map((product) => (
          <Link
            key={product.id}
            href={`/scrum/${product.id}`}
            className="group relative flex min-h-[240px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0.015))] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-white/20"
          >
            <span aria-hidden className="absolute top-7 left-0 h-10 w-[2px] bg-[#e08a4f]" />
            <p className="text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Product</p>
            <h2 dir="auto" className="mt-3 font-serif text-[1.7rem] leading-tight tracking-tight">
              {product.name}
            </h2>
            <p dir="auto" className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
              {product.description || "No description yet."}
            </p>
            <div className="mt-auto grid grid-cols-3 gap-2 pt-6 text-xs text-muted-foreground">
              <span>{product.epicCount} epics</span>
              <span>{product.featureCount} features</span>
              <span>{product.backlogCount} in backlog</span>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{formatWhen(product.updatedAt)}</p>
          </Link>
        ))}

        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex min-h-[240px] flex-col justify-end rounded-3xl border border-dashed border-white/15 p-5 text-left transition hover:border-[#e08a4f]/60 hover:bg-white/[0.02]"
        >
          <Plus className="mb-4 size-5 text-[#e08a4f]" />
          <span className="font-serif text-[1.7rem] tracking-tight">New product</span>
          <span className="mt-2 text-sm text-muted-foreground">
            Name the solver or system, then open it to add epics.
          </span>
        </button>
      </div>

      <ProductForm
        open={creating}
        onOpenChange={setCreating}
        onCreated={(id) => router.push(`/scrum/${id}`)}
      />
    </div>
  )
}

function ProductForm({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (id: string) => void
}) {
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [pending, setPending] = useState(false)

  async function submit() {
    setPending(true)
    try {
      const response = await fetch("/api/scrum/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description }),
      })
      const payload = (await response.json()) as { product?: { id: string }; error?: string }
      if (!response.ok || !payload.product) {
        toast.error(payload.error ?? "Could not create product")
        return
      }
      onOpenChange(false)
      setName("")
      setDescription("")
      onCreated(payload.product.id)
    } catch {
      toast.error("Could not create product")
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New product"
      description="The product is the root of the backlog. Epics, features, and tasks live inside it."
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="CFD Solver"
          aria-label="Product name"
          dir="auto"
          autoFocus
        />
        <Textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Incompressible turbulent flow solver"
          aria-label="Product description"
          dir="auto"
          className="min-h-20"
        />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || !name.trim()}>
            {pending ? "Creating" : "Create"}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
