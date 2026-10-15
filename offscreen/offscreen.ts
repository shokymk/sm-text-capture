import type {
  ProcessCaptureRequest,
  ProcessCaptureResponse,
  ProgressMessage
} from "../lib/messages"
import { recognizeText } from "../lib/ocr"
import {
  cropImageRegion,
  DEFAULT_PREPROCESS_OPTIONS,
  preprocessCanvas
} from "../lib/preprocess"
import { buildCaptureResult } from "../lib/schema"
import { getSettings } from "../lib/settings"
import { cleanTextForTags, extractTags } from "../lib/tags"

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target !== "offscreen" || message?.type !== "process-capture") {
    return false
  }

  processCapture(message)
    .then(sendResponse)
    .catch((error) => {
      sendResponse({
        error: error instanceof Error ? error.message : String(error)
      })
    })

  return true
})

async function processCapture(
  message: ProcessCaptureRequest
): Promise<ProcessCaptureResponse> {
  const startedAt = performance.now()
  const settings = await getSettings()
  const cropped = await cropImageRegion(message.dataUrl, message.rect, message.dpr)
  const ocrCanvas = preprocessCanvas(cropped, {
    ...DEFAULT_PREPROCESS_OPTIONS,
    enabled: settings.preprocessing
  })
  const thumbnailDataUrl = cropped.toDataURL("image/png")
  const recognized = await recognizeText(ocrCanvas, {
    language: settings.language,
    onProgress: (progress) => {
      const progressMessage: ProgressMessage = {
        target: "lens-progress",
        status: progress.status,
        progress: progress.progress
      }
      chrome.runtime.sendMessage(progressMessage).catch(() => undefined)
    }
  })
  const cleanedText = settings.stripChrome
    ? cleanTextForTags(recognized.text)
    : recognized.text
  const tags = extractTags(recognized.text, settings.stripChrome)

  return {
    result: buildCaptureResult({
      pageUrl: message.pageUrl,
      pageTitle: message.pageTitle,
      rect: message.rect,
      dpr: message.dpr,
      rawText: recognized.text,
      cleanedText,
      confidence: recognized.confidence,
      language: settings.language,
      tags,
      durationMs: Math.round(performance.now() - startedAt)
    }),
    thumbnailDataUrl
  }
}
