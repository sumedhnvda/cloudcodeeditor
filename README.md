# CloudCode — In-Browser AI Code Editor & Sandbox

> Zero-backend, browser-native AI IDE powered by **WebContainers** (`@webcontainer/api`), **Monaco Editor**, **XTerm.js**, and **BYOK (Bring Your Own Key)** multi-provider AI coding agents.

Everything executes **inside your browser tab** in an ephemeral, isolated Node.js sandbox — no Docker containers, no cloud backend, no remote server compute required. Packages you install with `npm install` live strictly inside that browser session.

---

## Features

- **Isolated In-Browser Compute (WebContainers)**
  - Real Node.js runtime, `npm`, and interactive `jsh` shell running inside Chrome/Chromium via WebAssembly + `SharedArrayBuffer`.
  - Session-isolated filesystem: anything you install or run stays inside the current tab session.
  - Automatic dev-server detection (`server-ready` / `port` events) with live iframe preview and responsive viewport switcher (Desktop / Tablet / Mobile).
  - Automatic preview error forwarding with one-click **Fix with AI**.
- **VS Code–Grade Editor & Workspace**
  - Locally bundled **Monaco Editor** (zero CDN dependency) with syntax highlighting, IntelliSense, formatting, custom dark/light themes, multi-tab management, breadcrumbs, and `Ctrl/⌘+S` auto-sync.
  - Full **File Explorer** with nested folders, create/rename/delete, search filter, local file upload, WebContainer sync, and one-click **Download as ZIP**.
  - **Quick Open** (`Ctrl/⌘+P`), resizable split panes, and keyboard toggles (`Ctrl/⌘+B` Explorer, `Ctrl/⌘+J` Terminal, `Ctrl/⌘+L` AI Panel).
- **Starter Sandbox Templates**
  - **Full-Stack Node Web App** — instant zero-install Node.js HTTP server + REST API + live frontend.
  - **React + Vite App** — full Vite HMR + React 18 installed and built directly inside the browser.
  - **Express REST API** — Express server with interactive JSON endpoints.
  - **Node.js Script Playground** — fast CLI & algorithm experimentation.
- **BYOK Multi-Provider AI Coding Agent**
  - Bring your own API key — keys are stored strictly in browser `localStorage` and talk directly to your chosen provider.
  - Supports **OpenAI**, **Anthropic Claude**, **Google Gemini**, **OpenRouter**, and **Custom OpenAI-Compatible endpoints** (including local **Ollama**).
  - **Agent Mode**: Reads your workspace files and terminal output, streams structured file edits (`write_file`, `delete_file`) and shell commands (`npm install ...`) with reviewable action cards or optional Auto-Apply.
  - **Mentor Mode**: Guides you with progressive hints and explanations without spoiling the whole solution.

---

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`) in Chrome or Edge.

### Production Build

```bash
npm run build
npm run preview
```

---

## Deployment Notes (COOP / COEP Headers)

WebContainers require Cross-Origin Isolation (`SharedArrayBuffer`). This repository includes ready-to-use header configs for common static hosts:

- **Vite dev & preview**: configured in `vite.config.ts`
- **Vercel**: `vercel.json`
- **Netlify**: `netlify.toml`
- **Cloudflare Pages**: `public/_headers`

Required HTTP headers:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: credentialless
```

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4
- **In-Browser Sandbox**: `@webcontainer/api`
- **Code Editor**: `monaco-editor` + `@monaco-editor/react`
- **Terminal**: `@xterm/xterm` + `@xterm/addon-fit` + `@xterm/addon-web-links`
- **Icons & Notifications**: `lucide-react`, `sonner`, `jszip`
