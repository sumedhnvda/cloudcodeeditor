import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import { LuaFactory } from "wasmoon";
import type { FileMap } from "../types";
import { normalizePath } from "../utils/fileUtils";

export type WasmLanguage = "python" | "sql" | "lua" | "ruby" | "php";

export interface WasmRunResult {
  language: WasmLanguage;
  exitCode: number;
  elapsedMs: number;
  htmlOutput?: string;
}

export interface WasmRunCallbacks {
  onStdout: (text: string) => void;
  onStderr: (text: string) => void;
  onStatus?: (msg: string) => void;
}

export function detectWasmLanguage(filePath: string): WasmLanguage | null {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "py":
      return "python";
    case "sql":
      return "sql";
    case "lua":
      return "lua";
    case "rb":
      return "ruby";
    case "php":
      return "php";
    default:
      return null;
  }
}

export function getRunnableLabel(filePath: string | null): string | null {
  if (!filePath) return null;
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "py":
      return "Run Python";
    case "sql":
      return "Run SQL";
    case "lua":
      return "Run Lua";
    case "rb":
      return "Run Ruby";
    case "php":
      return "Run PHP";
    case "ts":
      return "Run TS";
    case "js":
    case "mjs":
    case "cjs":
      return "Run Node";
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// 1. Python 3.12 via Pyodide WASM (+ micropip session packages)
// ---------------------------------------------------------------------------
interface PyodideInstance {
  FS: {
    mkdirTree: (path: string) => void;
    writeFile: (path: string, data: string) => void;
    analyzePath: (path: string) => { exists: boolean };
  };
  loadPackage: (pkgs: string | string[]) => Promise<void>;
  runPythonAsync: (code: string) => Promise<unknown>;
  setStdout: (opts: { batched: (msg: string) => void }) => void;
  setStderr: (opts: { batched: (msg: string) => void }) => void;
}

let pyodidePromise: Promise<PyodideInstance> | null = null;
let micropipReady = false;

async function getPyodide(onStatus?: (msg: string) => void): Promise<PyodideInstance> {
  if (!pyodidePromise) {
    onStatus?.("Downloading Python 3.12 (Pyodide WASM) — cached after first run...");
    pyodidePromise = (async () => {
      const pyodideUrl = "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.mjs";
      const mod = (await import(/* @vite-ignore */ pyodideUrl)) as {
        loadPyodide: (opts: { indexURL: string }) => Promise<PyodideInstance>;
      };
      const py = await mod.loadPyodide({
        indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/",
      });
      py.FS.mkdirTree("/workspace");
      return py;
    })().catch((err) => {
      pyodidePromise = null;
      throw err;
    });
  }
  return pyodidePromise;
}

export async function installPythonPackage(
  pkgName: string,
  callbacks: WasmRunCallbacks
): Promise<void> {
  const py = await getPyodide(callbacks.onStatus);
  if (!micropipReady) {
    callbacks.onStatus?.("Loading micropip package manager...");
    await py.loadPackage("micropip");
    micropipReady = true;
  }
  const cleanPkgs = pkgName
    .split(/\s+/)
    .map((p) => p.trim())
    .filter((p) => p && !p.startsWith("-"));

  if (cleanPkgs.length === 0) return;

  callbacks.onStdout(`\x1b[36m[pip]\x1b[0m Installing ${cleanPkgs.join(", ")} in browser session...\r\n`);
  const listLiteral = JSON.stringify(cleanPkgs);
  await py.runPythonAsync(`
import micropip
await micropip.install(${listLiteral})
`);
  callbacks.onStdout(`\x1b[32m[pip]\x1b[0m Installed: ${cleanPkgs.join(", ")}\r\n`);
}

async function runPython(
  filePath: string,
  files: FileMap,
  callbacks: WasmRunCallbacks
): Promise<WasmRunResult> {
  const start = performance.now();
  const py = await getPyodide(callbacks.onStatus);

  // Sync workspace files into /workspace inside Pyodide Emscripten FS
  py.FS.mkdirTree("/workspace");
  for (const [rawPath, content] of Object.entries(files)) {
    const clean = normalizePath(rawPath);
    if (!clean) continue;
    const full = `/workspace/${clean}`;
    const dir = full.slice(0, full.lastIndexOf("/"));
    if (dir) py.FS.mkdirTree(dir);
    py.FS.writeFile(full, content);
  }

  // Optional magic header: `# pip: pkg1, pkg2`
  const source = files[filePath] ?? "";
  const pipMatch = source.match(/^#\s*pip:\s*(.+)$/m);
  if (pipMatch) {
    const pkgs = pipMatch[1]
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (pkgs.length > 0) {
      await installPythonPackage(pkgs.join(" "), callbacks);
    }
  }

  py.setStdout({
    batched: (msg: string) => callbacks.onStdout(`${msg}\r\n`),
  });
  py.setStderr({
    batched: (msg: string) => callbacks.onStderr(`\x1b[31m${msg}\x1b[0m\r\n`),
  });

  try {
    const targetPath = `/workspace/${normalizePath(filePath)}`;
    await py.runPythonAsync(`
import os, sys, runpy
os.chdir("/workspace")
if "/workspace" not in sys.path:
    sys.path.insert(0, "/workspace")
runpy.run_path(${JSON.stringify(targetPath)}, run_name="__main__")
`);
    return {
      language: "python",
      exitCode: 0,
      elapsedMs: performance.now() - start,
    };
  } catch (err) {
    callbacks.onStderr(
      `\x1b[31m${err instanceof Error ? err.message : String(err)}\x1b[0m\r\n`
    );
    return {
      language: "python",
      exitCode: 1,
      elapsedMs: performance.now() - start,
    };
  }
}

// ---------------------------------------------------------------------------
// 2. SQLite 3 via sql.js WASM (bundled locally at /wasm/sql-wasm.wasm)
// ---------------------------------------------------------------------------
let sqlJsPromise: Promise<SqlJsStatic> | null = null;
let sessionDb: Database | null = null;

async function getSqlDb(onStatus?: (msg: string) => void): Promise<Database> {
  if (!sqlJsPromise) {
    onStatus?.("Initializing SQLite 3 WASM...");
    sqlJsPromise = initSqlJs({
      locateFile: () => "/wasm/sql-wasm.wasm",
    });
  }
  const SQL = await sqlJsPromise;
  if (!sessionDb) {
    sessionDb = new SQL.Database();
  }
  return sessionDb;
}

export function resetSqlDatabase(): void {
  try {
    sessionDb?.close();
  } catch {
    // Ignore
  }
  sessionDb = null;
}

function formatAsciiTable(columns: string[], rows: unknown[][]): string {
  const strRows = rows.map((row) =>
    row.map((cell) => (cell === null || cell === undefined ? "NULL" : String(cell)))
  );
  const widths = columns.map((col, idx) =>
    Math.max(col.length, ...strRows.map((r) => r[idx]?.length ?? 0))
  );

  const line = (left: string, mid: string, right: string) =>
    left + widths.map((w) => "─".repeat(w + 2)).join(mid) + right;

  const formatRow = (vals: string[]) =>
    "│ " + vals.map((v, i) => v.padEnd(widths[i], " ")).join(" │ ") + " │";

  const out: string[] = [
    line("┌", "┬", "┐"),
    `\x1b[1;36m${formatRow(columns)}\x1b[0m`,
    line("├", "┼", "┤"),
    ...strRows.map(formatRow),
    line("└", "┴", "┘"),
  ];
  return out.join("\r\n") + "\r\n";
}

async function runSql(
  filePath: string,
  files: FileMap,
  callbacks: WasmRunCallbacks
): Promise<WasmRunResult> {
  const start = performance.now();
  try {
    const db = await getSqlDb(callbacks.onStatus);
    const query = files[filePath] ?? "";
    const results = db.exec(query);

    if (results.length === 0) {
      callbacks.onStdout(
        `\x1b[32m[sqlite]\x1b[0m Query executed successfully (no rows returned).\r\n`
      );
    } else {
      for (const res of results) {
        callbacks.onStdout(formatAsciiTable(res.columns, res.values));
        callbacks.onStdout(
          `\x1b[90m(${res.values.length} row${res.values.length === 1 ? "" : "s"})\x1b[0m\r\n`
        );
      }
    }

    return {
      language: "sql",
      exitCode: 0,
      elapsedMs: performance.now() - start,
    };
  } catch (err) {
    callbacks.onStderr(
      `\x1b[31m[sqlite error]\x1b[0m ${err instanceof Error ? err.message : String(err)}\r\n`
    );
    return {
      language: "sql",
      exitCode: 1,
      elapsedMs: performance.now() - start,
    };
  }
}

// ---------------------------------------------------------------------------
// 3. Lua 5.4 via wasmoon WASM (bundled locally at /wasm/lua-glue.wasm)
// ---------------------------------------------------------------------------
let luaFactoryPromise: Promise<LuaFactory> | null = null;

async function getLuaFactory(onStatus?: (msg: string) => void): Promise<LuaFactory> {
  if (!luaFactoryPromise) {
    onStatus?.("Initializing Lua 5.4 WASM...");
    luaFactoryPromise = Promise.resolve(new LuaFactory("/wasm/lua-glue.wasm"));
  }
  return luaFactoryPromise;
}

async function runLua(
  filePath: string,
  files: FileMap,
  callbacks: WasmRunCallbacks
): Promise<WasmRunResult> {
  const start = performance.now();
  const factory = await getLuaFactory(callbacks.onStatus);
  const lua = await factory.createEngine();

  try {
    lua.global.set("print", (...args: unknown[]) => {
      callbacks.onStdout(args.map((a) => String(a)).join("\t") + "\r\n");
    });

    const source = files[filePath] ?? "";
    await lua.doString(source);
    return {
      language: "lua",
      exitCode: 0,
      elapsedMs: performance.now() - start,
    };
  } catch (err) {
    callbacks.onStderr(
      `\x1b[31m[lua error]\x1b[0m ${err instanceof Error ? err.message : String(err)}\r\n`
    );
    return {
      language: "lua",
      exitCode: 1,
      elapsedMs: performance.now() - start,
    };
  } finally {
    lua.global.close();
  }
}

// ---------------------------------------------------------------------------
// 4. Ruby 3.3 via @ruby/wasm-wasi (lazy-fetched ruby+stdlib.wasm)
// ---------------------------------------------------------------------------
interface RubyVMHandle {
  eval: (code: string) => { toString: () => string };
}

let rubyVmPromise: Promise<RubyVMHandle> | null = null;

async function getRubyVM(onStatus?: (msg: string) => void): Promise<RubyVMHandle> {
  if (!rubyVmPromise) {
    onStatus?.("Downloading Ruby 3.3 WASM stdlib — cached after first run...");
    rubyVmPromise = (async () => {
      const [{ DefaultRubyVM }, wasmRes] = await Promise.all([
        import("@ruby/wasm-wasi/dist/browser"),
        fetch(
          "https://cdn.jsdelivr.net/npm/@ruby/3.3-wasm-wasi@2.7.1/dist/ruby+stdlib.wasm"
        ),
      ]);
      const wasmModule = await WebAssembly.compileStreaming(wasmRes);
      const { vm } = await DefaultRubyVM(wasmModule, { consolePrint: false });
      return vm as unknown as RubyVMHandle;
    })().catch((err) => {
      rubyVmPromise = null;
      throw err;
    });
  }
  return rubyVmPromise;
}

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function runRuby(
  filePath: string,
  files: FileMap,
  callbacks: WasmRunCallbacks
): Promise<WasmRunResult> {
  const start = performance.now();
  try {
    const vm = await getRubyVM(callbacks.onStatus);
    const source = files[filePath] ?? "";
    const b64Source = toBase64Utf8(source);
    const b64File = toBase64Utf8(filePath);
    const wrapped = `
require "stringio"
require "base64"
__orig_out, __orig_err = $stdout, $stderr
__out, __err = StringIO.new, StringIO.new
$stdout, $stderr = __out, __err
begin
  __code = Base64.decode64('${b64Source}').force_encoding("UTF-8")
  __file = Base64.decode64('${b64File}').force_encoding("UTF-8")
  eval(__code, TOPLEVEL_BINDING, __file)
rescue Exception => e
  __err.puts "#{e.class}: #{e.message}"
  __err.puts e.backtrace.first(6).join("\\n") if e.backtrace
ensure
  $stdout, $stderr = __orig_out, __orig_err
end
"__OUT__" + __out.string + "__ERR__" + __err.string
`;
    const raw = vm.eval(wrapped).toString();
    const errSplit = raw.split("__ERR__");
    const outPart = (errSplit[0] ?? "").replace(/^__OUT__/, "");
    const errPart = errSplit[1] ?? "";

    if (outPart) {
      callbacks.onStdout(outPart.replace(/\r?\n/g, "\r\n"));
      if (!outPart.endsWith("\n")) callbacks.onStdout("\r\n");
    }
    if (errPart) {
      callbacks.onStderr(`\x1b[31m${errPart.replace(/\r?\n/g, "\r\n")}\x1b[0m\r\n`);
      return {
        language: "ruby",
        exitCode: 1,
        elapsedMs: performance.now() - start,
      };
    }

    return {
      language: "ruby",
      exitCode: 0,
      elapsedMs: performance.now() - start,
    };
  } catch (err) {
    callbacks.onStderr(
      `\x1b[31m[ruby error]\x1b[0m ${err instanceof Error ? err.message : String(err)}\r\n`
    );
    return {
      language: "ruby",
      exitCode: 1,
      elapsedMs: performance.now() - start,
    };
  }
}

// ---------------------------------------------------------------------------
// 5. PHP 8 via php-wasm (PhpWeb.mjs)
// ---------------------------------------------------------------------------
interface PhpWebInstance {
  run: (code: string) => Promise<number>;
  addEventListener: (
    event: "output" | "error",
    cb: (ev: { detail: string[] }) => void
  ) => void;
  removeEventListener: (
    event: "output" | "error",
    cb: (ev: { detail: string[] }) => void
  ) => void;
}

let phpPromise: Promise<PhpWebInstance> | null = null;

async function getPhpRuntime(onStatus?: (msg: string) => void): Promise<PhpWebInstance> {
  if (!phpPromise) {
    onStatus?.("Downloading PHP 8 WASM runtime — cached after first run...");
    phpPromise = (async () => {
      const phpUrl = "https://cdn.jsdelivr.net/npm/php-wasm@0.0.9-alpha-22/PhpWeb.mjs";
      const mod = (await import(/* @vite-ignore */ phpUrl)) as {
        PhpWeb: new () => PhpWebInstance;
      };
      return new mod.PhpWeb();
    })().catch((err) => {
      phpPromise = null;
      throw err;
    });
  }
  return phpPromise;
}

async function runPhp(
  filePath: string,
  files: FileMap,
  callbacks: WasmRunCallbacks
): Promise<WasmRunResult> {
  const start = performance.now();
  try {
    const php = await getPhpRuntime(callbacks.onStatus);
    let capturedOut = "";

    const onOut = (ev: { detail: string[] }) => {
      const chunk = ev.detail.join("");
      capturedOut += chunk;
      callbacks.onStdout(chunk.replace(/\r?\n/g, "\r\n"));
    };
    const onErr = (ev: { detail: string[] }) => {
      const chunk = ev.detail.join("");
      callbacks.onStderr(`\x1b[31m${chunk.replace(/\r?\n/g, "\r\n")}\x1b[0m`);
    };

    php.addEventListener("output", onOut);
    php.addEventListener("error", onErr);

    let exitCode = 0;
    try {
      const source = files[filePath] ?? "";
      exitCode = await php.run(source);
      if (capturedOut && !capturedOut.endsWith("\n")) {
        callbacks.onStdout("\r\n");
      }
    } finally {
      php.removeEventListener("output", onOut);
      php.removeEventListener("error", onErr);
    }

    const looksLikeHtml =
      /<(!doctype|html|head|body|div|h1|h2|p|table|style)\b/i.test(capturedOut);

    return {
      language: "php",
      exitCode,
      elapsedMs: performance.now() - start,
      htmlOutput: looksLikeHtml ? capturedOut : undefined,
    };
  } catch (err) {
    callbacks.onStderr(
      `\x1b[31m[php error]\x1b[0m ${err instanceof Error ? err.message : String(err)}\r\n`
    );
    return {
      language: "php",
      exitCode: 1,
      elapsedMs: performance.now() - start,
    };
  }
}

// ---------------------------------------------------------------------------
// Unified entry point
// ---------------------------------------------------------------------------
export async function executeWasmFile(
  filePath: string,
  files: FileMap,
  callbacks: WasmRunCallbacks
): Promise<WasmRunResult> {
  const lang = detectWasmLanguage(filePath);
  if (!lang) {
    throw new Error(`Unsupported WASM runtime for file: ${filePath}`);
  }

  switch (lang) {
    case "python":
      return runPython(filePath, files, callbacks);
    case "sql":
      return runSql(filePath, files, callbacks);
    case "lua":
      return runLua(filePath, files, callbacks);
    case "ruby":
      return runRuby(filePath, files, callbacks);
    case "php":
      return runPhp(filePath, files, callbacks);
  }
}
