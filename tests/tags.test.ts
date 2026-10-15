import { describe, expect, it } from "vitest"

import { cleanTextForTags, extractTags } from "../lib/tags"

describe("tag extraction", () => {
  it("keeps authored hashtags and mentions separate from derived keywords", () => {
    const tags = extractTags(
      "Follow @ada.dev 2h ago\nMachine learning teams ship better OCR workflows with #AI #OCR"
    )

    expect(tags.hashtags).toEqual(["#AI", "#OCR"])
    expect(tags.mentions).toEqual(["@ada.dev"])
    expect(tags.keywords.map((keyword) => keyword.term)).toContain(
      "machine learning"
    )
  })

  it("strips social chrome without removing meaningful prose", () => {
    expect(
      cleanTextForTags("Like Reply Share 12 4h ago\nFollow @author\nCapture text from screenshots")
    ).toBe("Capture text from screenshots")
  })
})
