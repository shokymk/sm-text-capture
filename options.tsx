import { useEffect, useState } from "react"
import type { ReactElement } from "react"

import { DEFAULT_SETTINGS, getSettings, saveSettings } from "./lib/settings"
import type { LensSettings } from "./lib/settings"

type SaveStatus = {
  tone: "idle" | "success" | "error"
  message: string
}

export default function Options(): ReactElement {
  const [settings, setSettings] = useState<LensSettings>(DEFAULT_SETTINGS)
  const [status, setStatus] = useState<SaveStatus>({
    tone: "idle",
    message: ""
  })

  useEffect(() => {
    getSettings().then(setSettings)
  }, [])

  async function save(): Promise<void> {
    try {
      const nextSettings = { ...settings }

      if (nextSettings.webhookUrl) {
        const url = new URL(nextSettings.webhookUrl)
        const origin = `${url.origin}/`
        const granted = await chrome.permissions.request({
          origins: [origin]
        })

        if (!granted) {
          setStatus({
            tone: "error",
            message: "Webhook host permission was not granted"
          })
          return
        }
      }

      await saveSettings(nextSettings)
      setStatus({ tone: "success", message: "Settings saved" })
    } catch (error) {
      setStatus({
        tone: "error",
        message: error instanceof Error ? error.message : String(error)
      })
    }
  }

  return (
    <main>
      <style>{styles}</style>
      <h1>Web Lens Settings</h1>

      <label>
        Webhook URL
        <input
          type="url"
          placeholder="https://example.com/webhook"
          value={settings.webhookUrl}
          onChange={(event) =>
            setSettings({
              ...settings,
              webhookUrl: event.target.value,
              webhookConfirmed: false
            })
          }
        />
      </label>

      <label>
        OCR language
        <select
          value={settings.language}
          onChange={(event) =>
            setSettings({ ...settings, language: event.target.value })
          }>
          <option value="eng">English</option>
        </select>
      </label>

      <label className="check">
        <input
          type="checkbox"
          checked={settings.preprocessing}
          onChange={(event) =>
            setSettings({ ...settings, preprocessing: event.target.checked })
          }
        />
        Preprocess screenshots
      </label>

      <label className="check">
        <input
          type="checkbox"
          checked={settings.stripChrome}
          onChange={(event) =>
            setSettings({ ...settings, stripChrome: event.target.checked })
          }
        />
        Strip social UI text
      </label>

      <button type="button" onClick={save}>
        Save
      </button>

      {status.message ? <p className={status.tone}>{status.message}</p> : null}
    </main>
  )
}

const styles = `
  * {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    color: #172033;
    background: #f8fafc;
    font: 14px/1.4 Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  }

  main {
    width: min(560px, calc(100vw - 32px));
    margin: 0 auto;
    padding: 24px 0;
  }

  h1 {
    margin: 0 0 18px;
    font-size: 22px;
  }

  label {
    display: grid;
    gap: 6px;
    margin: 14px 0;
    font-weight: 700;
  }

  input,
  select {
    border: 1px solid #c7d2e0;
    border-radius: 6px;
    padding: 8px;
    font: inherit;
  }

  .check {
    align-items: center;
    display: flex;
    font-weight: 600;
    gap: 8px;
  }

  button {
    border: 1px solid #2563eb;
    border-radius: 6px;
    background: #2563eb;
    color: #ffffff;
    cursor: pointer;
    font-weight: 700;
    margin-top: 8px;
    padding: 8px 12px;
  }

  .success {
    color: #176b3a;
  }

  .error {
    color: #a12828;
  }
`
