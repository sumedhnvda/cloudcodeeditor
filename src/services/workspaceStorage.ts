import type { FileMap, StarterTemplate } from "../types";

export interface SavedWorkspace {
  id: string;
  name: string;
  templateId: string;
  templateBadge: string;
  files: FileMap;
  emptyDirs: string[];
  openTabs: string[];
  activeFile: string | null;
  createdAt: number;
  updatedAt: number;
}

const DB_NAME = "code0_browser_storage";
const DB_VERSION = 1;
const STORE_NAME = "workspaces";
const LAST_WS_KEY = "code0_last_workspace_id";
const FALLBACK_LS_KEY = "code0_workspaces_fallback_v1";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallback(): SavedWorkspace[] {
  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedWorkspace[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallback(list: SavedWorkspace[]): void {
  try {
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(list));
  } catch {
    // Storage quota exceeded
  }
}

export async function listSavedWorkspaces(): Promise<SavedWorkspace[]> {
  const db = await openDb();
  if (!db) {
    return readFallback().sort((a, b) => b.updatedAt - a.updatedAt);
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as SavedWorkspace[]) ?? [];
        items.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(items);
      };
      req.onerror = () => resolve(readFallback());
    } catch {
      resolve(readFallback());
    }
  });
}

export async function getSavedWorkspace(
  id: string
): Promise<SavedWorkspace | null> {
  const db = await openDb();
  if (!db) {
    return readFallback().find((w) => w.id === id) ?? null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as SavedWorkspace) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveWorkspace(ws: SavedWorkspace): Promise<void> {
  const db = await openDb();
  if (!db) {
    const list = readFallback().filter((item) => item.id !== ws.id);
    list.unshift(ws);
    writeFallback(list);
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(ws);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteSavedWorkspace(id: string): Promise<void> {
  if (getLastWorkspaceId() === id) {
    setLastWorkspaceId(null);
  }
  const db = await openDb();
  if (!db) {
    writeFallback(readFallback().filter((item) => item.id !== id));
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function renameSavedWorkspace(
  id: string,
  newName: string
): Promise<void> {
  const existing = await getSavedWorkspace(id);
  if (!existing) return;
  await saveWorkspace({
    ...existing,
    name: newName.trim() || existing.name,
    updatedAt: Date.now(),
  });
}

export async function clearAllWorkspaces(): Promise<void> {
  setLastWorkspaceId(null);
  const db = await openDb();
  if (!db) {
    localStorage.removeItem(FALLBACK_LS_KEY);
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getLastWorkspaceId(): string | null {
  try {
    return localStorage.getItem(LAST_WS_KEY);
  } catch {
    return null;
  }
}

export function setLastWorkspaceId(id: string | null): void {
  try {
    if (id) localStorage.setItem(LAST_WS_KEY, id);
    else localStorage.removeItem(LAST_WS_KEY);
  } catch {
    // Ignore
  }
}

export function createWorkspaceFromTemplate(
  tpl: StarterTemplate,
  customName?: string
): SavedWorkspace {
  const now = Date.now();
  return {
    id: `ws-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: customName?.trim() || tpl.name,
    templateId: tpl.id,
    templateBadge: tpl.badge,
    files: { ...tpl.files },
    emptyDirs: [],
    openTabs: [tpl.defaultOpenFile],
    activeFile: tpl.defaultOpenFile,
    createdAt: now,
    updatedAt: now,
  };
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
