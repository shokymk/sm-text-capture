import type { SelectionRect } from "./schema"

export type PreprocessOptions = {
  enabled: boolean
  upscaleFactor: number
}

export const DEFAULT_PREPROCESS_OPTIONS: PreprocessOptions = {
  enabled: true,
  upscaleFactor: 2
}

export function scaleRectForDevicePixels(
  rect: SelectionRect,
  dpr: number
): SelectionRect {
  return {
    x: Math.round(rect.x * dpr),
    y: Math.round(rect.y * dpr),
    width: Math.round(rect.width * dpr),
    height: Math.round(rect.height * dpr)
  }
}

export async function cropImageRegion(
  dataUrl: string,
  rect: SelectionRect,
  dpr: number
): Promise<HTMLCanvasElement> {
  const bitmap = await loadImageBitmap(dataUrl)
  const cropRect = clampRect(
    scaleRectForDevicePixels(rect, dpr),
    bitmap.width,
    bitmap.height
  )
  const canvas = document.createElement("canvas")
  const context = get2dContext(canvas)

  canvas.width = cropRect.width
  canvas.height = cropRect.height
  context.drawImage(
    bitmap,
    cropRect.x,
    cropRect.y,
    cropRect.width,
    cropRect.height,
    0,
    0,
    cropRect.width,
    cropRect.height
  )
  bitmap.close()

  return canvas
}

export function preprocessCanvas(
  source: HTMLCanvasElement,
  options = DEFAULT_PREPROCESS_OPTIONS
): HTMLCanvasElement {
  if (!options.enabled) return source

  const factor = Math.max(1, options.upscaleFactor)
  const canvas = document.createElement("canvas")
  const context = get2dContext(canvas)

  canvas.width = Math.round(source.width * factor)
  canvas.height = Math.round(source.height * factor)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  context.drawImage(source, 0, 0, canvas.width, canvas.height)

  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  applyGrayscaleContrast(image.data)
  context.putImageData(image, 0, 0)

  return canvas
}

function applyGrayscaleContrast(data: Uint8ClampedArray): void {
  let min = 255
  let max = 0

  for (let index = 0; index < data.length; index += 4) {
    const gray = Math.round(
      data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114
    )
    data[index] = gray
    data[index + 1] = gray
    data[index + 2] = gray
    min = Math.min(min, gray)
    max = Math.max(max, gray)
  }

  const range = Math.max(1, max - min)

  for (let index = 0; index < data.length; index += 4) {
    const stretched = Math.round(((data[index] - min) / range) * 255)
    data[index] = stretched
    data[index + 1] = stretched
    data[index + 2] = stretched
  }
}

async function loadImageBitmap(dataUrl: string): Promise<ImageBitmap> {
  const response = await fetch(dataUrl)
  const blob = await response.blob()
  return createImageBitmap(blob)
}

function clampRect(
  rect: SelectionRect,
  imageWidth: number,
  imageHeight: number
): SelectionRect {
  const x = Math.max(0, Math.min(rect.x, imageWidth))
  const y = Math.max(0, Math.min(rect.y, imageHeight))
  const width = Math.max(1, Math.min(rect.width, imageWidth - x))
  const height = Math.max(1, Math.min(rect.height, imageHeight - y))

  return { x, y, width, height }
}

function get2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", { willReadFrequently: true })

  if (!context) {
    throw new Error("Unable to create 2D canvas context")
  }

  return context
}
