import { FileMap, FileNode } from "../types";

export function normalizePath(p: string): string {
  return p
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "")
    .replace(/\/+/g, "/");
}

export function buildFileTree(files: FileMap, emptyDirs: string[] = []): FileNode[] {
  const root: Record<string, FileNode> = {};

  const ensureDir = (dirPath: string): FileNode => {
    const parts = normalizePath(dirPath).split("/").filter(Boolean);
    let currentMap = root;
    let currentPath = "";
    let node!: FileNode;

    for (const part of parts) {
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      if (!currentMap[part]) {
        currentMap[part] = {
          name: part,
          path: currentPath,
          type: "directory",
          children: [],
        };
      }
      node = currentMap[part];
      const nextMap: Record<string, FileNode> = {};
      for (const child of node.children ?? []) {
        nextMap[child.name] = child;
      }
      // We attach via helper below instead for cleaner tree assembly
    }
    return node;
  };

  void ensureDir;

  // Build using an internal recursive map
  interface InternalNode {
    name: string;
    path: string;
    type: "file" | "directory";
    childrenMap: Map<string, InternalNode>;
  }

  const topMap = new Map<string, InternalNode>();

  const insertPath = (rawPath: string, type: "file" | "directory") => {
    const clean = normalizePath(rawPath);
    if (!clean) return;
    const parts = clean.split("/");
    let map = topMap;
    let acc = "";

    parts.forEach((part, idx) => {
      acc = acc ? `${acc}/${part}` : part;
      const isLast = idx === parts.length - 1;
      const nodeType = isLast ? type : "directory";
      let existing = map.get(part);
      if (!existing) {
        existing = {
          name: part,
          path: acc,
          type: nodeType,
          childrenMap: new Map(),
        };
        map.set(part, existing);
      } else if (!isLast && existing.type === "file") {
        existing.type = "directory";
      }
      map = existing.childrenMap;
    });
  };

  for (const dir of emptyDirs) {
    insertPath(dir, "directory");
  }
  for (const filePath of Object.keys(files)) {
    insertPath(filePath, "file");
  }

  const toNodes = (map: Map<string, InternalNode>): FileNode[] => {
    const items = Array.from(map.values()).map<FileNode>((n) => ({
      name: n.name,
      path: n.path,
      type: n.type,
      children: n.type === "directory" ? toNodes(n.childrenMap) : undefined,
    }));
    items.sort((a, b) => {
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    return items;
  };

  return toNodes(topMap);
}

export function getMonacoLanguage(filePath: string): string {
  const name = filePath.split("/").pop()?.toLowerCase() ?? "";
  if (name === "dockerfile") return "dockerfile";
  const ext = name.includes(".") ? name.split(".").pop() ?? "" : "";
  const map: Record<string, string> = {
    js: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    jsx: "javascript",
    ts: "typescript",
    tsx: "typescript",
    json: "json",
    html: "html",
    htm: "html",
    css: "css",
    scss: "scss",
    less: "less",
    md: "markdown",
    mdx: "markdown",
    py: "python",
    sh: "shell",
    bash: "shell",
    zsh: "shell",
    yml: "yaml",
    yaml: "yaml",
    xml: "xml",
    svg: "xml",
    sql: "sql",
    c: "c",
    h: "c",
    cpp: "cpp",
    cc: "cpp",
    go: "go",
    rs: "rust",
    java: "java",
    php: "php",
    rb: "ruby",
    lua: "lua",
    env: "ini",
    toml: "ini",
    txt: "plaintext",
  };
  return map[ext] ?? "plaintext";
}

export function getFileAccentColor(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "ts":
    case "tsx":
      return "text-sky-400";
    case "js":
    case "jsx":
    case "mjs":
      return "text-amber-400";
    case "json":
      return "text-yellow-300";
    case "html":
      return "text-orange-400";
    case "css":
    case "scss":
      return "text-indigo-400";
    case "md":
      return "text-slate-300";
    case "svg":
    case "png":
    case "jpg":
      return "text-emerald-400";
    case "py":
      return "text-yellow-400";
    case "sql":
      return "text-cyan-400";
    case "rb":
      return "text-rose-400";
    case "php":
      return "text-violet-400";
    case "lua":
      return "text-blue-400";
    case "sh":
      return "text-green-400";
    default:
      return "text-zinc-400";
  }
}

export function getParentDir(filePath: string): string {
  const parts = normalizePath(filePath).split("/");
  parts.pop();
  return parts.join("/");
}
