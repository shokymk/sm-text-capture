export type SelectionRect = {
  x: number
  y: number
  width: number
  height: number
}

export type SourceSelection = SelectionRect & {
  dpr: number
}

export type Keyword = {
  term: string
  score: number
}

export type CaptureTags = {
  hashtags: string[]
  mentions: string[]
  keywords: Keyword[]
}

export type CaptureResult = {
  version: "1.0"
  capturedAt: string
  source: {
    url: string
    title: string
    selection: SourceSelection
  }
  text: {
    raw: string
    cleaned: string
    confidence: number
    language: string
  }
  tags: CaptureTags
  meta: {
    engine: string
    extractor: string
    durationMs: number
  }
}

export type BuildCaptureResultInput = {
  capturedAt?: string
  pageUrl: string
  pageTitle: string
  rect: SelectionRect
  dpr: number
  rawText: string
  cleanedText: string
  confidence: number
  language: string
  tags: CaptureTags
  durationMs: number
  engineVersion?: string
  extractor?: string
}

export const CAPTURE_SCHEMA_VERSION = "1.0" as const
export const DEFAULT_ENGINE = "tesseract.js@7"
export const DEFAULT_EXTRACTOR = "compromise"

export function buildCaptureResult(
  input: BuildCaptureResultInput
): CaptureResult {
  return {
    version: CAPTURE_SCHEMA_VERSION,
    capturedAt: input.capturedAt ?? new Date().toISOString(),
    source: {
      url: input.pageUrl,
      title: input.pageTitle,
      selection: {
        ...input.rect,
        dpr: input.dpr
      }
    },
    text: {
      raw: input.rawText,
      cleaned: input.cleanedText,
      confidence: input.confidence,
      language: input.language
    },
    tags: input.tags,
    meta: {
      engine: input.engineVersion ?? DEFAULT_ENGINE,
      extractor: input.extractor ?? DEFAULT_EXTRACTOR,
      durationMs: input.durationMs
    }
  }
}
