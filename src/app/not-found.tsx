import Link from "next/link"
import { Mark } from "@/components/mark"

export default function NotFound() {
  return (
    <main className="field grid min-h-dvh place-items-center px-6">
      <div className="text-center">
        <Mark className="mx-auto size-8 text-foreground" />
        <h1 className="mt-4 font-serif text-4xl tracking-tight">That page is not in the notebook</h1>
        <Link href="/" className="mt-4 inline-block text-sm text-[#e08a4f] hover:underline">
          Back to projects
        </Link>
      </div>
    </main>
  )
}
