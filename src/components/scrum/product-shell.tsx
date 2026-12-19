"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Mark } from "@/components/mark"
import { cn } from "@/lib/utils"

export function ProductShell({
  productId,
  productName,
  children,
}: {
  productId: string
  productName: string
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const links = [
    { href: `/scrum/${productId}`, label: "Overview", match: (path: string) => path === `/scrum/${productId}` },
    { href: `/scrum/${productId}/backlog`, label: "Backlog", match: (path: string) => path.startsWith(`/scrum/${productId}/backlog`) },
    { href: `/scrum/${productId}/sprint`, label: "Sprint", match: (path: string) => path.startsWith(`/scrum/${productId}/sprint`) },
    { href: `/scrum/${productId}/profile`, label: "Profile", match: (path: string) => path.startsWith(`/scrum/${productId}/profile`) },
  ]

  return (
    <div className="field flex h-dvh flex-col">
      <header className="shrink-0 border-b border-white/8 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/scrum" className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
            <Mark className="size-5" />
            <span className="text-[11px] tracking-[0.2em] uppercase">Scrum</span>
          </Link>
          <span className="text-white/20">/</span>
          <h1 dir="auto" className="min-w-0 truncate font-serif text-xl tracking-tight sm:text-2xl">
            {productName}
          </h1>
          <nav className="ml-auto flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
            {links.map((link) => {
              const active = link.match(pathname) || (link.label === "Overview" && pathname.startsWith("/epics/"))
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm transition",
                    active ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {link.label}
                </Link>
              )
            })}
          </nav>
        </div>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}
