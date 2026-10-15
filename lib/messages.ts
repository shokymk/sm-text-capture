import type { CaptureResult, SelectionRect } from "./schema"

export type StartCaptureRequest = Record<string, never>

export type ProcessRegionRequest = {
  rect: SelectionRect
  dpr: number
}

export type ProcessCaptureRequest = {
  target: "offscreen"
  type: "process-capture"
  dataUrl: string
  rect: SelectionRect
  dpr: number
  pageUrl: string
  pageTitle: string
}

export type ProcessCaptureResponse = {
  result: CaptureResult
  thumbnailDataUrl: string
}

export type OverlayCommandMessage = {
  target: "lens-overlay"
  type: "start"
}

export type ProgressMessage = {
  target: "lens-progress"
  status: string
  progress: number
}
