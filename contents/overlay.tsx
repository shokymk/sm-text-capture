import type { PlasmoCSConfig } from "plasmo"
import { sendToBackground } from "@plasmohq/messaging"
import type { MouseEvent as ReactMouseEvent, ReactElement } from "react"
import { useEffect, useMemo, useState } from "react"

import type { OverlayCommandMessage, ProcessRegionRequest } from "../lib/messages"
import type { SelectionRect } from "../lib/schema"

export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"],
  run_at: "document_idle"
}

type Point = {
  x: number
  y: number
}

export const getStyle = (): HTMLStyleElement => {
  const style = document.createElement("style")
  style.textContent = `
    .lens-overlay-root {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      cursor: crosshair;
      background: rgba(8, 12, 20, 0.14);
      user-select: none;
    }

    .lens-overlay-selection {
      position: fixed;
      border: 2px solid #ffffff;
      background: rgba(38, 132, 255, 0.18);
      box-shadow:
        0 0 0 1px rgba(15, 23, 42, 0.75),
        0 0 0 9999px rgba(8, 12, 20, 0.36);
      pointer-events: none;
    }
  `
  return style
}

export default function LensOverlay(): ReactElement | null {
  const [active, setActive] = useState(false)
  const [origin, setOrigin] = useState<Point | undefined>()
  const [current, setCurrent] = useState<Point | undefined>()

  useEffect(() => {
    const listener = (message: OverlayCommandMessage) => {
      if (message?.target !== "lens-overlay" || message.type !== "start") {
        return
      }

      setOrigin(undefined)
      setCurrent(undefined)
      setActive(true)
    }

    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [])

  useEffect(() => {
    if (!active) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      setActive(false)
      setOrigin(undefined)
      setCurrent(undefined)
    }

    window.addEventListener("keydown", onKeyDown, { capture: true })
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true })
  }, [active])

  const rect = useMemo(() => {
    if (!origin || !current) return undefined
    return getRect(origin, current)
  }, [current, origin])

  if (!active) return null

  return (
    <div
      className="lens-overlay-root"
      onMouseDown={(event) => {
        event.preventDefault()
        const point = getPoint(event)
        setOrigin(point)
        setCurrent(point)
      }}
      onMouseMove={(event) => {
        if (!origin) return
        event.preventDefault()
        setCurrent(getPoint(event))
      }}
      onMouseUp={(event) => {
        event.preventDefault()
        const finalRect = getRect(origin ?? getPoint(event), getPoint(event))

        setActive(false)
        setOrigin(undefined)
        setCurrent(undefined)

        if (finalRect.width < 4 || finalRect.height < 4) return

        const body: ProcessRegionRequest = {
          rect: finalRect,
          dpr: window.devicePixelRatio || 1
        }

        sendToBackground({
          name: "process-region",
          body
        }).catch((error) => {
          console.error("Unable to process selected region", error)
        })
      }}>
      {rect ? (
        <div
          className="lens-overlay-selection"
          style={{
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height
          }}
        />
      ) : null}
    </div>
  )
}

function getPoint(event: MouseEvent | ReactMouseEvent): Point {
  return {
    x: event.clientX,
    y: event.clientY
  }
}

function getRect(start: Point, end: Point): SelectionRect {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(start.x - end.x),
    height: Math.abs(start.y - end.y)
  }
}
