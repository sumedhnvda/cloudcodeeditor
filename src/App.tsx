import React, { useCallback, useEffect, useRef, useState } from "react";
import type { WebContainer } from "@webcontainer/api";
import { Toaster, toast } from "sonner";
import {
  Boxes,
  Code2,
  Cpu,
  Download,
  Globe,
  KeyRound,
  Moon,
  PanelLeft,
  Play,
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
  buildSystemPrompt,
  isProviderConfigured,
  loadAIConfig,
  parseAIResponse,
  saveAIConfig,
  streamAICompletion,
} from "./services/aiProviders";
import { downloadWorkspaceAsZip } from "./services/zipExport";
import { getMonacoLanguage, normalizePath } from "./utils/fileUtils";
import { FileExplorer } from "./components/FileExplorer";
import { CodeEditor } from "./components/CodeEditor";
import { TerminalPanel, type TerminalHandle } from "./components/TerminalPanel";
import { PreviewPanel } from "./components/PreviewPanel";
import { AIChatPanel } from "./components/AIChatPanel";
import { AISettingsModal } from "./components/AISettingsModal";
import { QuickOpenModal } from "./components/QuickOpenModal";
import { TemplateModal } from "./components/TemplateModal";
import { ResizeHandle } from "./components/ResizeHandle";

const DEFAULT_TEMPLATE = STARTER_TEMPLATES[0];

export function App() {
  // Workspace state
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

  // Sandbox state
  const [webcontainer, setWebcontainer] = useState<WebContainer | null>(null);
  const [sandboxStatus, setSandboxStatus] = useState<SandboxStatus>("booting");
  const [servers, setServers] = useState<RunningServer[]>([]);
  const [activePort, setActivePort] = useState<number | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  // Panel visibility & sizes
  const [showExplorer, setShowExplorer] = useState(true);
  const [showTerminal, setShowTerminal] = useState(true);
  const [showPreview, setShowPreview] = useState(true);
  const [showAI, setShowAI] = useState(true);
  const [editorTheme, setEditorTheme] = useState<"dark" | "light">("dark");

  const [explorerWidth, setExplorerWidth] = useState(212);
  const [terminalHeight, setTerminalHeight] = useState(200);
  const [previewWidth, setPreviewWidth] = useState(355);
  const [aiWidth, setAiWidth] = useState(295);

  // Modals
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickOpenVisible, setQuickOpenVisible] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  // AI state
  const [aiConfig, setAiConfig] = useState<AIConfig>(() => loadAIConfig());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draftPrompt, setDraftPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);

  const terminalRef = useRef<TerminalHandle>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const devProcessRef = useRef<{ kill: () => void } | null>(null);
  const filesRef = useRef<FileMap>(files);
  filesRef.current = files;

  const autoSaveTimersRef = useRef<Map<string, number>>(new Map());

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
        // Let the interactive shell run install + dev so user sees full progress
        setTimeout(() => {
          terminalRef.current?.runCommand(tpl.startCommand!);
        }, 450);
        return;
      }

      // Instant-boot template: spawn directly and mirror clean output to terminal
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

  // Boot WebContainer once on mount
  useEffect(() => {
    let cancelled = false;
    const unsubscribers: Array<() => void> = [];

    async function boot() {
      if (!isCrossOriginIsolated()) {
        setSandboxStatus("unsupported");
        toast.warning("Cross-Origin Isolation not detected", {
          description:
            "WebContainer requires COOP/COEP headers. Static preview & editor remain active.",
        });
        return;
      }

      try {
        setSandboxStatus("booting");
        const wc = await bootWebContainer();
        if (cancelled) return;

        setWebcontainer(wc);
        setSandboxStatus("mounting");

        unsubscribers.push(
          wc.on("server-ready", (port, url) => {
            setServers((prev) => {
              const filtered = prev.filter((s) => s.port !== port);
              return [...filtered, { port, url }];
            });
            setActivePort((curr) => curr ?? port);
            setReloadNonce((n) => n + 1);
          })
        );

        unsubscribers.push(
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
          })
        );

        unsubscribers.push(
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
          })
        );

        await wipeAndMountWorkspace(wc, DEFAULT_TEMPLATE.files);
        if (cancelled) return;

        setSandboxStatus("ready");
        await startBackgroundDevServer(wc, DEFAULT_TEMPLATE);
      } catch (err) {
        if (cancelled) return;
        setSandboxStatus("error");
        toast.error("Failed to boot browser sandbox", {
          description: err instanceof Error ? err.message : String(err),
        });
      }
    }

    void boot();

    return () => {
      cancelled = true;
      unsubscribers.forEach((fn) => fn());
    };
  }, [startBackgroundDevServer]);

  // Global keyboard shortcuts
  useEffect(() => {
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
  }, []);

  // File operations
  const openFile = useCallback((rawPath: string) => {
    const path = normalizePath(rawPath);
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    setActiveFile(path);
  }, []);

  const persistFileToSandbox = useCallback(
    async (path: string, content: string, showToast = false) => {
      if (webcontainer) {
        try {
          await writeContainerFile(webcontainer, path, content);
        } catch (err) {
          toast.error(`Failed to write ${path}`, {
            description: err instanceof Error ? err.message : String(err),
          });
          return;
        }
      }
      setDirtyFiles((prev) => {
        if (!prev.has(path)) return prev;
        const next = new Set(prev);
        next.delete(path);
        return next;
      });
      if (path.startsWith("public/") || path.endsWith(".html") || path.endsWith(".css")) {
        setReloadNonce((n) => n + 1);
      }
      if (showToast) {
        toast.success(`Saved ${path}`, { duration: 1500 });
      }
    },
    [webcontainer]
  );

  const handleEditorChange = useCallback(
    (path: string, value: string) => {
      setFiles((prev) => ({ ...prev, [path]: value }));
      setDirtyFiles((prev) => new Set(prev).add(path));

      // Debounced auto-save to WebContainer for responsive live preview
      const existingTimer = autoSaveTimersRef.current.get(path);
      if (existingTimer) window.clearTimeout(existingTimer);
      const timer = window.setTimeout(() => {
        void persistFileToSandbox(path, value, false);
        autoSaveTimersRef.current.delete(path);
      }, 750);
      autoSaveTimersRef.current.set(path, timer);
    },
    [persistFileToSandbox]
  );

  const handleSaveFile = useCallback(
    (path: string) => {
      const existingTimer = autoSaveTimersRef.current.get(path);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        autoSaveTimersRef.current.delete(path);
      }
      const content = filesRef.current[path] ?? "";
      void persistFileToSandbox(path, content, true);
    },
    [persistFileToSandbox]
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
      if (webcontainer) {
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
      if (webcontainer) {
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
          if (k !== path && !k.startsWith(prefix)) {
            next[k] = v;
          }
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

      if (webcontainer) {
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

      if (webcontainer) {
        try {
          await renameContainerPath(webcontainer, oldPath, newPath);
        } catch (err) {
          toast.error("Rename failed in sandbox", {
            description: err instanceof Error ? err.message : String(err),
          });
        }
      }
    },
    [activeFile, webcontainer]
  );

  const handleUploadFiles = useCallback(
    async (uploaded: FileMap) => {
      setFiles((prev) => ({ ...prev, ...uploaded }));
      const paths = Object.keys(uploaded);
      if (webcontainer) {
        for (const [p, content] of Object.entries(uploaded)) {
          await writeContainerFile(webcontainer, p, content);
        }
      }
      if (paths[0]) openFile(paths[0]);
      toast.success(`Uploaded ${paths.length} file(s) to sandbox`);
    },
    [openFile, webcontainer]
  );

  const handleSyncFromSandbox = useCallback(async () => {
    if (!webcontainer) return;
    setIsSyncing(true);
    try {
      const snapshot = await snapshotContainerFiles(webcontainer);
      setFiles(snapshot.files);
      setEmptyDirs(snapshot.emptyDirs);
      toast.success("Synced workspace from WebContainer", { duration: 1500 });
    } catch (err) {
      toast.error("Sync failed", {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsSyncing(false);
    }
  }, [webcontainer]);

  const handleSelectTemplate = useCallback(
    async (nextTemplate: StarterTemplate) => {
      setTemplate(nextTemplate);
      setFiles({ ...nextTemplate.files });
      setEmptyDirs([]);
      setOpenTabs([nextTemplate.defaultOpenFile]);
      setActiveFile(nextTemplate.defaultOpenFile);
      setDirtyFiles(new Set());
      setServers([]);
      setActivePort(null);
      setPreviewError(null);

      if (webcontainer) {
        setSandboxStatus("mounting");
        try {
          devProcessRef.current?.kill();
        } catch {
          // Ignore
        }
        await wipeAndMountWorkspace(webcontainer, nextTemplate.files);
        setSandboxStatus("ready");
        terminalRef.current?.clear();
        terminalRef.current?.restartShell();
        await startBackgroundDevServer(webcontainer, nextTemplate);
        toast.success(`Loaded "${nextTemplate.name}" sandbox`);
      } else {
        setReloadNonce((n) => n + 1);
      }
    },
    [webcontainer, startBackgroundDevServer]
  );

  // Apply AI actions
  const applySingleAction = useCallback(
    async (messageId: string, action: AIAction) => {
      if (action.type === "write_file") {
        setFiles((prev) => ({ ...prev, [action.path]: action.content }));
        openFile(action.path);
        if (webcontainer) {
          await writeContainerFile(webcontainer, action.path, action.content);
        }
        setReloadNonce((n) => n + 1);
        toast.success(`Updated ${action.path}`, { duration: 1600 });
      } else if (action.type === "delete_file") {
        await handleDeletePath(action.path);
      } else if (action.type === "run_command") {
        setShowTerminal(true);
        terminalRef.current?.runCommand(action.command);
        toast.info(`Running in terminal: ${action.command}`, { duration: 2000 });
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
    [handleDeletePath, openFile, webcontainer]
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
        const systemPrompt = buildSystemPrompt(
          aiConfig.mode,
          filesRef.current,
          activeFile,
          aiConfig.includeProjectContext,
          recentTerminal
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

        // Auto-apply file edits if configured in Agent mode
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
    [aiConfig, messages, activeFile, applySingleAction]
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
      `Fix this runtime error from my sandbox preview:\n\`\`\`\n${errorText}\n\`\`\``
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

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0b0d12] text-slate-100 overflow-hidden">
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#151924",
            border: "1px solid rgba(255,255,255,0.09)",
            color: "#e2e8f0",
          },
        }}
      />

      {/* Top IDE Header */}
      <header className="flex items-center justify-between gap-3 px-3 h-11 bg-[#0e1118] border-b border-white/[0.07] shrink-0 select-none">
        {/* Left: Brand & Template */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500/25 to-cyan-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
              <Code2 className="w-4 h-4 text-indigo-300" />
            </div>
            <div className="hidden sm:flex flex-col leading-tight">
              <span className="text-[13px] font-semibold tracking-tight text-slate-100">
                CloudCode
              </span>
              <span className="text-[10px] text-slate-500">
                Browser Sandbox IDE
              </span>
            </div>
          </div>

          <span className="h-4 w-[1px] bg-white/10 hidden sm:block" />

          {/* Template selector button */}
          <button
            type="button"
            onClick={() => setTemplateModalOpen(true)}
            className="ide-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#151924] hover:bg-[#1c2233] border border-white/[0.08] text-xs text-slate-200 max-w-[200px]"
            title="Switch sandbox starter template or reset session"
          >
            <Boxes className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="truncate">{template.name}</span>
          </button>

          {/* Sandbox status pill */}
          <div
            className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
              sandboxStatus === "ready"
                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                : sandboxStatus === "unsupported" || sandboxStatus === "error"
                ? "bg-rose-500/10 border-rose-500/25 text-rose-300"
                : "bg-amber-500/10 border-amber-500/25 text-amber-300"
            }`}
          >
            <Cpu className="w-3 h-3" />
            <span>
              {sandboxStatus === "ready"
                ? "WebContainer Ready"
                : sandboxStatus === "booting"
                ? "Booting Sandbox..."
                : sandboxStatus === "mounting"
                ? "Mounting Files..."
                : sandboxStatus === "unsupported"
                ? "Static Fallback"
                : "Sandbox Error"}
            </span>
          </div>
        </div>

        {/* Center/Right: Run, Layout Toggles, BYOK AI Key, Export */}
        <div className="flex items-center gap-1.5">
          {template.startCommand && (
            <button
              type="button"
              onClick={() => {
                setShowTerminal(true);
                terminalRef.current?.runCommand(template.startCommand!);
              }}
              disabled={sandboxStatus !== "ready"}
              className="ide-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-xs font-medium disabled:opacity-40"
              title={`Run "${template.startCommand}" in terminal`}
            >
              <Play className="w-3 h-3 fill-current" />
              <span className="hidden sm:inline">Run</span>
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
            className={`ide-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium ${
              aiConfigured
                ? "bg-[#151924] hover:bg-[#1c2233] border-white/[0.08] text-slate-200"
                : "bg-indigo-500/18 hover:bg-indigo-500/28 border-indigo-400/40 text-indigo-200"
            }`}
            title="Configure BYOK AI API keys"
          >
            <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden md:inline">
              {aiConfigured ? "AI Keys" : "Add API Key"}
            </span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                aiConfigured ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() =>
              setEditorTheme((t) => (t === "dark" ? "light" : "dark"))
            }
            title="Toggle editor color theme"
            className="ide-btn p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.07]"
          >
            {editorTheme === "dark" ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void downloadWorkspaceAsZip(files, template.id)}
            title="Download workspace as ZIP"
            className="ide-btn hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.07] text-xs"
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
                onSyncFromSandbox={() => void handleSyncFromSandbox()}
                onDownloadZip={() =>
                  void downloadWorkspaceAsZip(files, template.id)
                }
                isSyncing={isSyncing}
              />
            </div>
            <ResizeHandle
              direction="horizontal"
              onResize={(delta) =>
                setExplorerWidth((w) => Math.max(170, Math.min(420, w + delta)))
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
              theme={editorTheme}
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
                  webcontainer={webcontainer}
                  sandboxStatus={sandboxStatus}
                  startCommand={template.startCommand}
                  onAskAIFixTerminal={handleDebugTerminalWithAI}
                />
              </div>
            </>
          )}
        </div>

        {/* Right-Center: Live Preview */}
        {showPreview && (
          <>
            <ResizeHandle
              direction="horizontal"
              onResize={(delta) =>
                setPreviewWidth((w) => Math.max(260, Math.min(820, w - delta)))
              }
            />
            <div style={{ width: previewWidth }} className="shrink-0 h-full">
              <PreviewPanel
                servers={servers}
                activePort={activePort}
                onSelectPort={setActivePort}
                sandboxStatus={sandboxStatus}
                files={files}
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
                onApplyAction={(mId, act) => void applySingleAction(mId, act)}
                onApplyAllActions={(mId) => void applyAllActionsForMessage(mId)}
              />
            </div>
          </>
        )}
      </main>

      {/* Bottom Status Bar */}
      <footer className="flex items-center justify-between px-3 h-6 bg-[#0b0e15] border-t border-white/[0.06] text-[11px] text-slate-400 shrink-0 select-none">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                sandboxStatus === "ready"
                  ? "bg-emerald-400"
                  : sandboxStatus === "unsupported" || sandboxStatus === "error"
                  ? "bg-rose-400"
                  : "bg-amber-400 animate-pulse"
              }`}
            />
            Isolated Browser Session
          </span>
          {servers.length > 0 && (
            <span className="text-emerald-300 font-mono tabular-nums">
              {servers.map((s) => `:${s.port}`).join(" ")} live
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 tabular-nums">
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

      {/* Modals */}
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
        onSelectTemplate={(tpl) => void handleSelectTemplate(tpl)}
      />
    </div>
  );
}

export default App;
