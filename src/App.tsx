import React, { useCallback, useEffect, useRef, useState } from "react";
import type { WebContainer } from "@webcontainer/api";
import { Toaster, toast } from "sonner";
import {
  Boxes,
  Code2,
  Cpu,
  Download,
  Globe,
  Home,
  KeyRound,
  Loader2,
  Moon,
  PanelLeft,
  Play,
  Server,
  Sparkles,
  Sun,
  Terminal as TerminalIcon,
} from "lucide-react";
import { STARTER_TEMPLATES } from "./templates/starterTemplates";
import type {
  AIAction,
  AIConfig,
  ChatMessage,
  EditorCursor,
  FileMap,
  RunningServer,
  SandboxStatus,
  StarterTemplate,
} from "./types";
import {
  bootWebContainer,
  createContainerDir,
  deleteContainerPath,
  isCrossOriginIsolated,
  renameContainerPath,
  snapshotContainerFiles,
  wipeAndMountWorkspace,
  writeContainerFile,
} from "./services/webcontainer";
import {
  detectWasmLanguage,
  executeWasmFile,
  getRunnableLabel,
  installPythonPackage,
  resetSqlDatabase,
} from "./services/wasmRuntimes";
import {
  loadRemoteConfig,
  remoteCreateDir,
  remoteDeletePath,
  remoteFetchFiles,
  remoteRenamePath,
  remoteWriteFile,
  saveRemoteConfig,
  type RemoteServerConfig,
  type RemoteServerHealth,
} from "./services/remoteLinux";
import {
  clearAllWorkspaces,
  createWorkspaceFromTemplate,
  deleteSavedWorkspace,
  getLastWorkspaceId,
  listSavedWorkspaces,
  renameSavedWorkspace,
  saveWorkspace,
  setLastWorkspaceId,
  type SavedWorkspace,
} from "./services/workspaceStorage";
import {
  buildSystemPrompt,
  isProviderConfigured,
  loadAIConfig,
  parseAIResponse,
  saveAIConfig,
  streamAICompletion,
} from "./services/aiProviders";
import { downloadWorkspaceAsZip } from "./services/zipExport";
import { getMonacoLanguage, normalizePath } from "./utils/fileUtils";
import { LandingPage } from "./components/LandingPage";
import { FileExplorer } from "./components/FileExplorer";
import { CodeEditor } from "./components/CodeEditor";
import { TerminalPanel, type TerminalHandle } from "./components/TerminalPanel";
import { PreviewPanel } from "./components/PreviewPanel";
import { AIChatPanel } from "./components/AIChatPanel";
import { AISettingsModal } from "./components/AISettingsModal";
import { QuickOpenModal } from "./components/QuickOpenModal";
import { TemplateModal } from "./components/TemplateModal";
import { RemoteServerModal } from "./components/RemoteServerModal";
import { ResizeHandle } from "./components/ResizeHandle";

const DEFAULT_TEMPLATE = STARTER_TEMPLATES[0];
const THEME_STORAGE_KEY = "code0_theme_v1";
const AUTOSAVE_STORAGE_KEY = "code0_autosave_v1";

function loadInitialTheme(): "dark" | "light" {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore
  }
  return "dark";
}

function loadInitialAutoSave(): boolean {
  try {
    const saved = localStorage.getItem(AUTOSAVE_STORAGE_KEY);
    if (saved === "false") return false;
  } catch {
    // Ignore
  }
  return true;
}

export function App() {
  // Top-level navigation: Landing Page first, then IDE
  const [view, setView] = useState<"landing" | "ide">("landing");

  // Browser-local workspace history (IndexedDB)
  const [recentWorkspaces, setRecentWorkspaces] = useState<SavedWorkspace[]>([]);
  const [lastWorkspaceId, setLastWsIdState] = useState<string | null>(() =>
    getLastWorkspaceId()
  );
  const [activeWorkspaceMeta, setActiveWorkspaceMeta] = useState<{
    id: string;
    name: string;
    createdAt: number;
  } | null>(null);

  // System theme & auto-save preferences
  const [theme, setTheme] = useState<"dark" | "light">(loadInitialTheme);
  const [autoSave, setAutoSave] = useState<boolean>(loadInitialAutoSave);

  // Workspace mode: in-browser sandbox OR user's remote Linux server
  const [workspaceMode, setWorkspaceMode] = useState<"browser" | "remote">("browser");
  const [remoteConfig, setRemoteConfig] = useState<RemoteServerConfig>(() =>
    loadRemoteConfig()
  );
  const [remoteHealth, setRemoteHealth] = useState<RemoteServerHealth | null>(null);

  // Workspace files & editor state
  const [template, setTemplate] = useState<StarterTemplate>(DEFAULT_TEMPLATE);
  const [files, setFiles] = useState<FileMap>(() => ({ ...DEFAULT_TEMPLATE.files }));
  const [emptyDirs, setEmptyDirs] = useState<string[]>([]);
  const [openTabs, setOpenTabs] = useState<string[]>([
    DEFAULT_TEMPLATE.defaultOpenFile,
  ]);
  const [activeFile, setActiveFile] = useState<string | null>(
    DEFAULT_TEMPLATE.defaultOpenFile
  );
  const [dirtyFiles, setDirtyFiles] = useState<Set<string>>(() => new Set());
  const [cursor, setCursor] = useState<EditorCursor>({ line: 1, column: 1 });
  const [isRunningFile, setIsRunningFile] = useState(false);

  // Browser sandbox state
  const [webcontainer, setWebcontainer] = useState<WebContainer | null>(null);
  const [sandboxStatus, setSandboxStatus] = useState<SandboxStatus>("idle");
  const [servers, setServers] = useState<RunningServer[]>([]);
  const [activePort, setActivePort] = useState<number | null>(null);
  const [customHtmlPreview, setCustomHtmlPreview] = useState<{
    title: string;
    html: string;
    nonce: number;
  } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  // Panel visibility & sizes
  const [showExplorer, setShowExplorer] = useState(true);
  const [showTerminal, setShowTerminal] = useState(true);
  const [showPreview, setShowPreview] = useState(true);
  const [showAI, setShowAI] = useState(true);

  const [explorerWidth, setExplorerWidth] = useState(212);
  const [terminalHeight, setTerminalHeight] = useState(200);
  const [previewWidth, setPreviewWidth] = useState(370);
  const [aiWidth, setAiWidth] = useState(295);

  // Modals
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickOpenVisible, setQuickOpenVisible] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [remoteModalOpen, setRemoteModalOpen] = useState(false);

  // AI state
  const [aiConfig, setAiConfig] = useState<AIConfig>(() => loadAIConfig());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draftPrompt, setDraftPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  const terminalRef = useRef<TerminalHandle>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const devProcessRef = useRef<{ kill: () => void } | null>(null);
  const wcListenersAttachedRef = useRef(false);

  const filesRef = useRef<FileMap>(files);
  filesRef.current = files;
  const emptyDirsRef = useRef<string[]>(emptyDirs);
  emptyDirsRef.current = emptyDirs;
  const openTabsRef = useRef<string[]>(openTabs);
  openTabsRef.current = openTabs;
  const activeFileRef = useRef<string | null>(activeFile);
  activeFileRef.current = activeFile;
  const autoSaveRef = useRef<boolean>(autoSave);
  autoSaveRef.current = autoSave;
  const workspaceModeRef = useRef(workspaceMode);
  workspaceModeRef.current = workspaceMode;
  const remoteConfigRef = useRef(remoteConfig);
  remoteConfigRef.current = remoteConfig;
  const activeWsMetaRef = useRef(activeWorkspaceMeta);
  activeWsMetaRef.current = activeWorkspaceMeta;
  const templateRef = useRef(template);
  templateRef.current = template;

  const autoSaveTimersRef = useRef<Map<string, number>>(new Map());
  const idbSaveTimerRef = useRef<number | null>(null);

  // Load saved workspaces from browser IndexedDB on mount
  const refreshRecentWorkspaces = useCallback(async () => {
    const list = await listSavedWorkspaces();
    setRecentWorkspaces(list);
    setLastWsIdState(getLastWorkspaceId());
  }, []);

  useEffect(() => {
    void refreshRecentWorkspaces();
  }, [refreshRecentWorkspaces]);

  // Flush current browser workspace into IndexedDB
  const persistCurrentWorkspaceToBrowser = useCallback(async () => {
    if (workspaceModeRef.current !== "browser") return;
    const meta = activeWsMetaRef.current;
    if (!meta) return;
    const ws: SavedWorkspace = {
      id: meta.id,
      name: meta.name,
      templateId: templateRef.current.id,
      templateBadge: templateRef.current.badge,
      files: { ...filesRef.current },
      emptyDirs: [...emptyDirsRef.current],
      openTabs: [...openTabsRef.current],
      activeFile: activeFileRef.current,
      createdAt: meta.createdAt,
      updatedAt: Date.now(),
    };
    await saveWorkspace(ws);
    setLastWorkspaceId(ws.id);
    setLastWsIdState(ws.id);
    await refreshRecentWorkspaces();
  }, [refreshRecentWorkspaces]);

  // Auto-persist workspace snapshot to IndexedDB whenever files/tabs change in IDE
  useEffect(() => {
    if (view !== "ide" || workspaceMode !== "browser" || !activeWorkspaceMeta) {
      return;
    }
    if (idbSaveTimerRef.current) window.clearTimeout(idbSaveTimerRef.current);
    idbSaveTimerRef.current = window.setTimeout(() => {
      void persistCurrentWorkspaceToBrowser();
    }, 650);
    return () => {
      if (idbSaveTimerRef.current) window.clearTimeout(idbSaveTimerRef.current);
    };
  }, [
    view,
    workspaceMode,
    activeWorkspaceMeta,
    files,
    emptyDirs,
    openTabs,
    activeFile,
    persistCurrentWorkspaceToBrowser,
  ]);

  // Sync full-system Dark / Light theme on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("dark", "light");
    root.classList.add(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  const handleToggleAutoSave = useCallback(() => {
    setAutoSave((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTOSAVE_STORAGE_KEY, String(next));
      } catch {
        // Ignore
      }
      toast.info(next ? "Auto-Save enabled" : "Auto-Save paused (use Ctrl/⌘S)", {
        duration: 1600,
      });
      return next;
    });
  }, []);

  // Helper: launch background dev server for instant-boot templates
  const startBackgroundDevServer = useCallback(
    async (wc: WebContainer, tpl: StarterTemplate) => {
      try {
        devProcessRef.current?.kill();
      } catch {
        // Ignore
      }
      devProcessRef.current = null;

      if (!tpl.startCommand) return;

      if (tpl.installRequired) {
        terminalRef.current?.writeNotice(
          `Installing dependencies for "${tpl.name}" inside browser sandbox...`
        );
        setTimeout(() => {
          terminalRef.current?.runCommand(tpl.startCommand!);
        }, 450);
        return;
      }

      try {
        const proc = await wc.spawn("jsh", ["-c", tpl.startCommand]);
        devProcessRef.current = proc;
        proc.output.pipeTo(
          new WritableStream({
            write(chunk) {
              if (chunk.trim()) {
                terminalRef.current?.writeRaw(`${chunk.trimEnd()}\r\n`);
              }
            },
          })
        );
      } catch (err) {
        terminalRef.current?.writeNotice(
          `Failed to start dev server: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    },
    []
  );

  // Ensure WebContainer is booted (lazy boot on first IDE entry) and mount workspace files
  const mountFilesIntoWebContainer = useCallback(
    async (wsFiles: FileMap, tpl: StarterTemplate) => {
      if (!isCrossOriginIsolated()) {
        setSandboxStatus("unsupported");
        return;
      }

      try {
        let wc = webcontainer;
        if (!wc) {
          setSandboxStatus("booting");
          wc = await bootWebContainer();
          setWebcontainer(wc);
        }

        if (!wcListenersAttachedRef.current) {
          wcListenersAttachedRef.current = true;

          wc.on("server-ready", (port, url) => {
            setServers((prev) => {
              const filtered = prev.filter((s) => s.port !== port);
              return [...filtered, { port, url }];
            });
            setActivePort((curr) => curr ?? port);
            setReloadNonce((n) => n + 1);
          });

          wc.on("port", (port, type, url) => {
            if (type === "open") {
              setServers((prev) => {
                const filtered = prev.filter((s) => s.port !== port);
                return [...filtered, { port, url }];
              });
              setActivePort((curr) => curr ?? port);
            } else {
              setServers((prev) => prev.filter((s) => s.port !== port));
              setActivePort((curr) => (curr === port ? null : curr));
            }
          });

          wc.on("preview-message", (msg) => {
            if (
              msg.type === "PREVIEW_UNCAUGHT_EXCEPTION" ||
              msg.type === "PREVIEW_UNHANDLED_REJECTION" ||
              msg.type === "PREVIEW_CONSOLE_ERROR"
            ) {
              const detail =
                "message" in msg && typeof msg.message === "string"
                  ? msg.message
                  : "Runtime error detected in preview";
              setPreviewError(detail);
            }
          });
        }

        setSandboxStatus("mounting");
        try {
          devProcessRef.current?.kill();
        } catch {
          // Ignore
        }
        setServers([]);
        setActivePort(null);
        await wipeAndMountWorkspace(wc, wsFiles);
        setSandboxStatus("ready");
        terminalRef.current?.clear();
        terminalRef.current?.restartShell();
        await startBackgroundDevServer(wc, tpl);
      } catch (err) {
        setSandboxStatus("error");
        toast.error("Failed to boot browser sandbox", {
          description: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [webcontainer, startBackgroundDevServer]
  );

  // Open an existing saved workspace from Landing Page
  const handleOpenSavedWorkspace = useCallback(
    async (ws: SavedWorkspace) => {
      const matchedTpl =
        STARTER_TEMPLATES.find((t) => t.id === ws.templateId) ??
        DEFAULT_TEMPLATE;

      setWorkspaceMode("browser");
      setRemoteHealth(null);
      setTemplate(matchedTpl);
      setActiveWorkspaceMeta({
        id: ws.id,
        name: ws.name,
        createdAt: ws.createdAt,
      });
      setFiles({ ...ws.files });
      setEmptyDirs([...(ws.emptyDirs ?? [])]);
      const validTabs = (ws.openTabs ?? []).filter(
        (p) => ws.files[p] !== undefined
      );
      const fallbackFile = Object.keys(ws.files).sort()[0] ?? null;
      const nextActive =
        ws.activeFile && ws.files[ws.activeFile] !== undefined
          ? ws.activeFile
          : validTabs[0] ?? fallbackFile;
      setOpenTabs(
        validTabs.length > 0 ? validTabs : nextActive ? [nextActive] : []
      );
      setActiveFile(nextActive);
      setDirtyFiles(new Set());
      setCustomHtmlPreview(null);
      setPreviewError(null);
      resetSqlDatabase();
      setLastWorkspaceId(ws.id);
      setLastWsIdState(ws.id);
      setView("ide");

      await mountFilesIntoWebContainer(ws.files, matchedTpl);
    },
    [mountFilesIntoWebContainer]
  );

  // Create a fresh workspace from a template (from Landing Page or Template Modal)
  const handleCreateFromTemplate = useCallback(
    async (tpl: StarterTemplate) => {
      const ws = createWorkspaceFromTemplate(tpl);
      await saveWorkspace(ws);
      setLastWorkspaceId(ws.id);
      setLastWsIdState(ws.id);
      await refreshRecentWorkspaces();
      await handleOpenSavedWorkspace(ws);
      toast.success(`Created "${ws.name}"`);
    },
    [handleOpenSavedWorkspace, refreshRecentWorkspaces]
  );

  // Return to Landing Page (flushing current browser workspace to IndexedDB first)
  const handleGoHome = useCallback(async () => {
    await persistCurrentWorkspaceToBrowser();
    setView("landing");
  }, [persistCurrentWorkspaceToBrowser]);

  // Global keyboard shortcuts (when inside IDE)
  useEffect(() => {
    if (view !== "ide") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      if (e.key.toLowerCase() === "p") {
        e.preventDefault();
        setQuickOpenVisible((v) => !v);
      } else if (e.key.toLowerCase() === "b") {
        e.preventDefault();
        setShowExplorer((v) => !v);
      } else if (e.key.toLowerCase() === "j") {
        e.preventDefault();
        setShowTerminal((v) => !v);
      } else if (e.key.toLowerCase() === "l") {
        e.preventDefault();
        setShowAI((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view]);

  // File operations
  const openFile = useCallback((rawPath: string) => {
    const path = normalizePath(rawPath);
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    setActiveFile(path);
  }, []);

  const persistFile = useCallback(
    async (path: string, content: string, showToast = false) => {
      try {
        if (workspaceModeRef.current === "remote") {
          await remoteWriteFile(remoteConfigRef.current, path, content);
        } else if (webcontainer) {
          await writeContainerFile(webcontainer, path, content);
        }
      } catch (err) {
        toast.error(`Failed to save ${path}`, {
          description: err instanceof Error ? err.message : String(err),
        });
        return;
      }

      setDirtyFiles((prev) => {
        if (!prev.has(path)) return prev;
        const next = new Set(prev);
        next.delete(path);
        return next;
      });

      if (
        workspaceModeRef.current === "browser" &&
        (path.startsWith("public/") ||
          path.endsWith(".html") ||
          path.endsWith(".css"))
      ) {
        setReloadNonce((n) => n + 1);
      }

      if (showToast) {
        toast.success(
          workspaceModeRef.current === "remote"
            ? `Saved ${path} to Linux server`
            : `Saved ${path}`,
          { duration: 1500 }
        );
      }
    },
    [webcontainer]
  );

  const handleEditorChange = useCallback(
    (path: string, value: string) => {
      setFiles((prev) => ({ ...prev, [path]: value }));
      setDirtyFiles((prev) => new Set(prev).add(path));

      const existingTimer = autoSaveTimersRef.current.get(path);
      if (existingTimer) window.clearTimeout(existingTimer);

      if (autoSaveRef.current) {
        const timer = window.setTimeout(() => {
          void persistFile(path, value, false);
          autoSaveTimersRef.current.delete(path);
        }, 600);
        autoSaveTimersRef.current.set(path, timer);
      }
    },
    [persistFile]
  );

  const handleSaveFile = useCallback(
    (path: string) => {
      const existingTimer = autoSaveTimersRef.current.get(path);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        autoSaveTimersRef.current.delete(path);
      }
      const content = filesRef.current[path] ?? "";
      void persistFile(path, content, true);
      void persistCurrentWorkspaceToBrowser();
    },
    [persistFile, persistCurrentWorkspaceToBrowser]
  );

  const handleCloseTab = useCallback(
    (path: string) => {
      setOpenTabs((prev) => {
        const next = prev.filter((p) => p !== path);
        if (activeFile === path) {
          setActiveFile(next.length > 0 ? next[next.length - 1] : null);
        }
        return next;
      });
    },
    [activeFile]
  );

  const handleCreateFile = useCallback(
    async (rawPath: string) => {
      const path = normalizePath(rawPath);
      if (!path) return;
      if (filesRef.current[path] !== undefined) {
        openFile(path);
        return;
      }
      setFiles((prev) => ({ ...prev, [path]: "" }));
      openFile(path);
      if (workspaceModeRef.current === "remote") {
        await remoteWriteFile(remoteConfigRef.current, path, "");
      } else if (webcontainer) {
        await writeContainerFile(webcontainer, path, "");
      }
      toast.success(`Created ${path}`, { duration: 1500 });
    },
    [openFile, webcontainer]
  );

  const handleCreateFolder = useCallback(
    async (rawPath: string) => {
      const path = normalizePath(rawPath);
      if (!path) return;
      setEmptyDirs((prev) => (prev.includes(path) ? prev : [...prev, path]));
      if (workspaceModeRef.current === "remote") {
        await remoteCreateDir(remoteConfigRef.current, path);
      } else if (webcontainer) {
        await createContainerDir(webcontainer, path);
      }
      toast.success(`Created folder ${path}`, { duration: 1500 });
    },
    [webcontainer]
  );

  const handleDeletePath = useCallback(
    async (rawPath: string) => {
      const path = normalizePath(rawPath);
      const prefix = `${path}/`;

      setFiles((prev) => {
        const next: FileMap = {};
        for (const [k, v] of Object.entries(prev)) {
          if (k !== path && !k.startsWith(prefix)) next[k] = v;
        }
        return next;
      });
      setEmptyDirs((prev) =>
        prev.filter((d) => d !== path && !d.startsWith(prefix))
      );
      setOpenTabs((prev) => {
        const next = prev.filter((t) => t !== path && !t.startsWith(prefix));
        if (activeFile && (activeFile === path || activeFile.startsWith(prefix))) {
          setActiveFile(next[next.length - 1] ?? null);
        }
        return next;
      });

      if (workspaceModeRef.current === "remote") {
        await remoteDeletePath(remoteConfigRef.current, path);
      } else if (webcontainer) {
        await deleteContainerPath(webcontainer, path);
      }
      toast.success(`Deleted ${path}`, { duration: 1500 });
    },
    [activeFile, webcontainer]
  );

  const handleRenamePath = useCallback(
    async (oldRaw: string, newRaw: string) => {
      const oldPath = normalizePath(oldRaw);
      const newPath = normalizePath(newRaw);
      if (!oldPath || !newPath || oldPath === newPath) return;

      const prefix = `${oldPath}/`;
      setFiles((prev) => {
        const next: FileMap = {};
        for (const [k, v] of Object.entries(prev)) {
          if (k === oldPath) next[newPath] = v;
          else if (k.startsWith(prefix))
            next[`${newPath}/${k.slice(prefix.length)}`] = v;
          else next[k] = v;
        }
        return next;
      });
      setOpenTabs((prev) =>
        prev.map((t) =>
          t === oldPath
            ? newPath
            : t.startsWith(prefix)
            ? `${newPath}/${t.slice(prefix.length)}`
            : t
        )
      );
      if (activeFile === oldPath) setActiveFile(newPath);
      else if (activeFile?.startsWith(prefix)) {
        setActiveFile(`${newPath}/${activeFile.slice(prefix.length)}`);
      }

      try {
        if (workspaceModeRef.current === "remote") {
          await remoteRenamePath(remoteConfigRef.current, oldPath, newPath);
        } else if (webcontainer) {
          await renameContainerPath(webcontainer, oldPath, newPath);
        }
      } catch (err) {
        toast.error("Rename failed", {
          description: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [activeFile, webcontainer]
  );

  const handleUploadFiles = useCallback(
    async (uploaded: FileMap) => {
      setFiles((prev) => ({ ...prev, ...uploaded }));
      const paths = Object.keys(uploaded);
      for (const [p, content] of Object.entries(uploaded)) {
        if (workspaceModeRef.current === "remote") {
          await remoteWriteFile(remoteConfigRef.current, p, content);
        } else if (webcontainer) {
          await writeContainerFile(webcontainer, p, content);
        }
      }
      if (paths[0]) openFile(paths[0]);
      toast.success(`Uploaded ${paths.length} file(s)`);
    },
    [openFile, webcontainer]
  );

  const handleSyncWorkspace = useCallback(async () => {
    setIsSyncing(true);
    try {
      if (workspaceModeRef.current === "remote") {
        const snapshot = await remoteFetchFiles(remoteConfigRef.current);
        setFiles(snapshot.files);
        setEmptyDirs(snapshot.emptyDirs);
        toast.success("Synced files from Linux server", { duration: 1500 });
      } else if (webcontainer) {
        const snapshot = await snapshotContainerFiles(webcontainer);
        setFiles(snapshot.files);
        setEmptyDirs(snapshot.emptyDirs);
        toast.success("Synced workspace from WebContainer", { duration: 1500 });
      }
    } catch (err) {
      toast.error("Sync failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsSyncing(false);
    }
  }, [webcontainer]);

  // Smart Multi-Language Runner
  const handleRunActiveFile = useCallback(
    async (filePath: string) => {
      setShowTerminal(true);
      const currentContent = filesRef.current[filePath] ?? "";
      await persistFile(filePath, currentContent, false);

      if (workspaceModeRef.current === "remote") {
        const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
        const q = JSON.stringify(filePath);
        const cmdMap: Record<string, string> = {
          py: `python3 ${q}`,
          js: `node ${q}`,
          mjs: `node ${q}`,
          cjs: `node ${q}`,
          ts: `node ${q}`,
          rb: `ruby ${q}`,
          php: `php ${q}`,
          lua: `lua ${q}`,
          sh: `bash ${q}`,
          go: `go run ${q}`,
          c: `gcc ${q} -o /tmp/code0_out && /tmp/code0_out`,
          cpp: `g++ ${q} -o /tmp/code0_out && /tmp/code0_out`,
          rs: `rustc ${q} -o /tmp/code0_out && /tmp/code0_out`,
        };
        const cmd = cmdMap[ext];
        if (cmd) {
          terminalRef.current?.runCommand(cmd);
        } else {
          toast.info(`Run ${filePath} directly in the Linux SSH terminal`);
        }
        return;
      }

      const wasmLang = detectWasmLanguage(filePath);
      if (wasmLang) {
        setIsRunningFile(true);
        terminalRef.current?.writeRaw(
          `\r\n\x1b[1;35m▸ Running ${filePath} (${wasmLang.toUpperCase()} WASM)\x1b[0m\r\n`
        );
        try {
          const result = await executeWasmFile(filePath, filesRef.current, {
            onStatus: (msg) => terminalRef.current?.writeNotice(msg),
            onStdout: (text) => terminalRef.current?.writeRaw(text),
            onStderr: (text) => terminalRef.current?.writeRaw(text),
          });
          terminalRef.current?.writeRaw(
            `\x1b[90m✓ Finished (${result.language}) in ${result.elapsedMs.toFixed(
              0
            )}ms — exit ${result.exitCode}\x1b[0m\r\n`
          );
          if (result.htmlOutput) {
            setCustomHtmlPreview({
              title: `PHP — ${filePath}`,
              html: result.htmlOutput,
              nonce: Date.now(),
            });
            setShowPreview(true);
            setReloadNonce((n) => n + 1);
          }
        } catch (err) {
          terminalRef.current?.writeRaw(
            `\x1b[31m[error]\x1b[0m ${err instanceof Error ? err.message : String(err)}\r\n`
          );
        } finally {
          setIsRunningFile(false);
        }
        return;
      }

      if (webcontainer) {
        terminalRef.current?.runCommand(`node ${JSON.stringify(filePath)}`);
      } else {
        toast.warning("WebContainer is still booting");
      }
    },
    [persistFile, webcontainer]
  );

  // Connect to Remote Linux Server
  const handleConnectRemote = useCallback(
    async (cfg: RemoteServerConfig, health: RemoteServerHealth) => {
      saveRemoteConfig(cfg);
      setRemoteConfig(cfg);
      setRemoteHealth(health);
      setWorkspaceMode("remote");
      setCustomHtmlPreview(null);
      setServers([]);
      setActivePort(null);
      setDirtyFiles(new Set());
      setView("ide");

      try {
        const snapshot = await remoteFetchFiles(cfg);
        setFiles(snapshot.files);
        setEmptyDirs(snapshot.emptyDirs);
        const firstFile = Object.keys(snapshot.files).sort()[0] ?? null;
        setOpenTabs(firstFile ? [firstFile] : []);
        setActiveFile(firstFile);
        setShowTerminal(true);
        toast.success(`Connected to ${health.hostname}`, {
          description: `${Object.keys(snapshot.files).length} files loaded from ${health.cwd}`,
        });
      } catch (err) {
        toast.error("Connected, but failed to load files", {
          description: err instanceof Error ? err.message : String(err),
        });
      }
    },
    []
  );

  const handleDisconnectRemote = useCallback(() => {
    setWorkspaceMode("browser");
    setRemoteHealth(null);
    setView("landing");
    toast.info("Disconnected from remote Linux server");
  }, []);

  // Apply AI actions
  const applySingleAction = useCallback(
    async (messageId: string, action: AIAction) => {
      if (action.type === "write_file") {
        setFiles((prev) => ({ ...prev, [action.path]: action.content }));
        openFile(action.path);
        await persistFile(action.path, action.content, false);
        setReloadNonce((n) => n + 1);
        toast.success(`Updated ${action.path}`, { duration: 1600 });
      } else if (action.type === "delete_file") {
        await handleDeletePath(action.path);
      } else if (action.type === "run_command") {
        setShowTerminal(true);
        const pipMatch = action.command.match(/^pip3?\s+install\s+(.+)$/i);
        if (workspaceModeRef.current === "browser" && pipMatch) {
          toast.info(`Installing Python package(s): ${pipMatch[1]}`);
          try {
            await installPythonPackage(pipMatch[1], {
              onStatus: (m) => terminalRef.current?.writeNotice(m),
              onStdout: (t) => terminalRef.current?.writeRaw(t),
              onStderr: (t) => terminalRef.current?.writeRaw(t),
            });
          } catch (err) {
            terminalRef.current?.writeRaw(
              `\x1b[31m[pip error]\x1b[0m ${err instanceof Error ? err.message : String(err)}\r\n`
            );
          }
        } else {
          terminalRef.current?.runCommand(action.command);
          toast.info(`Running: ${action.command}`, { duration: 2000 });
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id !== messageId
            ? m
            : {
                ...m,
                actions: m.actions?.map((a) =>
                  a.id !== action.id
                    ? a
                    : a.type === "run_command"
                    ? { ...a, executed: true }
                    : { ...a, applied: true }
                ),
              }
        )
      );
    },
    [handleDeletePath, openFile, persistFile]
  );

  const applyAllActionsForMessage = useCallback(
    async (messageId: string) => {
      const target = messages.find((m) => m.id === messageId);
      if (!target?.actions) return;
      for (const act of target.actions) {
        if (act.type === "write_file" || act.type === "delete_file") {
          if (!act.applied) {
            await applySingleAction(messageId, act);
          }
        }
      }
    },
    [messages, applySingleAction]
  );

  // Send AI message
  const handleSendMessage = useCallback(
    async (prompt: string) => {
      if (!isProviderConfigured(aiConfig)) {
        setSettingsOpen(true);
        toast.info("Add an AI API key first to start chatting");
        return;
      }

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: prompt,
        timestamp: Date.now(),
      };
      const assistantId = `a-${Date.now() + 1}`;
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
        isStreaming: true,
        actions: [],
      };

      const historyForApi = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
      setDraftPrompt("");
      setIsGenerating(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const recentTerminal = terminalRef.current?.getRecentOutput() ?? "";
        const runtimeContext =
          workspaceMode === "remote" && remoteHealth
            ? `Remote Linux Server (${remoteHealth.hostname}, ${remoteHealth.platform}/${remoteHealth.arch}, cwd: ${remoteHealth.cwd}, toolchains: ${remoteHealth.toolchains.join(", ")})`
            : "Isolated Browser Sandbox (WebContainer Node.js v24 + Python 3.12 Pyodide + SQLite 3 + Ruby 3.3 + PHP 8 + Lua 5.4 WASM)";

        const systemPrompt = buildSystemPrompt(
          aiConfig.mode,
          filesRef.current,
          activeFile,
          aiConfig.includeProjectContext,
          recentTerminal,
          runtimeContext
        );

        const rawFinal = await streamAICompletion({
          config: aiConfig,
          systemPrompt,
          history: historyForApi,
          signal: controller.signal,
          onToken: (partialRaw) => {
            const parsed = parseAIResponse(partialRaw);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: parsed.cleanText,
                      actions: parsed.actions,
                    }
                  : m
              )
            );
          },
        });

        const finalParsed = parseAIResponse(rawFinal);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: finalParsed.cleanText,
                  actions: finalParsed.actions,
                  isStreaming: false,
                }
              : m
          )
        );

        if (
          aiConfig.mode === "agent" &&
          aiConfig.autoApply &&
          finalParsed.actions.length > 0
        ) {
          for (const action of finalParsed.actions) {
            if (action.type === "write_file" || action.type === "delete_file") {
              await applySingleAction(assistantId, action);
            }
          }
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, isStreaming: false } : m
            )
          );
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    isStreaming: false,
                    error:
                      err instanceof Error
                        ? err.message
                        : "Failed to reach AI provider",
                  }
                : m
            )
          );
        }
      } finally {
        setIsGenerating(false);
        abortControllerRef.current = null;
      }
    },
    [aiConfig, messages, activeFile, workspaceMode, remoteHealth, applySingleAction]
  );

  const handleStopGeneration = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleSaveAIConfig = useCallback((next: AIConfig) => {
    setAiConfig(next);
    saveAIConfig(next);
    toast.success("AI settings saved locally in browser");
  }, []);

  const handleAskAIWithFile = useCallback(
    (path: string, selectedText?: string) => {
      setShowAI(true);
      if (selectedText) {
        setDraftPrompt(
          `Explain or improve this snippet from \`${path}\`:\n\`\`\`\n${selectedText}\n\`\`\``
        );
      } else {
        setDraftPrompt(`Review \`${path}\` and suggest improvements.`);
      }
    },
    []
  );

  const handleFixErrorWithAI = useCallback((errorText: string) => {
    setShowAI(true);
    setDraftPrompt(
      `Fix this runtime error from my preview:\n\`\`\`\n${errorText}\n\`\`\``
    );
  }, []);

  const handleDebugTerminalWithAI = useCallback((recentOutput: string) => {
    setShowAI(true);
    const tail = recentOutput.trim().slice(-1200);
    setDraftPrompt(
      tail
        ? `Help me debug this terminal output:\n\`\`\`\n${tail}\n\`\`\``
        : "Check my project setup and tell me how to run it."
    );
  }, []);

  const aiConfigured = isProviderConfigured(aiConfig);
  const topRunLabel = activeFile ? getRunnableLabel(activeFile) : null;

  return (
    <>
      <Toaster
        theme={theme}
        position="bottom-right"
        toastOptions={{
          style:
            theme === "dark"
              ? {
                  background: "#151924",
                  border: "1px solid rgba(255,255,255,0.09)",
                  color: "#e2e8f0",
                }
              : {
                  background: "#ffffff",
                  border: "1px solid rgba(15,23,42,0.12)",
                  color: "#0f172a",
                },
        }}
      />

      {view === "landing" ? (
        <LandingPage
          recentWorkspaces={recentWorkspaces}
          lastWorkspaceId={lastWorkspaceId}
          theme={theme}
          aiConfigured={aiConfigured}
          onToggleTheme={() =>
            setTheme((t) => (t === "dark" ? "light" : "dark"))
          }
          onOpenWorkspace={(ws) => void handleOpenSavedWorkspace(ws)}
          onCreateFromTemplate={(tpl) => void handleCreateFromTemplate(tpl)}
          onDeleteWorkspace={async (id) => {
            await deleteSavedWorkspace(id);
            await refreshRecentWorkspaces();
            toast.success("Workspace removed from browser storage", {
              duration: 1600,
            });
          }}
          onRenameWorkspace={async (id, name) => {
            await renameSavedWorkspace(id, name);
            await refreshRecentWorkspaces();
          }}
          onClearHistory={async () => {
            await clearAllWorkspaces();
            await refreshRecentWorkspaces();
            toast.info("Cleared all saved browser workspaces");
          }}
          onOpenRemoteModal={() => setRemoteModalOpen(true)}
          onOpenAISettings={() => setSettingsOpen(true)}
        />
      ) : (
        <div className="flex flex-col h-screen w-screen bg-[#0b0d12] text-slate-100 overflow-hidden">
          {/* Top IDE Header */}
          <header className="flex items-center justify-between gap-2 px-3 h-11 bg-[#0e1118] border-b border-white/[0.07] shrink-0 select-none">
            {/* Left: Home/Brand, Templates, Remote Linux & Runtime Status */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => void handleGoHome()}
                title="Back to Code0 Home & Recent Workspaces"
                className="ide-btn flex items-center gap-2 shrink-0 pr-1 rounded-lg hover:bg-white/[0.05]"
              >
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500/25 to-cyan-500/20 border border-indigo-400/35 flex items-center justify-center shrink-0">
                  <Code2 className="w-4 h-4 text-indigo-400" />
                </div>
                <div className="hidden sm:flex flex-col text-left leading-tight">
                  <span className="text-[13.5px] font-bold tracking-tight text-slate-100">
                    Code0
                  </span>
                  <span className="text-[9.5px] text-slate-500 inline-flex items-center gap-0.5">
                    <Home className="w-2.5 h-2.5" />
                    Home
                  </span>
                </div>
              </button>

              <span className="h-4 w-[1px] bg-white/10 hidden sm:block" />

              {/* Template switcher / current workspace name */}
              <button
                type="button"
                onClick={() => setTemplateModalOpen(true)}
                className="ide-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#151924] hover:bg-[#1c2233] border border-white/[0.08] text-xs text-slate-200 max-w-[185px]"
                title="Switch template or start a new browser workspace"
              >
                <Boxes className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="truncate">
                  {workspaceMode === "remote"
                    ? "Templates"
                    : activeWorkspaceMeta?.name || template.name}
                </span>
              </button>

              {/* Remote Linux Server / SSH connector */}
              <button
                type="button"
                onClick={() => setRemoteModalOpen(true)}
                className={`ide-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap ${
                  workspaceMode === "remote"
                    ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                    : "bg-[#151924] hover:bg-[#1c2233] border-white/[0.08] text-slate-300"
                }`}
                title="Connect your own Linux server over SSH tunnel or HTTPS"
              >
                <Server className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="hidden md:inline">
                  {workspaceMode === "remote" && remoteHealth
                    ? `SSH: ${remoteHealth.hostname}`
                    : "Linux SSH"}
                </span>
              </button>

              {/* Sandbox status pill */}
              {workspaceMode === "browser" && (
                <div
                  className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border whitespace-nowrap ${
                    sandboxStatus === "ready"
                      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                      : "bg-amber-500/10 border-amber-500/25 text-amber-300"
                  }`}
                >
                  <Cpu className="w-3 h-3" />
                  <span>
                    {sandboxStatus === "ready"
                      ? "Sandbox Ready"
                      : sandboxStatus === "booting"
                      ? "Booting..."
                      : sandboxStatus === "mounting"
                      ? "Mounting..."
                      : "WASM Ready"}
                  </span>
                </div>
              )}
            </div>

            {/* Right: Run, Layout Toggles, BYOK AI Key, Theme, Export */}
            <div className="flex items-center gap-1.5 shrink-0">
              {(topRunLabel ||
                (workspaceMode === "browser" && template.startCommand)) && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeFile && topRunLabel) {
                      void handleRunActiveFile(activeFile);
                    } else if (template.startCommand) {
                      setShowTerminal(true);
                      terminalRef.current?.runCommand(template.startCommand);
                    }
                  }}
                  disabled={isRunningFile}
                  className="ide-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-xs font-medium disabled:opacity-40 whitespace-nowrap"
                  title="Run active file or project start command"
                >
                  {isRunningFile ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Play className="w-3 h-3 fill-current" />
                  )}
                  <span className="hidden sm:inline">
                    {topRunLabel || "Run"}
                  </span>
                </button>
              )}

              {/* Panel toggles */}
              <div className="flex items-center bg-[#151924] rounded-lg p-0.5 border border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setShowExplorer((v) => !v)}
                  title="Toggle Explorer (Ctrl/⌘B)"
                  className={`p-1.5 rounded-md transition-colors ${
                    showExplorer
                      ? "bg-white/10 text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <PanelLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowTerminal((v) => !v)}
                  title="Toggle Terminal (Ctrl/⌘J)"
                  className={`p-1.5 rounded-md transition-colors ${
                    showTerminal
                      ? "bg-white/10 text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <TerminalIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  title="Toggle Live Preview"
                  className={`p-1.5 rounded-md transition-colors ${
                    showPreview
                      ? "bg-white/10 text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowAI((v) => !v)}
                  title="Toggle AI Assistant (Ctrl/⌘L)"
                  className={`p-1.5 rounded-md transition-colors ${
                    showAI
                      ? "bg-indigo-500/25 text-indigo-200"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* API Key button */}
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className={`ide-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap ${
                  aiConfigured
                    ? "bg-[#151924] hover:bg-[#1c2233] border-white/[0.08] text-slate-200"
                    : "bg-indigo-500/18 hover:bg-indigo-500/28 border-indigo-400/40 text-indigo-200"
                }`}
                title="Configure BYOK AI API keys"
              >
                <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
                <span className="hidden lg:inline">
                  {aiConfigured ? "AI Keys" : "API Key"}
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    aiConfigured ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
              </button>

              {/* Full-system Dark / White theme toggle */}
              <button
                type="button"
                onClick={() =>
                  setTheme((t) => (t === "dark" ? "light" : "dark"))
                }
                title={
                  theme === "dark"
                    ? "Switch entire IDE to White / Light theme"
                    : "Switch entire IDE to Dark theme"
                }
                className="ide-btn p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.07]"
              >
                {theme === "dark" ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  void downloadWorkspaceAsZip(
                    files,
                    workspaceMode === "remote" && remoteHealth
                      ? remoteHealth.hostname
                      : activeWorkspaceMeta?.name
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-") || template.id
                  )
                }
                title="Download workspace as ZIP"
                className="ide-btn hidden sm:inline-flex items-center gap-1 p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.07] text-xs"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          {/* Main Split-Pane IDE Body */}
          <main className="flex flex-1 min-h-0 overflow-hidden">
            {/* Left: File Explorer */}
            {showExplorer && (
              <>
                <div style={{ width: explorerWidth }} className="shrink-0 h-full">
                  <FileExplorer
                    files={files}
                    emptyDirs={emptyDirs}
                    activeFile={activeFile}
                    dirtyFiles={dirtyFiles}
                    onSelectFile={openFile}
                    onCreateFile={(p) => void handleCreateFile(p)}
                    onCreateFolder={(p) => void handleCreateFolder(p)}
                    onDeletePath={(p) => void handleDeletePath(p)}
                    onRenamePath={(o, n) => void handleRenamePath(o, n)}
                    onUploadFiles={(u) => void handleUploadFiles(u)}
                    onSyncFromSandbox={() => void handleSyncWorkspace()}
                    onDownloadZip={() =>
                      void downloadWorkspaceAsZip(files, template.id)
                    }
                    isSyncing={isSyncing}
                    workspaceLabel={
                      workspaceMode === "remote" && remoteHealth
                        ? `SSH • ${remoteHealth.hostname}`
                        : "Browser IndexedDB"
                    }
                  />
                </div>
                <ResizeHandle
                  direction="horizontal"
                  onResize={(delta) =>
                    setExplorerWidth((w) =>
                      Math.max(170, Math.min(420, w + delta))
                    )
                  }
                />
              </>
            )}

            {/* Center: Editor + Bottom Terminal */}
            <div className="flex flex-col flex-1 min-w-[260px] h-full overflow-hidden">
              <div className="flex-1 min-h-[160px] overflow-hidden">
                <CodeEditor
                  files={files}
                  openTabs={openTabs}
                  activeFile={activeFile}
                  dirtyFiles={dirtyFiles}
                  theme={theme}
                  autoSave={autoSave}
                  isRunningFile={isRunningFile}
                  onToggleAutoSave={handleToggleAutoSave}
                  onRunActiveFile={(p) => void handleRunActiveFile(p)}
                  onSelectTab={openFile}
                  onCloseTab={handleCloseTab}
                  onChangeContent={handleEditorChange}
                  onSaveFile={handleSaveFile}
                  onCursorChange={setCursor}
                  onAskAIWithFile={handleAskAIWithFile}
                />
              </div>

              {showTerminal && (
                <>
                  <ResizeHandle
                    direction="vertical"
                    onResize={(delta) =>
                      setTerminalHeight((h) =>
                        Math.max(120, Math.min(480, h - delta))
                      )
                    }
                  />
                  <div style={{ height: terminalHeight }} className="shrink-0">
                    <TerminalPanel
                      ref={terminalRef}
                      workspaceMode={workspaceMode}
                      webcontainer={webcontainer}
                      sandboxStatus={sandboxStatus}
                      remoteConfig={
                        workspaceMode === "remote" ? remoteConfig : null
                      }
                      remoteHealth={remoteHealth}
                      theme={theme}
                      startCommand={template.startCommand}
                      onAskAIFixTerminal={handleDebugTerminalWithAI}
                    />
                  </div>
                </>
              )}
            </div>

            {/* Right-Center: Mini-Browser Preview */}
            {showPreview && (
              <>
                <ResizeHandle
                  direction="horizontal"
                  onResize={(delta) =>
                    setPreviewWidth((w) =>
                      Math.max(280, Math.min(820, w - delta))
                    )
                  }
                />
                <div style={{ width: previewWidth }} className="shrink-0 h-full">
                  <PreviewPanel
                    servers={servers}
                    activePort={activePort}
                    onSelectPort={setActivePort}
                    sandboxStatus={sandboxStatus}
                    files={files}
                    customHtmlPreview={customHtmlPreview}
                    onClearCustomPreview={() => setCustomHtmlPreview(null)}
                    previewError={previewError}
                    onDismissError={() => setPreviewError(null)}
                    onFixErrorWithAI={handleFixErrorWithAI}
                    reloadNonce={reloadNonce}
                    onTriggerReload={() => setReloadNonce((n) => n + 1)}
                  />
                </div>
              </>
            )}

            {/* Far Right: AI Chat Panel */}
            {showAI && (
              <>
                <ResizeHandle
                  direction="horizontal"
                  onResize={(delta) =>
                    setAiWidth((w) => Math.max(280, Math.min(540, w - delta)))
                  }
                />
                <div style={{ width: aiWidth }} className="shrink-0 h-full">
                  <AIChatPanel
                    config={aiConfig}
                    messages={messages}
                    isGenerating={isGenerating}
                    activeFile={activeFile}
                    draftPrompt={draftPrompt}
                    onDraftPromptChange={setDraftPrompt}
                    onSendMessage={(p) => void handleSendMessage(p)}
                    onStopGeneration={handleStopGeneration}
                    onClearChat={() => setMessages([])}
                    onToggleMode={(mode) => {
                      const next = { ...aiConfig, mode };
                      setAiConfig(next);
                      saveAIConfig(next);
                    }}
                    onOpenSettings={() => setSettingsOpen(true)}
                    onApplyAction={(mId, act) =>
                      void applySingleAction(mId, act)
                    }
                    onApplyAllActions={(mId) =>
                      void applyAllActionsForMessage(mId)
                    }
                  />
                </div>
              </>
            )}
          </main>

          {/* Bottom Status Bar */}
          <footer className="flex items-center justify-between px-3 h-6 bg-[#0b0e15] border-t border-white/[0.06] text-[11px] text-slate-400 shrink-0 select-none">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center gap-1.5 truncate">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    workspaceMode === "remote"
                      ? "bg-emerald-400"
                      : sandboxStatus === "ready"
                      ? "bg-emerald-400"
                      : "bg-amber-400 animate-pulse"
                  }`}
                />
                {workspaceMode === "remote" && remoteHealth
                  ? `Remote Linux: ${remoteHealth.hostname} (${remoteHealth.cwd})`
                  : "Saved locally in browser • JS/TS/Py/SQL/Rb/PHP/Lua"}
              </span>
              {servers.length > 0 && (
                <span className="text-emerald-300 font-mono tabular-nums shrink-0">
                  {servers.map((s) => `:${s.port}`).join(" ")} live
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 tabular-nums shrink-0">
              <button
                type="button"
                onClick={handleToggleAutoSave}
                className="hover:text-slate-100"
              >
                Auto-Save: {autoSave ? "On" : "Off"}
              </button>
              {activeFile && (
                <>
                  <span>
                    Ln {cursor.line}, Col {cursor.column}
                  </span>
                  <span className="uppercase text-slate-500">
                    {getMonacoLanguage(activeFile)}
                  </span>
                </>
              )}
              <span className="hidden md:inline text-slate-500">
                Ctrl/⌘P Quick Open
              </span>
            </div>
          </footer>
        </div>
      )}

      {/* Shared Modals (work on BOTH Landing Page and IDE) */}
      <AISettingsModal
        open={settingsOpen}
        config={aiConfig}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveAIConfig}
      />

      <QuickOpenModal
        open={quickOpenVisible}
        filePaths={Object.keys(files)}
        onClose={() => setQuickOpenVisible(false)}
        onSelect={openFile}
      />

      <TemplateModal
        open={templateModalOpen}
        currentTemplateId={template.id}
        onClose={() => setTemplateModalOpen(false)}
        onSelectTemplate={(tpl) => void handleCreateFromTemplate(tpl)}
      />

      <RemoteServerModal
        open={remoteModalOpen}
        config={remoteConfig}
        connectedHealth={remoteHealth}
        onClose={() => setRemoteModalOpen(false)}
        onConnect={(cfg, health) => void handleConnectRemote(cfg, health)}
        onDisconnect={handleDisconnectRemote}
      />
    </>
  );
}

export default App;
