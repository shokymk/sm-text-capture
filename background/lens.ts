import type {
  OverlayCommandMessage,
  ProcessCaptureRequest,
  ProcessCaptureResponse
} from "../lib/messages"
import type { SelectionRect } from "../lib/schema"
import { setLastCapture } from "../lib/settings"

const OFFSCREEN_URL = "offscreen/offscreen.html"

let closeOffscreenTimer: ReturnType<typeof setTimeout> | undefined

export async function startCaptureInActiveTab(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

  if (!tab?.id) {
    throw new Error("No active tab available for capture")
  }

  const message: OverlayCommandMessage = {
    target: "lens-overlay",
    type: "start"
  }

  await chrome.tabs.sendMessage(tab.id, message)
}

export async function processRegion(input: {
  rect: SelectionRect
  dpr: number
}): Promise<ProcessCaptureResponse> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

  if (!tab?.id || tab.windowId === undefined) {
    throw new Error("No active tab available for capture")
  }

  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: "png"
  })

  await ensureOffscreenDocument()

  const request: ProcessCaptureRequest = {
    target: "offscreen",
    type: "process-capture",
    dataUrl,
    rect: input.rect,
    dpr: input.dpr,
    pageUrl: tab.url ?? "",
    pageTitle: tab.title ?? ""
  }
  const response = await chrome.runtime.sendMessage<
    ProcessCaptureRequest,
    ProcessCaptureResponse
  >(request)

  await setLastCapture(response)
  await chrome.action.openPopup?.()
  scheduleOffscreenClose()

  return response
}

async function ensureOffscreenDocument(): Promise<void> {
  clearOffscreenClose()

  if (await chrome.offscreen.hasDocument()) return

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ["BLOBS", "DOM_SCRAPING", "WORKERS"],
    justification:
      "Crop captured screenshots, preprocess canvas pixels, and run local OCR."
  })
}

function scheduleOffscreenClose(): void {
  clearOffscreenClose()
  closeOffscreenTimer = setTimeout(() => {
    chrome.offscreen.closeDocument().catch(() => undefined)
  }, 60_000)
}

function clearOffscreenClose(): void {
  if (closeOffscreenTimer) {
    clearTimeout(closeOffscreenTimer)
    closeOffscreenTimer = undefined
  }
}
