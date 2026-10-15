# Web Lens (sm-text-capture)

Web Lens is an early experiment in turning a visual snippet from a web page into structured, reusable text. Select a region of a page, run OCR on the screenshot locally, pull out hashtags, mentions, and candidate topics, then copy or download the result as JSON. An optional webhook can send a capture to a destination you configure.

The project explores a small browser-first workflow: can a user capture a post or other text-heavy area without copying page markup, and get a useful structured result in a few seconds? It is built as a Manifest V3 Chrome extension with Plasmo, React, TypeScript, and Tesseract.js.

## How it works

1. Start Web Lens from the extension toolbar or the `Ctrl+Shift+L` shortcut.
2. Drag over the part of the visible page you want to capture.
3. The extension captures the visible tab and crops the selected rectangle, accounting for display pixel ratio.
4. An offscreen extension document preprocesses the crop and runs Tesseract OCR with bundled English language data.
5. The result includes the recognized text, OCR confidence, source page and selection metadata, hashtags, mentions, and locally derived topic candidates.
6. Review or edit the text, then copy the JSON, download it, or explicitly send it to your configured webhook.

The main pieces live in `contents/overlay.tsx` (selection UI), `background/lens.ts` (capture coordination), `offscreen/offscreen.ts` (crop/OCR pipeline), and `lib/` (preprocessing, settings, tagging, and the export schema).

## Privacy and exposed values

There are no API keys, credentials, or required environment variables in this project. OCR and tag extraction run locally in the browser using bundled assets; the extension does not need a remote OCR service.

The extension stores its settings and most recent capture in Chrome extension local storage. That capture can include the selected screenshot thumbnail, OCR text, page title and URL, and selection coordinates. The configured webhook URL is also stored there. Treat these values as private to your browser profile and clear extension data if you do not want them retained.

No capture is sent to a webhook automatically. Sending is an explicit action in the popup, and the first send asks for confirmation. The webhook is the network destination for capture data. Chrome is also asked for permission to contact the webhook's origin when you save its URL. A webhook URL may contain sensitive information, so do not commit it or paste it into public issue reports.

Repository hygiene: `.env` files, local environment overrides, and common credential files are ignored by Git. Do not put secrets in source code, the manifest, or the README. If a credential was already committed, remove it from the repository and rotate/revoke it; ignore rules do not erase Git history.

## Development

Requirements: Node.js and npm.

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
```

The loadable Chrome extension is emitted to `build/chrome-mv3-prod`. The build first bundles `offscreen/offscreen.ts` as `offscreen/offscreen.js`; generated output, dependencies, and local secret files are excluded from Git.

## Useful commands

```bash
npm run typecheck  # check TypeScript
npm test           # run unit tests
```

## Current scope and limitations

- English OCR is bundled; the options currently offer English only.
- Topic candidates are heuristic and intended as suggestions, not authoritative classification.
- OCR quality depends on screenshot clarity, font size, contrast, and the selected crop.
- Captures are stored as the latest result, rather than as a searchable history.
- Webhook authentication and support for additional languages are open areas for the experiment.

## Project status

This is a prototype for exploring the capture-to-structured-text flow. The JSON format is versioned (`1.0`) so downstream experiments can consume a stable shape while the interface and extraction heuristics evolve.
