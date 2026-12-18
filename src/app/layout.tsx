import type { Metadata, Viewport } from "next"
import { Fraunces, Geist, Geist_Mono, Vazirmatn } from "next/font/google"
import { Toaster } from "sonner"
import { ServiceWorker } from "@/components/pwa"
import "./globals.css"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
})

const vazirmatn = Vazirmatn({
  variable: "--font-vazirmatn",
  subsets: ["arabic", "latin"],
})

export const metadata: Metadata = {
  applicationName: "Glob",
  title: "Glob",
  description: "An engineering notebook. Projects, circles, and the notes inside them.",
  appleWebApp: {
    capable: true,
    title: "Glob",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: "#101114",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} ${vazirmatn.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground">
        <ServiceWorker />
        {children}
        <Toaster
          theme="dark"
          position="bottom-center"
          toastOptions={{
            style: {
              background: "#1c1f27",
              color: "#f4efe6",
              border: "1px solid rgba(244,239,230,0.12)",
            },
          }}
        />
      </body>
    </html>
  )
}
