import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import "@xterm/xterm/css/xterm.css";
import type { WebContainer, WebContainerProcess } from "@webcontainer/api";
import {
  Play,
  RotateCcw,
  Server,
  Sparkles,
  Terminal as TerminalIcon,
  Trash2,
} from "lucide-react";
import type { SandboxStatus } from "../types";
import { spawnInteractiveShell } from "../services/webcontainer";
import {
  buildRemoteTerminalWsUrl,
  type RemoteServerConfig,
  type RemoteServerHealth,
} from "../services/remoteLinux";

export interface TerminalHandle {
  runCommand: (command: string) => void;
  clear: () => void;
  writeNotice: (text: string) => void;
  writeRaw: (text: string) => void;
  getRecentOutput: () => string;
  restartShell: () => void;
}

interface TerminalPanelProps {
  workspaceMode: "browser" | "remote";
  webcontainer: WebContainer | null;
  sandboxStatus: SandboxStatus;
  remoteConfig: RemoteServerConfig | null;
  remoteHealth: RemoteServerHealth | null;
  theme: "dark" | "light";
  startCommand?: string;
  onAskAIFixTerminal: (recentOutput: string) => void;
}

const DARK_XTERM_THEME = {
  background: "#0a0c12",
  foreground: "#d8dee9",
  cursor: "#818cf8",
  cursorAccent: "#0a0c12",
  selectionBackground: "rgba(99, 102, 241, 0.35)",
  black: "#1e2433",
  red: "#f87171",
  green: "#34d399",
  yellow: "#fbbf24",
  blue: "#60a5fa",
  magenta: "#c084fc",
  cyan: "#38bdf8",
  white: "#e2e8f0",
  brightBlack: "#475569",
  brightRed: "#fca5a5",
  brightGreen: "#6ee7b7",
  brightYellow: "#fde68a",
  brightBlue: "#93c5fd",
  brightMagenta: "#d8b4fe",
  brightCyan: "#7dd3fc",
  brightWhite: "#f8fafc",
};

const LIGHT_XTERM_THEME = {
  background: "#ffffff",
  foreground: "#0f172a",
  cursor: "#4f46e5",
  cursorAccent: "#ffffff",
  selectionBackground: "rgba(79, 70, 229, 0.2)",
  black: "#0f172a",
  red: "#dc2626",
  green: "#059669",
  yellow: "#b45309",
  blue: "#2563eb",
  magenta: "#7c3aed",
  cyan: "#0284c7",
  white: "#f8fafc",
  brightBlack: "#64748b",
  brightRed: "#ef4444",
  brightGreen: "#10b981",
  brightYellow: "#d97706",
  brightBlue: "#3b82f6",
  brightMagenta: "#8b5cf6",
  brightCyan: "#06b6d4",
  brightWhite: "#ffffff",
};

function stripAnsi(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, "");
}

export const TerminalPanel = forwardRef<TerminalHandle, TerminalPanelProps>(
  (
    {
      workspaceMode,
      webcontainer,
      sandboxStatus,
      remoteConfig,
      remoteHealth,
      theme,
      startCommand,
      onAskAIFixTerminal,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const xtermRef = useRef<XTerm | null>(null);
    const fitRef = useRef<FitAddon | null>(null);
    const shellProcessRef = useRef<WebContainerProcess | null>(null);
    const writerRef = useRef<WritableStreamDefaultWriter<string> | null>(null);
    const wsRef = useRef<WebSocket | null>(null);
    const outputBufferRef = useRef<string>("");
    const [shellReady, setShellReady] = useState(false);
    const [remoteConnected, setRemoteConnected] = useState(false);

    const workspaceModeRef = useRef(workspaceMode);
    workspaceModeRef.current = workspaceMode;

    const appendBuffer = useCallback((chunk: string) => {
      outputBufferRef.current = (outputBufferRef.current + stripAnsi(chunk)).slice(
        -6000
      );
    }, []);

    // Initialize xterm once
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      const term = new XTerm({
        cursorBlink: true,
        convertEol: true,
        fontFamily:
          '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 12.5,
        lineHeight: 1.38,
        theme: theme === "light" ? LIGHT_XTERM_THEME : DARK_XTERM_THEME,
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.loadAddon(new WebLinksAddon());
      term.open(el);

      try {
        fitAddon.fit();
      } catch {
        // Ignore zero-size mount
      }

      term.writeln(
        "\x1b[36mCode0 Terminal\x1b[0m \x1b[90m— WebContainer + Polyglot WASM + Remote Linux SSH\x1b[0m"
      );

      xtermRef.current = term;
      fitRef.current = fitAddon;

      const observer = new ResizeObserver(() => {
        try {
          fitAddon.fit();
          if (workspaceModeRef.current === "remote") {
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: "resize",
                  cols: term.cols,
                  rows: term.rows,
                })
              );
            }
          } else if (shellProcessRef.current) {
            shellProcessRef.current.resize({
              cols: term.cols,
              rows: term.rows,
            });
          }
        } catch {
          // Ignore transient resize errors
        }
      });
      observer.observe(el);

      return () => {
        observer.disconnect();
        term.dispose();
        xtermRef.current = null;
        fitRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync Dark/Light theme dynamically on xterm
    useEffect(() => {
      if (xtermRef.current) {
        xtermRef.current.options.theme =
          theme === "light" ? LIGHT_XTERM_THEME : DARK_XTERM_THEME;
      }
    }, [theme]);

    const teardownBrowserShell = useCallback(() => {
      try {
        writerRef.current?.releaseLock();
      } catch {
        // Ignore
      }
      try {
        shellProcessRef.current?.kill();
      } catch {
        // Ignore
      }
      writerRef.current = null;
      shellProcessRef.current = null;
      setShellReady(false);
    }, []);

    const teardownRemoteWs = useCallback(() => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // Ignore
        }
        wsRef.current = null;
      }
      setRemoteConnected(false);
    }, []);

    const startBrowserShell = useCallback(async () => {
      if (!webcontainer || !xtermRef.current) return;
      teardownBrowserShell();

      const term = xtermRef.current;
      const shell = await spawnInteractiveShell(
        webcontainer,
        term.cols || 80,
        term.rows || 20
      );
      shellProcessRef.current = shell;

      shell.output.pipeTo(
        new WritableStream({
          write(data) {
            term.write(data);
            appendBuffer(data);
          },
        })
      );

      writerRef.current = shell.input.getWriter();
      setShellReady(true);
    }, [webcontainer, appendBuffer, teardownBrowserShell]);

    const startRemoteShell = useCallback(() => {
      if (!remoteConfig || !xtermRef.current) return;
      teardownRemoteWs();

      const term = xtermRef.current;
      const wsUrl = buildRemoteTerminalWsUrl(
        remoteConfig,
        term.cols || 90,
        term.rows || 22
      );
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setRemoteConnected(true);
        term.writeln(
          `\r\n\x1b[32m[remote]\x1b[0m Connected to Linux shell on \x1b[1m${
            remoteHealth?.hostname || remoteConfig.url
          }\x1b[0m`
        );
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type: string;
            data?: string;
          };
          if (msg.type === "output" && msg.data) {
            term.write(msg.data);
            appendBuffer(msg.data);
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        setRemoteConnected(false);
      };

      ws.onerror = () => {
        setRemoteConnected(false);
        term.writeln(
          "\r\n\x1b[31m[remote]\x1b[0m Terminal WebSocket error. Check agent connection."
        );
      };
    }, [remoteConfig, remoteHealth, appendBuffer, teardownRemoteWs]);

    // Wire keyboard input to active backend (browser jsh OR remote Linux PTY)
    useEffect(() => {
      const term = xtermRef.current;
      if (!term) return;
      const disposable = term.onData((data) => {
        if (workspaceModeRef.current === "remote") {
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: "input", data }));
          }
        } else {
          writerRef.current?.write(data);
        }
      });
      return () => disposable.dispose();
    }, [shellReady, remoteConnected]);

    // Switch active terminal transport when workspaceMode changes
    useEffect(() => {
      if (workspaceMode === "remote") {
        teardownBrowserShell();
        if (remoteConfig) {
          startRemoteShell();
        }
      } else {
        teardownRemoteWs();
        if (webcontainer && sandboxStatus === "ready" && !shellProcessRef.current) {
          void startBrowserShell();
        }
      }
    }, [
      workspaceMode,
      webcontainer,
      sandboxStatus,
      remoteConfig,
      startBrowserShell,
      startRemoteShell,
      teardownBrowserShell,
      teardownRemoteWs,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        runCommand(command: string) {
          if (workspaceModeRef.current === "remote") {
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({ type: "input", data: `${command}\r` })
              );
            } else {
              xtermRef.current?.writeln(
                `\x1b[33m[remote]\x1b[0m Shell disconnected — cannot run: ${command}`
              );
            }
          } else if (writerRef.current) {
            writerRef.current.write(`${command}\r`);
          } else {
            xtermRef.current?.writeln(
              `\x1b[33m[sandbox]\x1b[0m Shell not ready yet for: ${command}`
            );
          }
        },
        clear() {
          xtermRef.current?.clear();
          outputBufferRef.current = "";
        },
        writeNotice(text: string) {
          xtermRef.current?.writeln(`\x1b[36m[code0]\x1b[0m ${text}`);
        },
        writeRaw(text: string) {
          xtermRef.current?.write(text);
          appendBuffer(text);
        },
        getRecentOutput() {
          return outputBufferRef.current;
        },
        restartShell() {
          if (workspaceModeRef.current === "remote") {
            xtermRef.current?.writeln(
              "\r\n\x1b[33m[remote]\x1b[0m Reconnecting Linux shell..."
            );
            startRemoteShell();
          } else {
            xtermRef.current?.writeln(
              "\r\n\x1b[33m[sandbox]\x1b[0m Restarting shell session..."
            );
            void startBrowserShell();
          }
        },
      }),
      [appendBuffer, startBrowserShell, startRemoteShell]
    );

    const isReady = workspaceMode === "remote" ? remoteConnected : shellReady;

    return (
      <div className="flex flex-col h-full bg-[#0a0c12] border-t border-white/[0.06]">
        {/* Header bar */}
        <div className="flex items-center justify-between gap-2 px-3 h-8 bg-[#0e1118] border-b border-white/[0.06] shrink-0 select-none overflow-hidden">
          <div className="flex items-center gap-2 min-w-0">
            {workspaceMode === "remote" ? (
              <Server className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <TerminalIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            )}
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 shrink-0">
              {workspaceMode === "remote" ? "Linux SSH" : "Terminal"}
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded font-mono whitespace-nowrap shrink-0 ${
                isReady
                  ? "bg-emerald-500/15 text-emerald-300"
                  : workspaceMode === "browser" &&
                    (sandboxStatus === "unsupported" || sandboxStatus === "error")
                  ? "bg-rose-500/15 text-rose-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              {workspaceMode === "remote"
                ? remoteConnected
                  ? remoteHealth?.hostname || "bash ready"
                  : "connecting"
                : shellReady
                ? "jsh ready"
                : sandboxStatus === "unsupported"
                ? "COOP/COEP"
                : sandboxStatus === "error"
                ? "error"
                : "booting"}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {workspaceMode === "browser" && startCommand && shellReady && (
              <button
                type="button"
                onClick={() => writerRef.current?.write(`${startCommand}\r`)}
                className="ide-btn inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/25 whitespace-nowrap"
                title={`Run "${startCommand}"`}
              >
                <Play className="w-2.5 h-2.5 fill-current" />
                Run
              </button>
            )}
            <button
              type="button"
              onClick={() => onAskAIFixTerminal(outputBufferRef.current)}
              className="ide-btn inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-indigo-300 hover:bg-indigo-500/15 whitespace-nowrap"
              title="Send recent terminal output to AI to debug"
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span className="hidden xl:inline">Debug AI</span>
            </button>
            <button
              type="button"
              onClick={() => {
                xtermRef.current?.clear();
                outputBufferRef.current = "";
              }}
              className="ide-btn p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]"
              title="Clear terminal"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                workspaceMode === "remote"
                  ? startRemoteShell()
                  : void startBrowserShell()
              }
              disabled={workspaceMode === "browser" && !webcontainer}
              className="ide-btn p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-white/[0.06] disabled:opacity-40"
              title="Restart shell"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* XTerm mount container */}
        <div
          ref={containerRef}
          className="flex-1 min-h-0 w-full overflow-hidden"
        />
      </div>
    );
  }
);

TerminalPanel.displayName = "TerminalPanel";
