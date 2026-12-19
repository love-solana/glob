import { Bot, User } from "lucide-react"
import type { ActorKind } from "@/lib/scrum"

export function ActorBadge({
  actorType,
  actorName,
}: {
  actorType: ActorKind
  actorName?: string
}) {
  const Icon = actorType === "agent" ? Bot : User
  return (
    <span
      className="inline-flex items-center gap-1 text-muted-foreground"
      title={actorName || (actorType === "agent" ? "Agent" : "Human")}
    >
      <Icon className="size-3" />
    </span>
  )
}
