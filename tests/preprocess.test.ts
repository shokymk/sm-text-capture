import { describe, expect, it } from "vitest"

import { scaleRectForDevicePixels } from "../lib/preprocess"

describe("preprocess helpers", () => {
  it("scales CSS pixel selections into captured bitmap pixels", () => {
    expect(
      scaleRectForDevicePixels({ x: 10.2, y: 20.4, width: 100.6, height: 50.2 }, 2)
    ).toEqual({ x: 20, y: 41, width: 201, height: 100 })
  })
})
