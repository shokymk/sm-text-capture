import { Storage } from "@plasmohq/storage"

export type LensSettings = {
  webhookUrl: string
  preprocessing: boolean
  stripChrome: boolean
  language: string
  webhookConfirmed: boolean
}

export const DEFAULT_SETTINGS: LensSettings = {
  webhookUrl: "",
  preprocessing: true,
  stripChrome: true,
  language: "eng",
  webhookConfirmed: false
}

const storage = new Storage({ area: "local" })

export async function getSettings(): Promise<LensSettings> {
  const stored = await storage.get<Partial<LensSettings>>("settings")
  return {
    ...DEFAULT_SETTINGS,
    ...(stored ?? {})
  }
}

export async function saveSettings(settings: LensSettings): Promise<void> {
  await storage.set("settings", settings)
}

export async function getLastCapture(): Promise<CaptureSession | undefined> {
  return storage.get<CaptureSession>("lastCapture")
}

export async function setLastCapture(session: CaptureSession): Promise<void> {
  await storage.set("lastCapture", session)
}

export type CaptureSession = {
  result: import("./schema").CaptureResult
  thumbnailDataUrl: string
}
