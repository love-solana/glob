import { ImageResponse } from "next/og"

export function globIcon(px: number) {
  const ring = Math.round(px * 0.62)
  const border = Math.max(2, Math.round(px * 0.045))
  const dot = Math.round(px * 0.18)
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#101114",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: ring,
            height: ring,
            borderRadius: ring,
            border: `${border}px solid #f4efe6`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: dot,
              height: dot,
              borderRadius: dot,
              background: "#e08a4f",
            }}
          />
        </div>
      </div>
    ),
    { width: px, height: px },
  )
}
