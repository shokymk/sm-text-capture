import { startCaptureInActiveTab } from "./lens"

chrome.action.onClicked.addListener(() => {
  startCaptureInActiveTab().catch((error) => {
    console.error("Unable to start lens capture", error)
  })
})

chrome.commands.onCommand.addListener((command) => {
  if (command !== "start-lens") return

  startCaptureInActiveTab().catch((error) => {
    console.error("Unable to start lens capture", error)
  })
})
