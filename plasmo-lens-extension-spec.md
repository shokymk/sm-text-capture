# Web Lens Extension — Technical Spec

A browser extension that lets a user draw a box over any region of a page, OCRs the
text inside it, extracts keyword/topic tags, and exports the result as JSON
(clipboard, file download, or webhook). Built on **Plasmo** (TypeScript + React,
Manifest V3). All processing runs client-side; nothing leaves the device unless the
user explicitly sends it.

---

## 1. Tech stack

- **Framework:** Plasmo (file-based MV3, React, TypeScript)
- **OCR:** `tesseract.js` (WASM), `eng` language data bundled locally
- **Keyword extraction:** `yake` (or `compromise` for noun-phrase/topic extraction) plus regex for hashtags/mentions
- **Messaging:** `@plasmohq/messaging` (request/response + ports for OCR progress)
- **Storage:** `@plasmohq/storage` (settings: webhook URL, preprocessing toggles)
- **Capture surface:** `chrome.tabs.captureVisibleTab` + `chrome.offscreen`

Rationale for the offscreen document: MV3 service workers have no `document` or
DOM `<canvas>`, and running Tesseract inside a content script subjects its
WASM/worker loading to the *host page's* CSP, which breaks unpredictably. An
offscreen document is our own extension page with our own CSP — the correct place
for cropping, canvas preprocessing, and OCR.

---

## 2. Architecture & data flow

Four runtime contexts, each with one job:

```
┌─────────────────┐   rect+dpr    ┌──────────────┐  capture()   ┌─────────────────┐
│ Content script  │ ────────────▶ │  Background   │ ───────────▶ │  chrome.tabs    │
│ (selection UI)  │               │ (orchestrator)│ ◀─────────── │ captureVisibleTab│
└─────────────────┘               └──────┬───────┘   dataURL     └─────────────────┘
        ▲                                 │ image + rect
        │ result (JSON)                   ▼
┌─────────────────┐   JSON        ┌──────────────────────────────────────┐
│     Popup       │ ◀──────────── │        Offscreen document             │
│ (display+share) │               │ crop → preprocess → OCR → tag → JSON   │
└─────────────────┘               └──────────────────────────────────────┘
```

**Sequence:**

1. User triggers the lens (toolbar click or keyboard command). The toolbar
   click grants `activeTab`, which is what authorizes `captureVisibleTab`.
2. Background injects/activates the content-script overlay on the active tab.
3. User drags a rectangle. The overlay reports `{x, y, width, height}` in CSS
   pixels plus `window.devicePixelRatio`.
4. Background calls `captureVisibleTab()` → full-tab PNG data URL.
5. Background ensures the offscreen document exists, then forwards
   `{ dataURL, rect, dpr, pageUrl, pageTitle }`.
6. Offscreen doc crops, preprocesses, OCRs, extracts tags, assembles the JSON
   payload, and returns it.
7. Background opens/updates the popup with the result; popup offers share/send.

---

## 3. Project structure (Plasmo)

```
lens-extension/
├── package.json              # manifest config lives under the "manifest" key
├── assets/
│   └── eng.traineddata       # bundled OCR language model
├── background/
│   ├── index.ts              # orchestrator, offscreen lifecycle
│   └── messages/
│       ├── start-capture.ts  # activeTab → injects overlay
│       └── process-region.ts # captureVisibleTab → offscreen → result
├── contents/
│   └── overlay.tsx           # CSUI selection overlay (React)
├── offscreen/
│   ├── offscreen.html
│   └── offscreen.ts          # crop + preprocess + Tesseract + tagging
├── lib/
│   ├── preprocess.ts         # canvas upscale/grayscale/contrast
│   ├── ocr.ts                # Tesseract worker wrapper
│   ├── tags.ts               # hashtag/mention regex + YAKE keywords
│   └── schema.ts             # CaptureResult type + builder
├── popup.tsx                 # result view + share/send actions
└── options.tsx               # webhook URL, toggles, language
```

---

## 4. Permissions (package.json `manifest` block)

```jsonc
{
  "manifest": {
    "permissions": ["activeTab", "offscreen", "storage", "downloads"],
    "optional_host_permissions": ["https://*/*"],   // requested at runtime for the user's webhook only
    "commands": {
      "start-lens": {
        "suggested_key": { "default": "Ctrl+Shift+L" },
        "description": "Start region capture"
      }
    },
    "web_accessible_resources": [
      {
        "resources": ["assets/eng.traineddata", "tesseract/*"],
        "matches": ["<all_urls>"]
      }
    ]
  }
}
```

Notes:
- `captureVisibleTab` needs only `activeTab` because capture is always
  user-initiated. No broad host permission required for the core flow.
- The webhook target is granted via `optional_host_permissions`, requested
  *only* for the specific origin the user saves in settings (see §7).

---

## 5. Component specs

### 5.1 Selection overlay (`contents/overlay.tsx`)
- Plasmo CSUI mounting a full-viewport, fixed, high-z-index transparent layer.
- Pointer events: `mousedown` sets origin, `mousemove` draws the rubber-band rect,
  `mouseup` finalizes. `Esc` cancels and unmounts.
- On finalize, sends `{ rect, dpr: window.devicePixelRatio }` to background and
  removes itself.
- **DPR is load-bearing.** On hi-DPI displays the captured PNG is larger than CSS
  pixels by a factor of `dpr`. The crop rect handed to the offscreen doc must be
  multiplied by `dpr` or the box lands in the wrong place at the wrong size.

### 5.2 Background (`background/index.ts` + messages)
- `start-capture`: confirms `activeTab`, injects the overlay.
- `process-region`: calls `captureVisibleTab({ format: "png" })`, ensures a single
  offscreen document (`chrome.offscreen.createDocument` if not already present,
  reason `DOM_SCRAPING`/`BLOBS`), forwards payload, awaits result, routes to popup.
- Owns offscreen lifecycle — only one offscreen document may exist; create lazily,
  close on idle.

### 5.3 Offscreen document (`offscreen/offscreen.ts`)
- `crop`: load the data URL via `createImageBitmap`, draw the (dpr-scaled) rect
  onto a canvas.
- `preprocess` (`lib/preprocess.ts`): upscale ~2×, grayscale, contrast stretch.
  This step is where most of the accuracy comes from on screenshot text.
- `ocr` (`lib/ocr.ts`): Tesseract worker with PSM 6 (single uniform block — a post
  is one block). Configure `workerPath`/`corePath`/`langPath` to
  `chrome.runtime.getURL(...)` so nothing loads from a CDN. Stream progress back
  over a Plasmo port so the popup can show a spinner/percentage.
- `tag` (`lib/tags.ts`): see §6.
- Returns a `CaptureResult` (§8).

### 5.4 Popup (`popup.tsx`)
- Shows: cropped thumbnail, cleaned text (editable), tag chips, confidence.
- Actions: Copy JSON, Download .json, Send to webhook, (optional) native Share.
- Editing text re-runs tag extraction locally before export.

### 5.5 Options (`options.tsx`)
- Webhook URL field. On save, validate the URL and call
  `chrome.permissions.request({ origins: [origin] })` to grant just that host.
- Toggles: preprocessing on/off, strip-chrome heuristic on/off, OCR language.
- Persisted with `@plasmohq/storage`.

---

## 6. Tag extraction

Two layers, both pure JS, no model download:

1. **Author-provided tags** — regex `#[\w]+` and `@[\w.]+` out of the raw text.
   On social posts these are the highest-quality tags; keep them separate from
   derived keywords.
2. **Derived keywords** — run the remaining prose through YAKE (unsupervised,
   strong on short text) and return ranked `{ term, score }`. `compromise` is an
   alternative if you'd rather pull `.topics()` and noun phrases.

**Junk-stripping (the real accuracy risk).** A region grab of a post often also
captures the username, timestamp, and like/comment/share counts, which pollute the
keyword set. Before extraction, drop: standalone numeric tokens, lone handles,
common UI words (Like, Reply, Share, Follow), and relative-time strings
(`\d+[smhdw]` / "ago"). Gate this behind the options toggle since it's heuristic.

Emojis: Tesseract drops or garbles them — acceptable for keywords; don't rely on
them surviving.

---

## 7. Send / share targets

The export payload is always the JSON in §8. Four sinks:

- **Copy to clipboard** — `navigator.clipboard.writeText(JSON.stringify(result, null, 2))` from the popup.
- **Download file** — `chrome.downloads.download` of a Blob URL, default name `lens-<timestamp>.json`.
- **Webhook POST** — `fetch(webhookUrl, { method: "POST", headers: {"content-type":"application/json"}, body })`. The URL comes **only** from user settings, never from page content, and the host permission is requested per-origin at save time. Show a one-time confirmation before the first POST and surface the response status to the user.
- **Native share** *(optional)* — `navigator.share({ text })` where supported; fall back to clipboard otherwise.

Security guardrails worth keeping: never derive the destination from scanned/page
content; never auto-send; treat the OCR'd text as untrusted (don't `eval`/inject it
anywhere); the webhook is the only network egress and it is opt-in.

---

## 8. JSON output schema

```jsonc
{
  "version": "1.0",
  "capturedAt": "2026-06-05T12:34:56.000Z",
  "source": {
    "url": "https://example.com/post/123",   // page URL (activeTab)
    "title": "Example",
    "selection": { "x": 120, "y": 340, "width": 600, "height": 220, "dpr": 2 }
  },
  "text": {
    "raw": "full OCR output",
    "cleaned": "after junk-stripping",
    "confidence": 87.3,
    "language": "eng"
  },
  "tags": {
    "hashtags": ["#example"],
    "mentions": ["@someone"],
    "keywords": [{ "term": "machine learning", "score": 0.91 }]
  },
  "meta": {
    "engine": "tesseract.js@5",
    "extractor": "yake",
    "durationMs": 1432
  }
}
```

`lib/schema.ts` exports the `CaptureResult` TypeScript type plus a builder that
fills `meta`/`capturedAt` so every sink emits an identical shape.

---

## 9. Known gotchas (collected)

- Service worker has no canvas → all pixel work happens in the offscreen doc.
- Only one offscreen document at a time → background must manage create/close.
- Host-page CSP would fight Tesseract in a content script → offscreen doc avoids it.
- `devicePixelRatio` must scale the crop rect → otherwise misaligned box.
- Bundle `eng.traineddata` + worker/core locally → no CDN, works offline, no CSP issues.
- Tesseract cold start is slow → lazy-init the worker, keep it warm across captures.
- Captured chrome (handles/timestamps/counts) pollutes keywords → heuristic strip.

---

## 10. Build phases

1. **M1 — Capture loop.** Overlay → rect → captureVisibleTab → crop in offscreen → show thumbnail in popup. Validates DPR math and the offscreen plumbing.
2. **M2 — OCR.** Tesseract wired with local assets + PSM 6; cleaned text in popup with progress.
3. **M3 — Tagging + schema.** Hashtag/mention regex + YAKE; assemble `CaptureResult`.
4. **M4 — Export.** Copy + download.
5. **M5 — Webhook + options.** Settings UI, per-origin optional permission, confirmation, status feedback.
6. **Stretch.** DOM-first/OCR-fallback hybrid (read selectable text under the rect, OCR only when none exists); on-device Gemini Nano (Chrome Prompt API) as a higher-quality keyword/topic extractor once availability stabilizes.

---

## 11. Open questions

- Multi-language OCR, or `eng` only for v1? (Each language adds a traineddata file to bundle.)
- Should captures be logged/history-listed locally, or fire-and-forget?
- Webhook auth — does the destination need a bearer token/header field in settings?
