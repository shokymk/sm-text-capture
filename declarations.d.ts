import type {
  ProcessCaptureResponse,
  ProcessRegionRequest,
  StartCaptureRequest
} from "./lib/messages"

declare module "@plasmohq/messaging" {
  interface MessagesMetadata {
    "process-region": {
      req: ProcessRegionRequest
      res: ProcessCaptureResponse
    }
    "start-capture": {
      req: StartCaptureRequest
      res: { ok: true }
    }
  }
}
