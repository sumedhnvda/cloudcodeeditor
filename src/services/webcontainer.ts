import { WebContainer, type FileSystemTree, type WebContainerProcess } from "@webcontainer/api";
import type { FileMap } from "../types";
import { getParentDir, normalizePath } from "../utils/fileUtils";

let containerInstance: WebContainer | null = null;
let bootPromise: Promise<WebContainer> | null = null;

export function isCrossOriginIsolated(): boolean {
  return typeof window !== "undefined" && Boolean(window.crossOriginIsolated);
}

export function getWebContainerInstance(): WebContainer | null {
  return containerInstance;
}

export async function bootWebContainer(): Promise<WebContainer> {
  if (containerInstance) return containerInstance;
  if (!isCrossOriginIsolated()) {
    throw new Error(
      "Cross-Origin Isolation is disabled. Serve this app with COOP (same-origin) and COEP (credentialless) headers in Chrome/Edge/Firefox."
    );
  }
  if (!bootPromise) {
    bootPromise = WebContainer.boot({
      coep: "credentialless",
      workdirName: "cloudcode",
      forwardPreviewErrors: true,
    })
      .then((wc) => {
        containerInstance = wc;
        return wc;
      })
      .catch((err) => {
        bootPromise = null;
        throw err;
      });
  }
  return bootPromise;
}

export function fileMapToTree(files: FileMap): FileSystemTree {
  const tree: FileSystemTree = {};

  for (const [rawPath, contents] of Object.entries(files)) {
    const clean = normalizePath(rawPath);
    if (!clean) continue;
    const parts = clean.split("/");
    let cursor = tree;

    for (let i = 0; i < parts.length; i++) {
      const segment = parts[i];
      const isLast = i === parts.length - 1;
      if (isLast) {
        cursor[segment] = {
          file: { contents },
        };
      } else {
        const existing = cursor[segment];
        if (!existing || !("directory" in existing)) {
          cursor[segment] = { directory: {} };
        }
        cursor = (cursor[segment] as { directory: FileSystemTree }).directory;
      }
    }
  }

  return tree;
}

export async function wipeAndMountWorkspace(
  wc: WebContainer,
  files: FileMap
): Promise<void> {
  try {
    const entries = await wc.fs.readdir(".");
    for (const entry of entries) {
      try {
        await wc.fs.rm(entry, { recursive: true, force: true });
      } catch {
        // Ignore entries that cannot be removed
      }
    }
  } catch {
    // Empty root
  }

  const tree = fileMapToTree(files);
  await wc.mount(tree);
}

export async function writeContainerFile(
  wc: WebContainer,
  rawPath: string,
  content: string
): Promise<void> {
  const clean = normalizePath(rawPath);
  const parent = getParentDir(clean);
  if (parent) {
    await wc.fs.mkdir(parent, { recursive: true });
  }
  await wc.fs.writeFile(clean, content);
}

export async function createContainerDir(
  wc: WebContainer,
  rawPath: string
): Promise<void> {
  const clean = normalizePath(rawPath);
  if (!clean) return;
  await wc.fs.mkdir(clean, { recursive: true });
}

export async function deleteContainerPath(
  wc: WebContainer,
  rawPath: string
): Promise<void> {
  const clean = normalizePath(rawPath);
  if (!clean) return;
  await wc.fs.rm(clean, { recursive: true, force: true });
}

export async function renameContainerPath(
  wc: WebContainer,
  oldRawPath: string,
  newRawPath: string
): Promise<void> {
  const oldPath = normalizePath(oldRawPath);
  const newPath = normalizePath(newRawPath);
  if (!oldPath || !newPath || oldPath === newPath) return;

  const parent = getParentDir(newPath);
  if (parent) {
    await wc.fs.mkdir(parent, { recursive: true });
  }
  await wc.fs.rename(oldPath, newPath);
}

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".cache",
  ".vite",
  "dist",
  "build",
  ".next",
]);

const MAX_READ_BYTES = 250_000;

export async function snapshotContainerFiles(
  wc: WebContainer
): Promise<{ files: FileMap; emptyDirs: string[] }> {
  const files: FileMap = {};
  const emptyDirs: string[] = [];

  async function walk(dir: string) {
    let entries;
    try {
      entries = await wc.fs.readdir(dir || ".", { withFileTypes: true });
    } catch {
      return;
    }

    if (entries.length === 0 && dir) {
      emptyDirs.push(dir);
      return;
    }

    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      if (entry.name === "package-lock.json") continue;
      const fullPath = dir ? `${dir}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        try {
          const text = await wc.fs.readFile(fullPath, "utf-8");
          if (text.length <= MAX_READ_BYTES && !text.includes("\u0000")) {
            files[fullPath] = text;
          }
        } catch {
          // Skip unreadable/binary files
        }
      }
    }
  }

  await walk("");
  return { files, emptyDirs };
}

export async function spawnInteractiveShell(
  wc: WebContainer,
  cols = 80,
  rows = 24
): Promise<WebContainerProcess> {
  return wc.spawn("jsh", {
    terminal: { cols, rows },
  });
}

export async function runShellCommand(
  wc: WebContainer,
  command: string,
  onData?: (chunk: string) => void
): Promise<{ exitCode: number; output: string }> {
  const proc = await wc.spawn("jsh", ["-c", command]);
  let output = "";

  proc.output.pipeTo(
    new WritableStream({
      write(chunk) {
        output += chunk;
        onData?.(chunk);
      },
    })
  );

  const exitCode = await proc.exit;
  return { exitCode, output };
}
