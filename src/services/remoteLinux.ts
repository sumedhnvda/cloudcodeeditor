import type { FileMap } from "../types";

export interface RemoteServerConfig {
  url: string;
  token: string;
}

export interface RemoteServerHealth {
  ok: boolean;
  hostname: string;
  platform: string;
  release: string;
  arch: string;
  cwd: string;
  shell: string;
  nodeVersion: string;
  pty: boolean;
  toolchains: string[];
}

const REMOTE_STORAGE_KEY = "code0_remote_linux_v1";

export function loadRemoteConfig(): RemoteServerConfig {
  try {
    const raw = localStorage.getItem(REMOTE_STORAGE_KEY);
    if (!raw) return { url: "http://127.0.0.1:8787", token: "" };
    const parsed = JSON.parse(raw) as Partial<RemoteServerConfig>;
    return {
      url: parsed.url || "http://127.0.0.1:8787",
      token: parsed.token || "",
    };
  } catch {
    return { url: "http://127.0.0.1:8787", token: "" };
  }
}

export function saveRemoteConfig(cfg: RemoteServerConfig): void {
  localStorage.setItem(REMOTE_STORAGE_KEY, JSON.stringify(cfg));
}

function cleanBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    "Content-Type": "application/json",
  };
}

export async function remoteCheckHealth(
  cfg: RemoteServerConfig
): Promise<RemoteServerHealth> {
  const res = await fetch(`${cleanBaseUrl(cfg.url)}/api/health`, {
    headers: authHeaders(cfg.token),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`Remote agent error (${res.status}): ${text}`);
  }
  return (await res.json()) as RemoteServerHealth;
}

export async function remoteFetchFiles(
  cfg: RemoteServerConfig
): Promise<{ files: FileMap; emptyDirs: string[] }> {
  const res = await fetch(`${cleanBaseUrl(cfg.url)}/api/files`, {
    headers: authHeaders(cfg.token),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch remote files (${res.status})`);
  }
  return (await res.json()) as { files: FileMap; emptyDirs: string[] };
}

export async function remoteWriteFile(
  cfg: RemoteServerConfig,
  path: string,
  content: string
): Promise<void> {
  const res = await fetch(`${cleanBaseUrl(cfg.url)}/api/file`, {
    method: "PUT",
    headers: authHeaders(cfg.token),
    body: JSON.stringify({ path, content }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`Failed to save ${path}: ${text}`);
  }
}

export async function remoteCreateDir(
  cfg: RemoteServerConfig,
  path: string
): Promise<void> {
  const res = await fetch(`${cleanBaseUrl(cfg.url)}/api/mkdir`, {
    method: "POST",
    headers: authHeaders(cfg.token),
    body: JSON.stringify({ path }),
  });
  if (!res.ok) throw new Error(`Failed to create folder ${path}`);
}

export async function remoteDeletePath(
  cfg: RemoteServerConfig,
  path: string
): Promise<void> {
  const res = await fetch(
    `${cleanBaseUrl(cfg.url)}/api/file?path=${encodeURIComponent(path)}`,
    {
      method: "DELETE",
      headers: authHeaders(cfg.token),
    }
  );
  if (!res.ok) throw new Error(`Failed to delete ${path}`);
}

export async function remoteRenamePath(
  cfg: RemoteServerConfig,
  oldPath: string,
  newPath: string
): Promise<void> {
  const res = await fetch(`${cleanBaseUrl(cfg.url)}/api/rename`, {
    method: "POST",
    headers: authHeaders(cfg.token),
    body: JSON.stringify({ oldPath, newPath }),
  });
  if (!res.ok) throw new Error(`Failed to rename ${oldPath}`);
}

export function buildRemoteTerminalWsUrl(
  cfg: RemoteServerConfig,
  cols: number,
  rows: number
): string {
  const base = cleanBaseUrl(cfg.url);
  const wsBase = base.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
  return `${wsBase}/ws/terminal?token=${encodeURIComponent(
    cfg.token.trim()
  )}&cols=${cols}&rows=${rows}`;
}
