# Code0 — In-Browser Polyglot & Remote Linux AI IDE

**Live at [code.sumedhnavuda.com](https://code.sumedhnavuda.com)**

Code0 is a zero-backend, browser-native AI IDE that runs **7+ programming languages directly inside Chrome** via **WebContainers + WebAssembly** — and also lets you **connect your own Linux server over SSH** to edit files and run a real Linux bash PTY right from the browser.

---

## Highlights

- **Zero-Backend In-Browser Execution (7+ Languages)**
  - **JavaScript / Node.js v24 & TypeScript** — Full isolated Node.js runtime, `npm install`, React/Vite/Express dev servers, and interactive `jsh` shell via **WebContainers** (`@webcontainer/api`).
  - **Python 3.12** — Full CPython runtime via **Pyodide WASM** with workspace module imports and session-isolated **`micropip`** package installation (`# pip: pkg1, pkg2`).
  - **SQLite 3** — In-browser SQL database (`sql.js` WASM) with persistent session tables and formatted ASCII query tables.
  - **Ruby 3.3** — CRuby + stdlib in WebAssembly (`@ruby/wasm-wasi`).
  - **PHP 8** — PHP runtime in WebAssembly (`php-wasm`) with automatic HTML live preview.
  - **Lua 5.4** — Native Lua 5.4 engine in WebAssembly (`wasmoon`).
  - **HTML / CSS / WebAssembly** — Instant live preview with Desktop / Tablet / Mobile viewports.
- **Bring Your Own Linux Server (Remote Linux / SSH Mode)**
  - Run our single-file, zero-dependency Linux agent ([public/code0-agent.mjs](public/code0-agent.mjs)) on any VPS, EC2, homelab, or local Linux machine.
  - Works securely over standard SSH port forwarding (`ssh -L 8787:127.0.0.1:8787 user@server`) or HTTPS / Tailscale / Cloudflare Tunnel.
  - Unlocks full native Linux compilers and tools (`gcc`, `g++`, `go`, `rustc`, `java`, `python3`, `docker`, etc.) inside Code0's Explorer, Monaco Editor, interactive PTY Terminal, and AI Agent.
- **Full-System Dark & White Theme + Auto-Save**
  - Seamless Dark and White (Light) theme across the entire IDE (Explorer, Editor, XTerm Terminal, Preview chrome, AI panel, and modals).
  - Toggleable **Auto-Save** (`Ctrl/⌘+S` manual save also supported) syncing automatically to either WebContainer or your connected Linux server.
- **BYOK Multi-Provider AI Coding Agent**
  - Bring your own API key (stored strictly in browser `localStorage`) for **OpenAI**, **Anthropic Claude**, **Google Gemini**, **OpenRouter**, or **Custom OpenAI-Compatible / local Ollama** endpoints.
  - **Agent Mode** writes files and runs commands directly in your browser sandbox or connected Linux server; **Mentor Mode** guides with progressive hints.

---

## Quick Start (Local Development)

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in Chrome or Edge.

### Connect Your Own Linux Server (SSH)

1. Forward port `8787` over SSH:
   ```bash
   ssh -L 8787:127.0.0.1:8787 user@your-linux-server
   ```
2. Start the zero-dependency Code0 agent on your server (requires Node.js 18+):
   ```bash
   curl -fsSL https://code.sumedhnavuda.com/code0-agent.mjs -o code0-agent.mjs
   node code0-agent.mjs --dir ~/my-project
   ```
3. In Code0, click **Linux SSH**, enter `http://127.0.0.1:8787`, and paste the printed Access Token.

---

## Production Build & COOP/COEP Headers

```bash
npm run build
npm run preview
```

Cross-Origin Isolation headers (`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`) are pre-configured in `vite.config.ts`, `vercel.json`, `netlify.toml`, and `public/_headers`.
