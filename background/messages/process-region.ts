import type { PlasmoMessaging } from "@plasmohq/messaging"

import type { ProcessRegionRequest } from "../../lib/messages"
import { processRegion } from "../lens"

const handler: PlasmoMessaging.MessageHandler<ProcessRegionRequest> = async (
  request,
  response
) => {
  if (!request.body) {
    throw new Error("Missing selected region")
  }

  const result = await processRegion(request.body)
  response.send(result)
}

export default handler
