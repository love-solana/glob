"use client"

import { AppWindow } from "lucide-react"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"

type InstallPrompt = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {})
  }, [])
  return null
}

export function InstallButton({ compact = false }: { compact?: boolean }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)")
    const sync = () => {
      const nav = navigator as Navigator & { standalone?: boolean }
      setInstalled(media.matches || nav.standalone === true)
    }
    sync()
    media.addEventListener("change", sync)

    function onPrompt(event: Event) {
      event.preventDefault()
      setPrompt(event as InstallPrompt)
    }
    function onInstalled() {
      setInstalled(true)
      setPrompt(null)
    }

    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      media.removeEventListener("change", sync)
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  if (installed || !prompt) return null

  return (
    <Button
      variant="outline"
      size={compact ? "sm" : "default"}
      onClick={() => {
        void prompt.prompt().then(() => setPrompt(null))
      }}
    >
      <AppWindow className={compact ? "size-3.5" : "size-4"} />
      Install
    </Button>
  )
}
