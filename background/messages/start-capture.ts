import type { PlasmoMessaging } from "@plasmohq/messaging"

import { startCaptureInActiveTab } from "../lens"

const handler: PlasmoMessaging.MessageHandler = async (_request, response) => {
  await startCaptureInActiveTab()
  response.send({ ok: true })
}

export default handler
