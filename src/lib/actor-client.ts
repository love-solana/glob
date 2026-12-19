export type ActorPreference = {
  actorType: "human" | "agent"
  actorName: string
}

const KEY = "scrum-actor"

export function readActorPreference(): ActorPreference {
  if (typeof window === "undefined") return { actorType: "human", actorName: "Human" }
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return { actorType: "human", actorName: "Human" }
    const parsed = JSON.parse(raw) as Partial<ActorPreference>
    return {
      actorType: parsed.actorType === "agent" ? "agent" : "human",
      actorName: parsed.actorName?.trim() || (parsed.actorType === "agent" ? "Grok" : "Human"),
    }
  } catch {
    return { actorType: "human", actorName: "Human" }
  }
}

export function writeActorPreference(next: ActorPreference) {
  window.localStorage.setItem(KEY, JSON.stringify(next))
}

export function actorPayload(preference = readActorPreference()) {
  return {
    actorType: preference.actorType,
    actorName: preference.actorName,
  }
}
