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
  Sparkles,
  Terminal as TerminalIcon,
  Trash2,
} from "lucide-react";
import type { SandboxStatus } from "../types";
import { spawnInteractiveShell } from "../services/webcontainer";

export interface TerminalHandle {
  runCommand: (command: string) => void;
  clear: () => void;
  writeNotice: (text: string) => void;
  writeRaw: (text: string) => void;
  getRecentOutput: () => string;
  restartShell: () => void;
}

interface TerminalPanelProps {
  webcontainer: WebContainer | null;
  sandboxStatus: SandboxStatus;
  startCommand?: string;
  onAskAIFixTerminal: (recentOutput: string) => void;
}

function stripAnsi(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, "");
}

export const TerminalPanel = forwardRef<TerminalHandle, TerminalPanelProps>(
  ({ webcontainer, sandboxStatus, startCommand, onAskAIFixTerminal }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const xtermRef = useRef<XTerm | null>(null);
    const fitRef = useRef<FitAddon | null>(null);
    const shellProcessRef = useRef<WebContainerProcess | null>(null);
    const writerRef = useRef<WritableStreamDefaultWriter<string> | null>(null);
    const outputBufferRef = useRef<string>("");
    const [shellReady, setShellReady] = useState(false);

    const appendBuffer = useCallback((chunk: string) => {
      outputBufferRef.current = (outputBufferRef.current + stripAnsi(chunk)).slice(
        -6000
      );
    }, []);

    // Initialize xterm instance once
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
        theme: {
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
        },
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);
      term.loadAddon(new WebLinksAddon());
      term.open(el);

      try {
        fitAddon.fit();
      } catch {
        // Container may have zero size on initial mount
      }

      term.writeln(
        "\x1b[38;5;105mCloudCode Sandbox Shell\x1b[0m \x1b[90m— isolated in-browser Node.js runtime\x1b[0m"
      );

      xtermRef.current = term;
      fitRef.current = fitAddon;

      const observer = new ResizeObserver(() => {
        try {
          fitAddon.fit();
          if (shellProcessRef.current) {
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
    }, []);

    const startShell = useCallback(async () => {
      if (!webcontainer || !xtermRef.current) return;

      // Tear down previous shell if any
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

      const writer = shell.input.getWriter();
      writerRef.current = writer;
      setShellReady(true);
    }, [webcontainer, appendBuffer]);

    // Connect user keyboard input to current shell writer
    useEffect(() => {
      const term = xtermRef.current;
      if (!term) return;
      const disposable = term.onData((data) => {
        writerRef.current?.write(data);
      });
      return () => disposable.dispose();
    }, [shellReady]);

    // Boot shell whenever webcontainer becomes ready
    useEffect(() => {
      if (webcontainer && sandboxStatus === "ready" && !shellProcessRef.current) {
        void startShell();
      }
    }, [webcontainer, sandboxStatus, startShell]);

    useImperativeHandle(
      ref,
      () => ({
        runCommand(command: string) {
          if (writerRef.current) {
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
          xtermRef.current?.writeln(`\x1b[36m[sandbox]\x1b[0m ${text}`);
        },
        writeRaw(text: string) {
          xtermRef.current?.write(text);
          appendBuffer(text);
        },
        getRecentOutput() {
          return outputBufferRef.current;
        },
        restartShell() {
          xtermRef.current?.writeln(
            "\r\n\x1b[33m[sandbox]\x1b[0m Restarting shell session..."
          );
          void startShell();
        },
      }),
      [startShell]
    );

    return (
      <div className="flex flex-col h-full bg-[#0a0c12] border-t border-white/[0.06]">
        {/* Header bar */}
        <div className="flex items-center justify-between gap-2 px-3 h-8 bg-[#0e1118] border-b border-white/[0.06] shrink-0 select-none overflow-hidden">
          <div className="flex items-center gap-2 min-w-0">
            <TerminalIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 shrink-0">
              Terminal
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded font-mono whitespace-nowrap shrink-0 ${
                shellReady
                  ? "bg-emerald-500/15 text-emerald-300"
                  : sandboxStatus === "unsupported" || sandboxStatus === "error"
                  ? "bg-rose-500/15 text-rose-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              {shellReady
                ? "jsh ready"
                : sandboxStatus === "unsupported"
                ? "COOP/COEP"
                : sandboxStatus === "error"
                ? "error"
                : "booting"}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {startCommand && shellReady && (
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
              onClick={() => void startShell()}
              disabled={!webcontainer}
              className="ide-btn p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-white/[0.06] disabled:opacity-40"
              title="Restart shell"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* XTerm mount container */}
        <div ref={containerRef} className="flex-1 min-h-0 w-full overflow-hidden" />
      </div>
    );
  }
);

TerminalPanel.displayName = "TerminalPanel";
