import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Globe,
  Loader2,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from "lucide-react";
import type { FileMap, RunningServer, SandboxStatus } from "../types";

interface PreviewPanelProps {
  servers: RunningServer[];
  activePort: number | null;
  onSelectPort: (port: number) => void;
  sandboxStatus: SandboxStatus;
  files: FileMap;
  customHtmlPreview: { title: string; html: string } | null;
  onClearCustomPreview: () => void;
  previewError: string | null;
  onDismissError: () => void;
  onFixErrorWithAI: (errorText: string) => void;
  reloadNonce: number;
  onTriggerReload: () => void;
}

type ViewportMode = "desktop" | "tablet" | "mobile";

export const PreviewPanel: React.FC<PreviewPanelProps> = ({
  servers,
  activePort,
  onSelectPort,
  sandboxStatus,
  files,
  customHtmlPreview,
  onClearCustomPreview,
  previewError,
  onDismissError,
  onFixErrorWithAI,
  reloadNonce,
  onTriggerReload,
}) => {
  const [viewport, setViewport] = useState<ViewportMode>("desktop");
  const [pathInput, setPathInput] = useState("/");
  const [currentPath, setCurrentPath] = useState("/");

  const activeServer = useMemo(() => {
    if (servers.length === 0) return null;
    return servers.find((s) => s.port === activePort) ?? servers[0];
  }, [servers, activePort]);

  const fallbackSrcDoc = useMemo(() => {
    if (sandboxStatus !== "unsupported" && sandboxStatus !== "error") return null;
    const htmlKey =
      files["public/index.html"] !== undefined
        ? "public/index.html"
        : files["index.html"] !== undefined
        ? "index.html"
        : null;
    if (!htmlKey) return null;

    let html = files[htmlKey];
    const css = files["public/style.css"] ?? files["src/index.css"] ?? "";
    const js = files["public/app.js"] ?? "";

    if (css) {
      html = html.replace(
        /<link[^>]*style\.css[^>]*>/i,
        `<style>${css}</style>`
      );
    }
    if (js) {
      html = html.replace(
        /<script[^>]*app\.js[^>]*><\/script>/i,
        `<script type="module">${js}</script>`
      );
    }
    return html;
  }, [sandboxStatus, files]);

  const iframeSrc = useMemo(() => {
    if (!activeServer) return null;
    const base = activeServer.url.replace(/\/+$/, "");
    const cleanPath = currentPath.startsWith("/")
      ? currentPath
      : `/${currentPath}`;
    return `${base}${cleanPath}`;
  }, [activeServer, currentPath]);

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPath(pathInput.trim() || "/");
    onTriggerReload();
  };

  const frameWidth =
    viewport === "mobile"
      ? "390px"
      : viewport === "tablet"
      ? "768px"
      : "100%";

  return (
    <div className="flex flex-col h-full bg-[#0b0d12] min-w-0">
      {/* Browser chrome toolbar */}
      <div className="flex items-center gap-2 px-2.5 h-9 bg-[#0e1118] border-b border-white/[0.06] shrink-0">
        <button
          type="button"
          onClick={onTriggerReload}
          title="Reload preview"
          className="ide-btn p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>

        {customHtmlPreview ? (
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/25 truncate">
              {customHtmlPreview.title}
            </span>
            <button
              type="button"
              onClick={onClearCustomPreview}
              className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
              title="Return to dev server preview"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            {servers.length > 0 && (
              <select
                value={activeServer?.port ?? ""}
                onChange={(e) => onSelectPort(Number(e.target.value))}
                aria-label="Active preview port"
                className="bg-[#151924] text-emerald-300 border border-emerald-500/25 rounded px-1.5 py-1 text-[11px] font-mono outline-none"
              >
                {servers.map((s) => (
                  <option key={s.port} value={s.port}>
                    :{s.port}
                  </option>
                ))}
              </select>
            )}

            <form onSubmit={handleNavigate} className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 bg-[#151924] border border-white/[0.07] focus-within:border-indigo-500/60 rounded-md px-2 h-6 overflow-hidden">
                <Globe className="w-3 h-3 text-slate-500 shrink-0" />
                <input
                  type="text"
                  value={pathInput}
                  onChange={(e) => setPathInput(e.target.value)}
                  className="flex-1 min-w-0 w-full bg-transparent text-[11.5px] font-mono text-slate-200 outline-none truncate"
                  placeholder="/"
                  title={
                    activeServer
                      ? `http://localhost:${activeServer.port}${pathInput}`
                      : "Preview path"
                  }
                />
              </div>
            </form>
          </>
        )}

        {/* Responsive viewport buttons */}
        <div className="hidden md:flex items-center bg-[#151924] rounded-md p-0.5 border border-white/[0.06]">
          {(
            [
              { id: "desktop", icon: Monitor, label: "Desktop" },
              { id: "tablet", icon: Tablet, label: "Tablet (768px)" },
              { id: "mobile", icon: Smartphone, label: "Mobile (390px)" },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              title={label}
              onClick={() => setViewport(id)}
              className={`p-1 rounded transition-colors ${
                viewport === id
                  ? "bg-indigo-500/25 text-indigo-200"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>

        {iframeSrc && !customHtmlPreview && (
          <a
            href={iframeSrc}
            target="_blank"
            rel="noreferrer"
            title="Open preview in new tab"
            className="ide-btn p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {/* Forwarded preview runtime error banner */}
      {previewError && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-rose-500/10 border-b border-rose-500/25 text-[12px] text-rose-200 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="truncate font-mono text-[11.5px]">
              {previewError}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onFixErrorWithAI(previewError)}
              className="ide-btn inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/25 hover:bg-rose-500/35 text-rose-100 text-[11px] font-medium"
            >
              <Sparkles className="w-3 h-3" />
              Fix with AI
            </button>
            <button
              type="button"
              onClick={onDismissError}
              className="p-0.5 rounded hover:bg-white/10 text-rose-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Preview stage */}
      <div className="flex-1 min-h-0 flex items-center justify-center bg-[#080a0f] overflow-auto">
        {customHtmlPreview ? (
          <div style={{ width: frameWidth }} className="h-full">
            <iframe
              key={`wasm-html-${reloadNonce}`}
              srcDoc={customHtmlPreview.html}
              title={customHtmlPreview.title}
              sandbox="allow-scripts allow-forms"
              className="w-full h-full bg-white border-0"
            />
          </div>
        ) : iframeSrc ? (
          <div
            style={{ width: frameWidth }}
            className={`h-full transition-[width] duration-200 ${
              viewport !== "desktop"
                ? "border-x border-white/10 shadow-2xl"
                : ""
            }`}
          >
            <iframe
              key={`${iframeSrc}-${reloadNonce}`}
              src={iframeSrc}
              title="Code0 Live Preview"
              className="w-full h-full bg-white border-0"
              allow="cross-origin-isolated"
            />
          </div>
        ) : fallbackSrcDoc ? (
          <div style={{ width: frameWidth }} className="h-full">
            <iframe
              key={`static-${reloadNonce}`}
              srcDoc={fallbackSrcDoc}
              title="Static Preview Fallback"
              sandbox="allow-scripts allow-forms"
              className="w-full h-full bg-[#090b10] border-0"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center px-6 max-w-sm">
            {sandboxStatus === "booting" || sandboxStatus === "mounting" ? (
              <>
                <Loader2 className="w-7 h-7 text-indigo-400 animate-spin mb-3" />
                <p className="text-sm font-medium text-slate-200 mb-1">
                  {sandboxStatus === "booting"
                    ? "Booting in-browser WebContainer..."
                    : "Mounting workspace & starting dev server..."}
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  An isolated Node.js + WASM polyglot runtime is initializing in
                  your browser tab.
                </p>
              </>
            ) : (
              <>
                <div className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-3">
                  <Globe className="w-5 h-5 text-slate-400" />
                </div>
                <p className="text-sm font-medium text-slate-200 mb-1">
                  Ready for live output
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Start a dev server (e.g.{" "}
                  <code className="text-indigo-300">npm run dev</code>) or run a
                  PHP HTML script to see live rendered output here.
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
