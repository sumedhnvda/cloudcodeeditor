import { StarterTemplate } from "../types";

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "web-studio",
    name: "Full-Stack Node Web App",
    description:
      "Instant zero-install Node.js HTTP server + interactive frontend running inside Chrome.",
    badge: "Node.js",
    defaultOpenFile: "public/app.js",
    installRequired: false,
    startCommand: "npm run dev",
    files: {
      "package.json": JSON.stringify(
        {
          name: "code0-sandbox-app",
          version: "1.0.0",
          type: "module",
          scripts: {
            dev: "node server.js",
            start: "node server.js",
          },
          dependencies: {},
        },
        null,
        2
      ),
      "server.js": `import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const PORT = 3000;
const PUBLIC_DIR = path.join(process.cwd(), "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

const notes = [
  { id: 1, text: "Edit any file in Code0 and press Cmd/Ctrl+S", done: true },
  { id: 2, text: "Switch templates to run Python, SQL, Ruby, PHP, Lua, or React", done: false },
  { id: 3, text: "Connect your own Linux server over SSH or add an AI API key", done: false },
];

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", \`http://localhost:\${PORT}\`);

  if (url.pathname === "/api/system") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        runtime: "WebContainer In-Browser Node.js",
        nodeVersion: process.version,
        platform: os.platform(),
        arch: os.arch(),
        uptimeSec: Math.round(process.uptime()),
        cwd: process.cwd(),
      })
    );
    return;
  }

  if (url.pathname === "/api/notes" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ notes }));
    return;
  }

  if (url.pathname === "/api/notes" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    try {
      const { text } = JSON.parse(body);
      if (text && text.trim()) {
        const item = { id: Date.now(), text: text.trim(), done: false };
        notes.unshift(item);
        res.writeHead(201, { "Content-Type": "application/json" });
        res.end(JSON.stringify(item));
        return;
      }
    } catch {}
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Invalid note payload" }));
    return;
  }

  const relPath = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\\/+/, "");
  const filePath = path.join(PUBLIC_DIR, relPath);

  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(content);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("404 Not Found");
  }
});

server.listen(PORT, () => {
  console.log(\`\\x1b[36m[sandbox]\\x1b[0m Server listening on http://localhost:\${PORT}\`);
});
`,
      "public/index.html": `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Code0 Sandbox</title>
    <link rel="stylesheet" href="/style.css" />
  </head>
  <body>
    <main class="shell">
      <header class="hero">
        <div class="pill">
          <span class="dot"></span>
          Running inside your browser — zero cloud server
        </div>
        <h1>Code0 Browser Sandbox</h1>
        <p class="subtitle">
          A real Node.js runtime, filesystem, and HTTP server executing locally in Chrome.
          Switch templates for Python, SQLite, Ruby, PHP, Lua, or connect your own Linux server.
        </p>
      </header>

      <section class="stats-grid" id="system-stats">
        <div class="stat-card">
          <span class="label">Node Runtime</span>
          <strong id="node-version">Loading...</strong>
        </div>
        <div class="stat-card">
          <span class="label">Environment</span>
          <strong id="platform-info">Loading...</strong>
        </div>
        <div class="stat-card">
          <span class="label">Server Uptime</span>
          <strong id="uptime-info">0s</strong>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <h2>Live Backend API Scratchpad</h2>
          <span class="badge">POST /api/notes</span>
        </div>
        <form id="note-form" class="note-form">
          <input
            id="note-input"
            type="text"
            placeholder="Write a note to store in the in-browser Node server..."
            autocomplete="off"
          />
          <button type="submit">Add Note</button>
        </form>
        <ul id="note-list" class="note-list"></ul>
      </section>
    </main>

    <script type="module" src="/app.js"></script>
  </body>
</html>
`,
      "public/style.css": `:root {
  color-scheme: dark;
  --bg: #090b10;
  --surface: #121622;
  --border: rgba(255, 255, 255, 0.08);
  --text: #eef2ff;
  --muted: #94a3b8;
  --accent: #6366f1;
  --accent-soft: rgba(99, 102, 241, 0.16);
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: Inter, system-ui, -apple-system, sans-serif;
  background: radial-gradient(circle at top right, rgba(99, 102, 241, 0.14), transparent 42%),
    var(--bg);
  color: var(--text);
  min-height: 100vh;
  padding: 28px 20px 48px;
}

.shell {
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--accent-soft);
  border: 1px solid rgba(129, 140, 248, 0.3);
  color: #c7d2fe;
  font-size: 12px;
  font-weight: 500;
  margin-bottom: 12px;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #34d399;
  box-shadow: 0 0 10px #34d399;
}

h1 {
  font-size: 28px;
  letter-spacing: -0.02em;
  margin-bottom: 8px;
}

.subtitle {
  color: var(--muted);
  line-height: 1.55;
  font-size: 14px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px;
}

.stat-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stat-card .label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}

.stat-card strong {
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.panel-head h2 {
  font-size: 15px;
  font-weight: 600;
}

.badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  padding: 3px 8px;
  border-radius: 6px;
  background: rgba(56, 189, 248, 0.14);
  color: #7dd3fc;
}

.note-form {
  display: flex;
  gap: 8px;
}

.note-form input {
  flex: 1;
  background: #0b0e16;
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 10px 12px;
  color: var(--text);
  font-size: 13px;
  outline: none;
}

.note-form input:focus {
  border-color: rgba(129, 140, 248, 0.6);
}

.note-form button {
  background: var(--accent);
  color: #fff;
  border: none;
  border-radius: 9px;
  padding: 0 16px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.note-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.note-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: rgba(255, 255, 255, 0.025);
  border: 1px solid var(--border);
  border-radius: 9px;
  font-size: 13px;
  color: #dbe4ff;
}

.note-item .check {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #818cf8;
  flex-shrink: 0;
}
`,
      "public/app.js": `const nodeEl = document.getElementById("node-version");
const platformEl = document.getElementById("platform-info");
const uptimeEl = document.getElementById("uptime-info");
const noteListEl = document.getElementById("note-list");
const noteForm = document.getElementById("note-form");
const noteInput = document.getElementById("note-input");

async function fetchSystemInfo() {
  try {
    const res = await fetch("/api/system");
    const data = await res.json();
    nodeEl.textContent = data.nodeVersion;
    platformEl.textContent = \`\${data.platform} (\${data.arch})\`;
    uptimeEl.textContent = \`\${data.uptimeSec}s\`;
  } catch {
    nodeEl.textContent = "Static Preview";
    platformEl.textContent = "Browser";
  }
}

async function loadNotes() {
  try {
    const res = await fetch("/api/notes");
    const { notes } = await res.json();
    renderNotes(notes);
  } catch {
    renderNotes([
      { id: 1, text: "Edit public/app.js or ask the AI assistant to build a feature!" },
    ]);
  }
}

function renderNotes(notes) {
  noteListEl.innerHTML = notes
    .map(
      (n) => \`
      <li class="note-item">
        <span class="check"></span>
        <span>\${escapeHtml(n.text)}</span>
      </li>\`
    )
    .join("");
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[m]);
}

noteForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = noteInput.value.trim();
  if (!text) return;

  await fetch("/api/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

  noteInput.value = "";
  await loadNotes();
});

fetchSystemInfo();
loadNotes();
setInterval(fetchSystemInfo, 3000);
`,
    },
  },
  {
    id: "polyglot-lab",
    name: "Polyglot WASM Lab (7 Languages)",
    description:
      "Run Python, SQLite, Ruby, PHP, Lua, TypeScript, and JavaScript all inside your browser — zero cloud server.",
    badge: "7 Languages",
    defaultOpenFile: "main.py",
    installRequired: false,
    files: {
      "main.py": `# Python 3.12 running inside Chrome via Pyodide WebAssembly!
# Tip: Add "# pip: cowsay" at the top to auto-install packages via micropip.

import sys
import math
from helpers import greet

print(greet("Code0 Polyglot Lab"))
print(f"Python version: {sys.version.split()[0]}")

primes = [
    n for n in range(2, 60)
    if all(n % d != 0 for d in range(2, int(math.sqrt(n)) + 1))
]
print("Primes under 60:", primes)
`,
      "helpers.py": `def greet(name: str) -> str:
    return f"Hello from isolated Python WASM, {name}!"
`,
      "queries.sql": `-- SQLite 3 running natively in WebAssembly (sql.js)
CREATE TABLE IF NOT EXISTS languages (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  runtime TEXT NOT NULL,
  in_browser BOOLEAN NOT NULL
);

DELETE FROM languages;

INSERT INTO languages (name, runtime, in_browser) VALUES
  ('JavaScript / Node', 'WebContainer', 1),
  ('TypeScript', 'Node 24 Strip-Types', 1),
  ('Python 3.12', 'Pyodide WASM', 1),
  ('SQLite 3', 'sql.js WASM', 1),
  ('Ruby 3.3', 'ruby.wasm WASI', 1),
  ('PHP 8', 'php-wasm', 1),
  ('Lua 5.4', 'wasmoon WASM', 1);

SELECT id, name, runtime FROM languages ORDER BY id;
`,
      "hello.rb": `# Ruby 3.3 running inside Chrome via ruby.wasm (WASI)
puts "Ruby #{RUBY_VERSION} (#{RUBY_PLATFORM}) running in-browser!"

squares = (1..8).map { |n| [n, n * n] }.to_h
puts "Squares map: #{squares.inspect}"
`,
      "index.php": `<?php
// PHP 8 running natively in WebAssembly!
// Tip: Outputting HTML renders automatically in the Preview panel.
$languages = ["JavaScript", "TypeScript", "Python", "SQLite", "Ruby", "PHP", "Lua"];
?>
<!DOCTYPE html>
<html>
  <head>
    <style>
      body { font-family: system-ui, sans-serif; background: #090b10; color: #eef2ff; padding: 28px; }
      h1 { color: #a78bfa; margin-bottom: 8px; }
      li { margin: 6px 0; color: #cbd5e1; }
      code { color: #38bdf8; }
    </style>
  </head>
  <body>
    <h1>Hello from PHP <?= phpversion() ?> in WebAssembly!</h1>
    <p>Rendered directly in your browser without a PHP server.</p>
    <ul>
      <?php foreach ($languages as $idx => $lang): ?>
        <li>#<?= $idx + 1 ?> — <code><?= htmlspecialchars($lang) ?></code></li>
      <?php endforeach; ?>
    </ul>
  </body>
</html>
`,
      "script.lua": `-- Lua 5.4 running inside Chrome via wasmoon WebAssembly!
print("Lua version: " .. _VERSION)

local function fib(n)
  local a, b = 0, 1
  for _ = 1, n do
    a, b = b, a + b
  end
  return a
end

for i = 1, 10 do
  print(string.format("fib(%d) = %d", i, fib(i)))
end
`,
      "demo.ts": `// TypeScript executing natively in WebContainer Node.js v24
interface BenchmarkResult {
  label: string;
  sum: number;
  ms: number;
}

function runBenchmark(n: number): BenchmarkResult {
  const t0 = performance.now();
  let sum = 0;
  for (let i = 1; i <= n; i++) sum += i;
  return { label: \`Sum 1..\${n}\`, sum, ms: Number((performance.now() - t0).toFixed(3)) };
}

console.log("TypeScript in WebContainer:", runBenchmark(100_000));
`,
    },
  },
  {
    id: "python-studio",
    name: "Python 3.12 Sandbox (Pyodide)",
    description:
      "Full CPython 3.12 runtime in WebAssembly with local module imports and per-session micropip package installation.",
    badge: "Python + pip",
    defaultOpenFile: "app.py",
    installRequired: false,
    files: {
      "app.py": `# Full Python 3.12 running in WebAssembly (Pyodide)
# Install any pure-Python or Pyodide wheel package for this session:
# Uncomment the next line to test auto-installing a package:
# pip: tabulate

import statistics
from datetime import datetime

scores = [88, 92, 79, 95, 100, 84, 91]

print("=== Code0 Python 3.12 Browser Sandbox ===")
print("Timestamp:", datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
print(f"Count: {len(scores)} | Mean: {statistics.mean(scores):.2f} | Median: {statistics.median(scores)}")
print("Top 3 scores:", sorted(scores, reverse=True)[:3])
`,
      "data_utils.py": `def normalize(values: list[float]) -> list[float]:
    lo, hi = min(values), max(values)
    if hi == lo:
        return [0.0 for _ in values]
    return [round((v - lo) / (hi - lo), 4) for v in values]

if __name__ == "__main__":
    print("Normalized:", normalize([10, 20, 35, 50]))
`,
    },
  },
  {
    id: "react-vite",
    name: "React + Vite App",
    description:
      "Full React 18 + Vite HMR dev server installed and compiled inside your browser WebContainer.",
    badge: "React + HMR",
    defaultOpenFile: "src/App.jsx",
    installRequired: true,
    startCommand: "npm install && npm run dev",
    files: {
      "package.json": JSON.stringify(
        {
          name: "vite-react-sandbox",
          private: true,
          version: "0.1.0",
          type: "module",
          scripts: {
            dev: "vite --host",
            build: "vite build",
          },
          dependencies: {
            react: "^18.3.1",
            "react-dom": "^18.3.1",
          },
          devDependencies: {
            "@vitejs/plugin-react": "^4.3.4",
            vite: "^5.4.11",
          },
        },
        null,
        2
      ),
      "vite.config.js": `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
`,
      "index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>React + Vite Sandbox</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`,
      "src/main.jsx": `import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`,
      "src/App.jsx": `import { useState } from "react";

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <div className="container">
      <div className="card">
        <span className="tag">React + Vite in Code0</span>
        <h1>Hello from your Browser Sandbox</h1>
        <p>
          Edit <code>src/App.jsx</code> and save to see instant Hot Module Replacement.
        </p>
        <div className="actions">
          <button onClick={() => setCount((c) => c + 1)}>
            Count is {count}
          </button>
          <button className="ghost" onClick={() => setCount(0)}>
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
`,
      "src/index.css": `body {
  margin: 0;
  font-family: Inter, system-ui, sans-serif;
  background: #0b0d14;
  color: #eef2ff;
  min-height: 100vh;
  display: grid;
  place-items: center;
}

.card {
  background: #131826;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  padding: 28px;
  max-width: 460px;
  text-align: center;
}

.tag {
  display: inline-block;
  font-size: 12px;
  color: #a5b4fc;
  background: rgba(99, 102, 241, 0.16);
  padding: 4px 10px;
  border-radius: 999px;
  margin-bottom: 12px;
}

h1 {
  font-size: 24px;
  margin: 0 0 10px;
}

p {
  color: #94a3b8;
  font-size: 14px;
  line-height: 1.5;
}

code {
  color: #7dd3fc;
}

.actions {
  margin-top: 20px;
  display: flex;
  justify-content: center;
  gap: 10px;
}

button {
  background: #6366f1;
  color: white;
  border: none;
  border-radius: 9px;
  padding: 10px 18px;
  font-weight: 500;
  cursor: pointer;
}

button.ghost {
  background: rgba(255, 255, 255, 0.08);
}
`,
    },
  },
  {
    id: "sql-lab",
    name: "SQLite Database Lab",
    description:
      "In-browser SQLite 3 database with persistent session tables and formatted query output.",
    badge: "SQLite WASM",
    defaultOpenFile: "schema.sql",
    installRequired: false,
    files: {
      "schema.sql": `-- Click "Run SQL" to execute against your session SQLite 3 database!
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  language TEXT NOT NULL,
  stars INTEGER DEFAULT 0
);

DELETE FROM projects;

INSERT INTO projects (name, language, stars) VALUES
  ('Code0 IDE', 'TypeScript', 1280),
  ('Pyodide Kernel', 'Python', 940),
  ('TinySQL Engine', 'SQL', 610),
  ('Ruby WASM CLI', 'Ruby', 420);

SELECT language, COUNT(*) AS repos, SUM(stars) AS total_stars
FROM projects
GROUP BY language
ORDER BY total_stars DESC;
`,
    },
  },
  {
    id: "express-api",
    name: "Express REST API",
    description:
      "Install Express inside Chrome and build real JSON APIs with live endpoints.",
    badge: "Backend API",
    defaultOpenFile: "index.js",
    installRequired: true,
    startCommand: "npm install && npm start",
    files: {
      "package.json": JSON.stringify(
        {
          name: "express-browser-api",
          version: "1.0.0",
          type: "module",
          scripts: {
            start: "node index.js",
          },
          dependencies: {
            express: "^4.21.2",
          },
        },
        null,
        2
      ),
      "index.js": `import express from "express";

const app = express();
const PORT = 3001;

app.use(express.json());

const tasks = [
  { id: 1, title: "Boot Express inside Chrome", completed: true },
  { id: 2, title: "Test GET /api/tasks endpoint", completed: false },
];

app.get("/", (_req, res) => {
  res.send(\`
    <!doctype html>
    <html>
      <head>
        <title>Express Sandbox API</title>
        <style>
          body { font-family: system-ui, sans-serif; background: #0a0c12; color: #e2e8f0; padding: 32px; max-width: 680px; margin: 0 auto; }
          pre { background: #141824; border: 1px solid #242b3d; padding: 16px; border-radius: 10px; overflow: auto; }
          a { color: #818cf8; }
        </style>
      </head>
      <body>
        <h1>Express API Running in Code0</h1>
        <p>Try hitting <a href="/api/tasks">/api/tasks</a> or inspect the JSON below:</p>
        <pre id="out">Loading...</pre>
        <script>
          fetch('/api/tasks').then(r => r.json()).then(d => {
            document.getElementById('out').textContent = JSON.stringify(d, null, 2);
          });
        </script>
      </body>
    </html>
  \`);
});

app.get("/api/tasks", (_req, res) => {
  res.json({ count: tasks.length, tasks });
});

app.post("/api/tasks", (req, res) => {
  const { title } = req.body || {};
  if (!title) return res.status(400).json({ error: "title is required" });
  const task = { id: Date.now(), title, completed: false };
  tasks.push(task);
  res.status(201).json(task);
});

app.listen(PORT, () => {
  console.log(\`Express API running on http://localhost:\${PORT}\`);
});
`,
    },
  },
];
