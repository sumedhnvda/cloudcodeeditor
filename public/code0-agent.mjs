#!/usr/bin/env node
/**
 * Code0 Remote Linux Agent — Zero-Dependency Bridge for Code0 IDE
 *
 * Run on any Linux / macOS server (Node.js 18+):
 *   curl -fsSL https://code.sumedhnavuda.com/code0-agent.mjs -o code0-agent.mjs
 *   node code0-agent.mjs --dir ~/my-project --port 8787
 *
 * Recommended secure SSH workflow (zero open firewall ports, end-to-end SSH encrypted):
 *   1. SSH into your server with local port forwarding:
 *        ssh -L 8787:127.0.0.1:8787 user@your-linux-server
 *   2. Start this agent on the server:
 *        node code0-agent.mjs --dir ~/my-project
 *   3. In Code0 (https://code.sumedhnavuda.com), click "Connect Linux",
 *      enter http://127.0.0.1:8787 and paste the printed Access Token.
 */

import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { spawn, execFileSync } from "node:child_process";

// Parse CLI arguments
function getArg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const PORT = Number(getArg("port", process.env.CODE0_PORT || "8787"));
const HOST = getArg("host", process.env.CODE0_HOST || "127.0.0.1");
const WORKSPACE_DIR = path.resolve(getArg("dir", process.env.CODE0_DIR || process.cwd()));
const TOKEN = getArg("token", process.env.CODE0_TOKEN || crypto.randomBytes(18).toString("hex"));

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".cache",
  ".venv",
  "venv",
  "__pycache__",
  "target",
  "dist",
  "build",
]);
const MAX_FILE_BYTES = 250_000;
const MAX_TOTAL_FILES = 400;

function detectToolchains() {
  const candidates = [
    "node",
    "python3",
    "gcc",
    "g++",
    "go",
    "rustc",
    "cargo",
    "java",
    "ruby",
    "php",
    "lua",
    "git",
    "docker",
  ];
  const found = [];
  for (const bin of candidates) {
    try {
      execFileSync("which", [bin], { stdio: "ignore" });
      found.push(bin);
    } catch {
      // Not installed
    }
  }
  return found;
}

const HAS_PYTHON3 = (() => {
  try {
    execFileSync("which", ["python3"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

function safeResolve(relPath) {
  const cleaned = String(relPath || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
  const resolved = path.resolve(WORKSPACE_DIR, cleaned);
  if (resolved !== WORKSPACE_DIR && !resolved.startsWith(WORKSPACE_DIR + path.sep)) {
    throw new Error("Path escapes workspace root");
  }
  return resolved;
}

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Private-Network", "true");
}

function sendJson(res, status, data) {
  setCors(res);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function isAuthorized(req, urlObj) {
  const auth = req.headers.authorization || "";
  if (auth === `Bearer ${TOKEN}`) return true;
  if (urlObj.searchParams.get("token") === TOKEN) return true;
  return false;
}

async function readJsonBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 5_000_000) throw new Error("Payload too large");
  }
  return body ? JSON.parse(body) : {};
}

async function snapshotWorkspace() {
  const files = {};
  const emptyDirs = [];
  let count = 0;

  async function walk(absDir, relDir) {
    if (count >= MAX_TOTAL_FILES) return;
    let entries;
    try {
      entries = await fs.readdir(absDir, { withFileTypes: true });
    } catch {
      return;
    }

    if (entries.length === 0 && relDir) {
      emptyDirs.push(relDir);
      return;
    }

    for (const entry of entries) {
      if (count >= MAX_TOTAL_FILES) break;
      if (IGNORED_DIRS.has(entry.name)) continue;
      if (entry.name === "package-lock.json") continue;

      const nextAbs = path.join(absDir, entry.name);
      const nextRel = relDir ? `${relDir}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        await walk(nextAbs, nextRel);
      } else if (entry.isFile()) {
        try {
          const stat = await fs.stat(nextAbs);
          if (stat.size > MAX_FILE_BYTES) continue;
          const text = await fs.readFile(nextAbs, "utf-8");
          if (!text.includes("\u0000")) {
            files[nextRel] = text;
            count++;
          }
        } catch {
          // Skip unreadable files
        }
      }
    }
  }

  await walk(WORKSPACE_DIR, "");
  return { files, emptyDirs };
}

// ---------------------------------------------------------------------------
// Minimal RFC 6455 WebSocket implementation (zero dependencies)
// ---------------------------------------------------------------------------
function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function sendWsText(socket, obj) {
  if (socket.destroyed) return;
  const buf = Buffer.from(JSON.stringify(obj), "utf-8");
  socket.write(encodeWsFrame(0x1, buf));
}

function spawnLinuxPty(cols = 100, rows = 28) {
  const shell = process.env.SHELL || "/bin/bash";

  if (HAS_PYTHON3) {
    // Pure Python stdlib PTY wrapper supporting stdin, stdout, and resize signals via control pipe
    const pyHelper = `
import os, sys, pty, select, fcntl, termios, struct, json

shell = sys.argv[1]
cols = int(sys.argv[2])
rows = int(sys.argv[3])

pid, fd = pty.fork()
if pid == 0:
    os.environ["TERM"] = "xterm-256color"
    os.environ["COLORTERM"] = "truecolor"
    os.execvp(shell, [shell, "-i"])
else:
    winsize = struct.pack("HHHH", rows, cols, 0, 0)
    fcntl.ioctl(fd, termios.TIOCSWINSZ, winsize)
    stdin_fd = sys.stdin.fileno()
    stdout_fd = sys.stdout.fileno()
    buf = b""
    while True:
        rlist, _, _ = select.select([fd, stdin_fd], [], [])
        if fd in rlist:
            try:
                data = os.read(fd, 4096)
                if not data:
                    break
                os.write(stdout_fd, data)
            except OSError:
                break
        if stdin_fd in rlist:
            chunk = os.read(stdin_fd, 4096)
            if not chunk:
                break
            buf += chunk
            while b"\\n" in buf:
                line, buf = buf.split(b"\\n", 1)
                try:
                    msg = json.loads(line.decode("utf-8"))
                    if msg.get("type") == "input":
                        os.write(fd, msg["data"].encode("utf-8"))
                    elif msg.get("type") == "resize":
                        r = max(5, int(msg.get("rows", 24)))
                        c = max(20, int(msg.get("cols", 80)))
                        ws = struct.pack("HHHH", r, c, 0, 0)
                        fcntl.ioctl(fd, termios.TIOCSWINSZ, ws)
                except Exception:
                    pass
`;
    const child = spawn("python3", ["-u", "-c", pyHelper, shell, String(cols), String(rows)], {
      cwd: WORKSPACE_DIR,
      env: { ...process.env, TERM: "xterm-256color" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    return { child, isPtyWrapper: true };
  }

  const child = spawn(shell, ["-i"], {
    cwd: WORKSPACE_DIR,
    env: { ...process.env, TERM: "xterm-256color" },
    stdio: ["pipe", "pipe", "pipe"],
  });
  return { child, isPtyWrapper: false };
}

// ---------------------------------------------------------------------------
// HTTP & WebSocket Server
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  setCors(res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (urlObj.pathname === "/") {
    sendJson(res, 200, {
      service: "code0-remote-agent",
      status: "online",
      hint: "Connect from Code0 IDE using your Access Token.",
    });
    return;
  }

  if (!isAuthorized(req, urlObj)) {
    sendJson(res, 401, { error: "Unauthorized: invalid or missing Code0 Access Token" });
    return;
  }

  try {
    if (urlObj.pathname === "/api/health" && req.method === "GET") {
      sendJson(res, 200, {
        ok: true,
        hostname: os.hostname(),
        platform: os.platform(),
        release: os.release(),
        arch: os.arch(),
        cwd: WORKSPACE_DIR,
        shell: process.env.SHELL || "/bin/bash",
        nodeVersion: process.version,
        pty: HAS_PYTHON3,
        toolchains: detectToolchains(),
      });
      return;
    }

    if (urlObj.pathname === "/api/files" && req.method === "GET") {
      const snapshot = await snapshotWorkspace();
      sendJson(res, 200, snapshot);
      return;
    }

    if (urlObj.pathname === "/api/file" && req.method === "PUT") {
      const { path: relPath, content } = await readJsonBody(req);
      const target = safeResolve(relPath);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, String(content ?? ""), "utf-8");
      sendJson(res, 200, { ok: true, path: relPath });
      return;
    }

    if (urlObj.pathname === "/api/mkdir" && req.method === "POST") {
      const { path: relPath } = await readJsonBody(req);
      const target = safeResolve(relPath);
      await fs.mkdir(target, { recursive: true });
      sendJson(res, 200, { ok: true, path: relPath });
      return;
    }

    if (urlObj.pathname === "/api/rename" && req.method === "POST") {
      const { oldPath, newPath } = await readJsonBody(req);
      const src = safeResolve(oldPath);
      const dst = safeResolve(newPath);
      await fs.mkdir(path.dirname(dst), { recursive: true });
      await fs.rename(src, dst);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (urlObj.pathname === "/api/file" && req.method === "DELETE") {
      const relPath = urlObj.searchParams.get("path");
      if (!relPath) {
        sendJson(res, 400, { error: "Missing path parameter" });
        return;
      }
      const target = safeResolve(relPath);
      if (target === WORKSPACE_DIR) {
        sendJson(res, 400, { error: "Cannot delete workspace root" });
        return;
      }
      await fs.rm(target, { recursive: true, force: true });
      sendJson(res, 200, { ok: true });
      return;
    }

    sendJson(res, 404, { error: "Endpoint not found" });
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
  }
});

server.on("upgrade", (req, socket) => {
  const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (urlObj.pathname !== "/ws/terminal" || !isAuthorized(req, urlObj)) {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    socket.destroy();
    return;
  }

  const key = req.headers["sec-websocket-key"];
  if (!key) {
    socket.destroy();
    return;
  }

  const accept = crypto
    .createHash("sha1")
    .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");

  socket.write(
    [
      "HTTP/1.1 101 Switching Protocols",
      "Upgrade: websocket",
      "Connection: Upgrade",
      `Sec-WebSocket-Accept: ${accept}`,
      "\r\n",
    ].join("\r\n")
  );

  const cols = Number(urlObj.searchParams.get("cols") || "100");
  const rows = Number(urlObj.searchParams.get("rows") || "28");
  const { child, isPtyWrapper } = spawnLinuxPty(cols, rows);

  sendWsText(socket, {
    type: "ready",
    hostname: os.hostname(),
    cwd: WORKSPACE_DIR,
    pty: isPtyWrapper,
  });

  child.stdout.on("data", (chunk) => {
    sendWsText(socket, { type: "output", data: chunk.toString("utf-8") });
  });
  child.stderr.on("data", (chunk) => {
    sendWsText(socket, { type: "output", data: chunk.toString("utf-8") });
  });
  child.on("exit", (code) => {
    sendWsText(socket, {
      type: "output",
      data: `\r\n\x1b[33m[remote shell exited with code ${code ?? 0}]\x1b[0m\r\n`,
    });
  });

  let rxBuf = Buffer.alloc(0);

  socket.on("data", (chunk) => {
    rxBuf = Buffer.concat([rxBuf, chunk]);

    while (rxBuf.length >= 2) {
      const byte0 = rxBuf[0];
      const byte1 = rxBuf[1];
      const opcode = byte0 & 0x0f;
      const masked = (byte1 & 0x80) !== 0;
      let payloadLen = byte1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (rxBuf.length < 4) return;
        payloadLen = rxBuf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (rxBuf.length < 10) return;
        payloadLen = Number(rxBuf.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      const totalLen = offset + maskLen + payloadLen;
      if (rxBuf.length < totalLen) return;

      let payload = rxBuf.subarray(offset + maskLen, totalLen);
      if (masked) {
        const mask = rxBuf.subarray(offset, offset + 4);
        const unmasked = Buffer.alloc(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i & 3];
        }
        payload = unmasked;
      }
      rxBuf = rxBuf.subarray(totalLen);

      if (opcode === 0x8) {
        socket.end();
        return;
      }
      if (opcode === 0x9) {
        socket.write(encodeWsFrame(0xa, payload));
        continue;
      }
      if (opcode === 0x1) {
        try {
          const msg = JSON.parse(payload.toString("utf-8"));
          if (isPtyWrapper) {
            child.stdin.write(JSON.stringify(msg) + "\n");
          } else if (msg.type === "input" && typeof msg.data === "string") {
            child.stdin.write(msg.data);
          }
        } catch {
          // Ignore malformed frame
        }
      }
    }
  });

  const cleanup = () => {
    try {
      child.kill("SIGKILL");
    } catch {
      // Ignore
    }
  };
  socket.on("close", cleanup);
  socket.on("error", cleanup);
});

server.listen(PORT, HOST, () => {
  console.log("");
  console.log("  \x1b[1;36mCode0 Remote Linux Agent\x1b[0m");
  console.log("  ─────────────────────────────────────────────");
  console.log(`  Workspace : \x1b[32m${WORKSPACE_DIR}\x1b[0m`);
  console.log(`  Endpoint  : \x1b[36mhttp://${HOST}:${PORT}\x1b[0m`);
  console.log(`  Token     : \x1b[33m${TOKEN}\x1b[0m`);
  console.log(`  PTY Shell : ${HAS_PYTHON3 ? "\x1b[32mEnabled (python3 pty)\x1b[0m" : "\x1b[33mBasic bash\x1b[0m"}`);
  console.log("  ─────────────────────────────────────────────");
  console.log("  Connect from https://code.sumedhnavuda.com -> Remote Linux");
  console.log(`  SSH tunnel: ssh -L ${PORT}:127.0.0.1:${PORT} <user>@<your-server>`);
  console.log("");
});
