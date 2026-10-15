import { createWorker, PSM } from "tesseract.js"

type OcrProgress = {
  status: string
  progress: number
}

export type OcrOptions = {
  language: string
  onProgress?: (progress: OcrProgress) => void
}

export type OcrResult = {
  text: string
  confidence: number
}

type TesseractWorker = Awaited<ReturnType<typeof createWorker>>

let workerPromise: Promise<TesseractWorker> | undefined
let currentLanguage = "eng"

export async function recognizeText(
  image: HTMLCanvasElement,
  options: OcrOptions
): Promise<OcrResult> {
  const worker = await getWorker(options)
  const result = await worker.recognize(image)

  return {
    text: result.data.text.trim(),
    confidence: Number(result.data.confidence.toFixed(1))
  }
}

async function getWorker(options: OcrOptions): Promise<TesseractWorker> {
  if (!workerPromise || currentLanguage !== options.language) {
    if (workerPromise) {
      const existing = await workerPromise
      await existing.terminate()
    }

    currentLanguage = options.language
    workerPromise = createWorker(options.language, 1, {
      corePath: chrome.runtime.getURL("tesseract"),
      langPath: chrome.runtime.getURL("assets").replace(/\/$/, ""),
      workerPath: chrome.runtime.getURL("tesseract/worker.min.js"),
      workerBlobURL: false,
      gzip: true,
      logger: (message) => {
        options.onProgress?.({
          status: message.status,
          progress: message.progress
        })
      }
    })
  }

  const worker = await workerPromise
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    preserve_interword_spaces: "1"
  })

  return worker
}
