import { describe, expect, it } from "vitest"

import { buildCaptureResult } from "../lib/schema"

describe("capture result schema", () => {
  it("builds a stable export payload with source, text, tags, and meta", () => {
    const result = buildCaptureResult({
      capturedAt: "2026-06-05T12:34:56.000Z",
      durationMs: 1432,
      engineVersion: "tesseract.js@7",
      extractor: "compromise",
      language: "eng",
      pageTitle: "Example",
      pageUrl: "https://example.com/post/123",
      rect: { x: 120, y: 340, width: 600, height: 220 },
      dpr: 2,
      rawText: "Hello #world from @someone",
      cleanedText: "Hello #world from @someone",
      confidence: 87.3,
      tags: {
        hashtags: ["#world"],
        mentions: ["@someone"],
        keywords: [{ term: "hello world", score: 0.91 }]
      }
    })

    expect(result).toEqual({
      version: "1.0",
      capturedAt: "2026-06-05T12:34:56.000Z",
      source: {
        url: "https://example.com/post/123",
        title: "Example",
        selection: { x: 120, y: 340, width: 600, height: 220, dpr: 2 }
      },
      text: {
        raw: "Hello #world from @someone",
        cleaned: "Hello #world from @someone",
        confidence: 87.3,
        language: "eng"
      },
      tags: {
        hashtags: ["#world"],
        mentions: ["@someone"],
        keywords: [{ term: "hello world", score: 0.91 }]
      },
      meta: {
        engine: "tesseract.js@7",
        extractor: "compromise",
        durationMs: 1432
      }
    })
  })
})
