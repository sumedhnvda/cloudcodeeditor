import React, { useState } from "react";
import {
  ArrowRight,
  Boxes,
  Clock,
  Code2,
  Cpu,
  Download,
  FileCode2,
  HardDrive,
  KeyRound,
  Moon,
  Pencil,
  Play,
  Plus,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { STARTER_TEMPLATES } from "../templates/starterTemplates";
import type { StarterTemplate } from "../types";
import {
  formatRelativeTime,
  type SavedWorkspace,
} from "../services/workspaceStorage";
import { downloadWorkspaceAsZip } from "../services/zipExport";

interface LandingPageProps {
  recentWorkspaces: SavedWorkspace[];
  lastWorkspaceId: string | null;
  theme: "dark" | "light";
  aiConfigured: boolean;
  onToggleTheme: () => void;
  onOpenWorkspace: (ws: SavedWorkspace) => void;
  onCreateFromTemplate: (tpl: StarterTemplate) => void;
  onDeleteWorkspace: (id: string) => void;
  onRenameWorkspace: (id: string, name: string) => void;
  onClearHistory: () => void;
  onOpenRemoteModal: () => void;
  onOpenAISettings: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  recentWorkspaces,
  lastWorkspaceId,
  theme,
  aiConfigured,
  onToggleTheme,
  onOpenWorkspace,
  onCreateFromTemplate,
  onDeleteWorkspace,
  onRenameWorkspace,
  onClearHistory,
  onOpenRemoteModal,
  onOpenAISettings,
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");

  const lastWorkspace =
    recentWorkspaces.find((w) => w.id === lastWorkspaceId) ??
    recentWorkspaces[0] ??
    null;

  const commitRename = (id: string) => {
    if (renameText.trim()) {
      onRenameWorkspace(id, renameText.trim());
    }
    setRenamingId(null);
    setRenameText("");
  };

  return (
    <div className="h-screen w-screen overflow-y-auto bg-[#0b0d12] text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#0e1118]/90 border-b border-white/[0.07]">
        <div className="max-w-6xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/25 to-cyan-500/20 border border-indigo-400/35 flex items-center justify-center">
              <Code2 className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="leading-tight">
              <span className="text-[15px] font-bold tracking-tight text-slate-100">
                Code0
              </span>
              <span className="hidden sm:inline-block ml-2 text-[11px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                v2
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenRemoteModal}
              className="ide-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#151924] hover:bg-[#1c2233] border border-white/[0.08] text-xs font-medium text-slate-200"
            >
              <Server className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Linux SSH</span>
            </button>

            <button
              type="button"
              onClick={onOpenAISettings}
              className="ide-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#151924] hover:bg-[#1c2233] border border-white/[0.08] text-xs font-medium text-slate-200"
            >
              <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">
                {aiConfigured ? "AI Connected" : "AI Keys"}
              </span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  aiConfigured ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === "dark"
                  ? "Switch to White / Light theme"
                  : "Switch to Dark theme"
              }
              className="ide-btn p-2 rounded-lg bg-[#151924] hover:bg-[#1c2233] border border-white/[0.08] text-slate-300"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-5 py-10 space-y-12">
        {/* Hero */}
        <section className="space-y-5 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-xs font-medium text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            100% browser-local storage &amp; compute — zero backend database
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-100 leading-[1.15]">
            Code anywhere.{" "}
            <span className="text-indigo-400">Zero cloud required.</span>
          </h1>

          <p className="text-sm sm:text-[15px] text-slate-400 leading-relaxed max-w-2xl">
            Run Node.js, TypeScript, Python, SQLite, Ruby, PHP, and Lua in
            isolated browser sandboxes—or connect your own Linux server over
            SSH. Every workspace and API key stays strictly in your browser.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {lastWorkspace ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenWorkspace(lastWorkspace)}
                  className="ide-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-medium shadow-sm"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Resume &ldquo;{lastWorkspace.name}&rdquo;
                </button>
                <button
                  type="button"
                  onClick={() => onCreateFromTemplate(STARTER_TEMPLATES[0])}
                  className="ide-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#151924] hover:bg-[#1c2233] border border-white/[0.08] text-slate-200 text-sm font-medium"
                >
                  <Plus className="w-4 h-4" />
                  New Playground
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onCreateFromTemplate(STARTER_TEMPLATES[0])}
                className="ide-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-medium shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                Launch Playground
              </button>
            )}

            <button
              type="button"
              onClick={onOpenRemoteModal}
              className="ide-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#151924] hover:bg-[#1c2233] border border-white/[0.08] text-slate-200 text-sm font-medium"
            >
              <Server className="w-4 h-4 text-emerald-400" />
              Connect Linux Server
            </button>
          </div>
        </section>

        {/* Recent Workspaces (Browser IndexedDB History) */}
        {recentWorkspaces.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <HardDrive className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                  Your Recent Workspaces
                </h2>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-400 tabular-nums">
                  {recentWorkspaces.length} saved locally
                </span>
              </div>
              <button
                type="button"
                onClick={onClearHistory}
                className="ide-btn text-xs text-slate-400 hover:text-rose-300 px-2 py-1 rounded hover:bg-rose-500/10"
              >
                Clear browser history
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {recentWorkspaces.map((ws) => {
                const fileNames = Object.keys(ws.files).sort();
                const isRenaming = renamingId === ws.id;
                const isLast = ws.id === lastWorkspace?.id;

                return (
                  <div
                    key={ws.id}
                    onClick={() => {
                      if (!isRenaming) onOpenWorkspace(ws);
                    }}
                    className={`group flex flex-col justify-between p-4 rounded-2xl border cursor-pointer transition-colors ${
                      isLast
                        ? "bg-[#141824] border-indigo-500/40 hover:border-indigo-400/70"
                        : "bg-[#121622] border-white/[0.07] hover:border-indigo-400/45 hover:bg-[#151924]"
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        {isRenaming ? (
                          <input
                            autoFocus
                            value={renameText}
                            onChange={(e) => setRenameText(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            onBlur={() => commitRename(ws.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename(ws.id);
                              if (e.key === "Escape") setRenamingId(null);
                            }}
                            className="flex-1 bg-[#0b0e16] text-slate-100 text-sm font-semibold px-2 py-0.5 rounded border border-indigo-500/70 outline-none"
                          />
                        ) : (
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-slate-100 truncate">
                              {ws.name}
                            </h3>
                            <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                              <span className="font-mono px-1.5 py-0.5 rounded bg-indigo-500/12 text-indigo-300">
                                {ws.templateBadge}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatRelativeTime(ws.updatedAt)}
                              </span>
                            </div>
                          </div>
                        )}

                        <div
                          className="flex items-center gap-0.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            title="Rename workspace"
                            onClick={() => {
                              setRenamingId(ws.id);
                              setRenameText(ws.name);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.07]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Download as ZIP"
                            onClick={() =>
                              void downloadWorkspaceAsZip(
                                ws.files,
                                ws.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
                              )
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.07]"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete from browser storage"
                            onClick={() => onDeleteWorkspace(ws.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* File pills preview */}
                      <div className="flex flex-wrap gap-1">
                        {fileNames.slice(0, 4).map((f) => (
                          <span
                            key={f}
                            className="inline-flex items-center gap-1 text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-white/[0.04] text-slate-400 border border-white/[0.05] max-w-[130px] truncate"
                          >
                            <FileCode2 className="w-2.5 h-2.5 shrink-0 text-indigo-400" />
                            {f}
                          </span>
                        ))}
                        {fileNames.length > 4 && (
                          <span className="text-[10.5px] font-mono px-1.5 py-0.5 text-slate-500">
                            +{fileNames.length - 4} more
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 mt-3 border-t border-white/[0.06] text-xs">
                      <span className="text-slate-500 tabular-nums">
                        {fileNames.length} file
                        {fileNames.length === 1 ? "" : "s"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-indigo-400 font-medium group-hover:translate-x-0.5 transition-transform">
                        Open IDE
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Start from Starter Templates */}
        <section className="space-y-4">
          <div className="flex items-center gap-2.5">
            <Boxes className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Start From a Template
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {STARTER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onCreateFromTemplate(tpl)}
                className="ide-btn group text-left p-4 rounded-2xl bg-[#121622] hover:bg-[#151924] border border-white/[0.07] hover:border-indigo-400/45 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-sm font-semibold text-slate-100">
                      {tpl.name}
                    </span>
                    <span className="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 shrink-0">
                      {tpl.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {tpl.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.06] text-xs">
                  <span className="text-slate-500 tabular-nums">
                    {Object.keys(tpl.files).length} starter files
                  </span>
                  <span className="inline-flex items-center gap-1 text-indigo-400 font-medium group-hover:translate-x-0.5 transition-transform">
                    Create
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Architecture Capabilities Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2 pb-6">
          <div className="p-4 rounded-2xl bg-[#121622] border border-white/[0.06] space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Cpu className="w-4 h-4 text-indigo-400" />
              7+ In-Browser Runtimes
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              WebContainer Node.js v24 &amp; TypeScript plus WebAssembly
              Pyodide (Python + micropip), SQLite 3, Ruby 3.3, PHP 8, and Lua
              5.4.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#121622] border border-white/[0.06] space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Server className="w-4 h-4 text-emerald-400" />
              Bring Your Own Linux (SSH)
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Attach any VPS, EC2, or local Linux box using our single-file
              zero-dependency agent over SSH port-forwarding or HTTPS.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#121622] border border-white/[0.06] space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              Private BYOK AI Agent
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Connect OpenAI, Claude, Gemini, OpenRouter, or local Ollama. API
              keys and project files stay strictly inside your browser.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
