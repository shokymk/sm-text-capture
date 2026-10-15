import { sendToBackground } from "@plasmohq/messaging"
import { useEffect, useMemo, useState } from "react"
import type { ReactElement } from "react"

import type { ProgressMessage } from "./lib/messages"
import type { CaptureResult } from "./lib/schema"
import { getLastCapture, getSettings, setLastCapture } from "./lib/settings"
import { extractTags } from "./lib/tags"

type Status = {
  tone: "idle" | "success" | "error"
  message: string
}

export default function Popup(): ReactElement {
  const [result, setResult] = useState<CaptureResult | undefined>()
  const [thumbnail, setThumbnail] = useState("")
  const [editedText, setEditedText] = useState("")
  const [status, setStatus] = useState<Status>({
    tone: "idle",
    message: ""
  })
  const [progress, setProgress] = useState<ProgressMessage | undefined>()

  useEffect(() => {
    getLastCapture().then((session) => {
      if (!session) return
      setResult(session.result)
      setEditedText(session.result.text.cleaned)
      setThumbnail(session.thumbnailDataUrl)
    })
  }, [])

  useEffect(() => {
    const listener = (message: ProgressMessage) => {
      if (message?.target !== "lens-progress") return
      setProgress(message)
    }

    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [])

  const exportResult = useMemo(() => {
    if (!result) return undefined

    return {
      ...result,
      text: {
        ...result.text,
        cleaned: editedText
      },
      tags: extractTags(editedText)
    }
  }, [editedText, result])

  async function persistEditedResult(nextResult: CaptureResult): Promise<void> {
    setResult(nextResult)
    await setLastCapture({
      result: nextResult,
      thumbnailDataUrl: thumbnail
    })
  }

  async function copyJson(): Promise<void> {
    if (!exportResult) return
    await navigator.clipboard.writeText(JSON.stringify(exportResult, null, 2))
    await persistEditedResult(exportResult)
    setStatus({ tone: "success", message: "JSON copied" })
  }

  async function downloadJson(): Promise<void> {
    if (!exportResult) return

    const blob = new Blob([JSON.stringify(exportResult, null, 2)], {
      type: "application/json"
    })
    const url = URL.createObjectURL(blob)

    await chrome.downloads.download({
      url,
      filename: `lens-${exportResult.capturedAt.replace(/[:.]/g, "-")}.json`,
      saveAs: true
    })
    URL.revokeObjectURL(url)
    await persistEditedResult(exportResult)
    setStatus({ tone: "success", message: "Download started" })
  }

  async function sendWebhook(): Promise<void> {
    if (!exportResult) return

    const settings = await getSettings()
    if (!settings.webhookUrl) {
      setStatus({ tone: "error", message: "Webhook URL is not configured" })
      return
    }

    if (!settings.webhookConfirmed) {
      const confirmed = window.confirm(
        `Send this capture to ${new URL(settings.webhookUrl).origin}?`
      )
      if (!confirmed) return
    }

    const response = await fetch(settings.webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(exportResult)
    })

    await persistEditedResult(exportResult)
    setStatus({
      tone: response.ok ? "success" : "error",
      message: `Webhook responded ${response.status}`
    })
  }

  async function startLens(): Promise<void> {
    setProgress(undefined)
    setStatus({ tone: "idle", message: "" })
    await sendToBackground({ name: "start-capture" })
    window.close()
  }

  return (
    <main>
      <style>{styles}</style>
      <header>
        <h1>Web Lens</h1>
        <button type="button" onClick={startLens}>
          Start Lens
        </button>
      </header>

      {progress ? (
        <div className="progress">
          <progress value={progress.progress} max={1} />
          <span>{Math.round(progress.progress * 100)}%</span>
        </div>
      ) : null}

      {exportResult ? (
        <section className="capture">
          {thumbnail ? <img src={thumbnail} alt="Selected capture" /> : null}
          <label>
            Text
            <textarea
              value={editedText}
              onChange={(event) => setEditedText(event.target.value)}
            />
          </label>

          <div className="meta">
            <span>{exportResult.text.confidence.toFixed(1)} confidence</span>
            <span>{exportResult.text.language}</span>
          </div>

          <div className="chips">
            {[
              ...exportResult.tags.hashtags,
              ...exportResult.tags.mentions,
              ...exportResult.tags.keywords.map((keyword) => keyword.term)
            ].map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>

          <div className="actions">
            <button type="button" onClick={copyJson}>
              Copy JSON
            </button>
            <button type="button" onClick={downloadJson}>
              Download
            </button>
            <button type="button" onClick={sendWebhook}>
              Send
            </button>
          </div>
        </section>
      ) : (
        <p className="empty">No capture yet.</p>
      )}

      {status.message ? <p className={status.tone}>{status.message}</p> : null}
    </main>
  )
}

const styles = `
  * {
    box-sizing: border-box;
  }

  body {
    width: 380px;
    margin: 0;
    color: #172033;
    background: #f8fafc;
    font: 14px/1.4 Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }

  main {
    padding: 14px;
  }

  header,
  .actions,
  .meta,
  .progress {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  header {
    justify-content: space-between;
    margin-bottom: 12px;
  }

  h1 {
    margin: 0;
    font-size: 16px;
  }

  button {
    border: 1px solid #c7d2e0;
    border-radius: 6px;
    background: #ffffff;
    color: #172033;
    cursor: pointer;
    font-weight: 600;
    padding: 7px 10px;
  }

  button:hover {
    border-color: #3178c6;
  }

  img {
    display: block;
    max-width: 100%;
    max-height: 160px;
    object-fit: contain;
    border: 1px solid #d8e0ea;
    border-radius: 6px;
    background: #ffffff;
  }

  label {
    display: grid;
    gap: 6px;
    margin-top: 10px;
    font-weight: 700;
  }

  textarea {
    min-height: 120px;
    resize: vertical;
    border: 1px solid #c7d2e0;
    border-radius: 6px;
    padding: 8px;
    font: inherit;
  }

  .meta {
    color: #526179;
    font-size: 12px;
    justify-content: space-between;
    margin: 8px 0;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 10px 0;
  }

  .chips span {
    border: 1px solid #d6dee8;
    border-radius: 999px;
    background: #eef6ff;
    padding: 3px 7px;
    font-size: 12px;
  }

  .actions {
    justify-content: flex-end;
  }

  .progress {
    margin-bottom: 10px;
  }

  progress {
    flex: 1;
  }

  .empty {
    color: #526179;
  }

  .success {
    color: #176b3a;
  }

  .error {
    color: #a12828;
  }
`
