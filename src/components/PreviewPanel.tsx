import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ExternalLink,
  Globe,
  Home,
  Loader2,
  Monitor,
  Plus,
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
  customHtmlPreview: { title: string; html: string; nonce: number } | null;
  onClearCustomPreview: () => void;
  previewError: string | null;
  onDismissError: () => void;
  onFixErrorWithAI: (errorText: string) => void;
  reloadNonce: number;
  onTriggerReload: () => void;
}

type ViewportMode = "desktop" | "tablet" | "mobile";

interface BrowserTab {
  id: string;
  kind: "server" | "html";
  title: string;
  port: number | null;
  history: string[];
  historyIndex: number;
  htmlContent?: string;
  localReload: number;
}

function normalizeRoute(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "/";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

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
  const [tabs, setTabs] = useState<BrowserTab[]>([
    {
      id: "tab-main",
      kind: "server",
      title: "App",
      port: null,
      history: ["/"],
      historyIndex: 0,
      localReload: 0,
    },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>("tab-main");
  const [pathInput, setPathInput] = useState<string>("/");
  const [portMenuOpen, setPortMenuOpen] = useState(false);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  // Sync main server tab port when servers boot or change
  useEffect(() => {
    if (servers.length === 0) return;
    const defaultPort = activePort ?? servers[0].port;
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.kind !== "server") return tab;
        const portStillAlive =
          tab.port !== null && servers.some((s) => s.port === tab.port);
        if (!portStillAlive) {
          return {
            ...tab,
            port: defaultPort,
            title:
              tab.history[tab.historyIndex] === "/"
                ? `App :${defaultPort}`
                : `${tab.history[tab.historyIndex]}`,
          };
        }
        return tab;
      })
    );
  }, [servers, activePort]);

  // Open or update a dedicated HTML preview tab (e.g., when running PHP HTML)
  // without destroying the user's original dev-server tab!
  useEffect(() => {
    if (!customHtmlPreview) return;
    const htmlTabId = "tab-wasm-html";
    setTabs((prev) => {
      const existing = prev.find((t) => t.id === htmlTabId);
      if (existing) {
        return prev.map((t) =>
          t.id === htmlTabId
            ? {
                ...t,
                title: customHtmlPreview.title,
                htmlContent: customHtmlPreview.html,
                localReload: t.localReload + 1,
              }
            : t
        );
      }
      return [
        ...prev,
        {
          id: htmlTabId,
          kind: "html",
          title: customHtmlPreview.title,
          port: null,
          history: ["/"],
          historyIndex: 0,
          htmlContent: customHtmlPreview.html,
          localReload: 0,
        },
      ];
    });
    setActiveTabId(htmlTabId);
  }, [customHtmlPreview]);

  // Keep URL input synced when switching tabs or navigating back/forward
  useEffect(() => {
    if (activeTab.kind === "server") {
      setPathInput(activeTab.history[activeTab.historyIndex] ?? "/");
    } else {
      setPathInput(activeTab.title);
    }
  }, [activeTab]);

  const currentServer = useMemo(() => {
    if (servers.length === 0) return null;
    if (activeTab.kind === "server" && activeTab.port !== null) {
      return servers.find((s) => s.port === activeTab.port) ?? servers[0];
    }
    return servers.find((s) => s.port === activePort) ?? servers[0];
  }, [servers, activeTab, activePort]);

  const currentRoute = activeTab.history[activeTab.historyIndex] ?? "/";

  const iframeSrc = useMemo(() => {
    if (activeTab.kind !== "server" || !currentServer) return null;
    const base = currentServer.url.replace(/\/+$/, "");
    return `${base}${normalizeRoute(currentRoute)}`;
  }, [activeTab.kind, currentServer, currentRoute]);

  // Fallback static srcDoc if WebContainer cannot boot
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

  // Navigation actions
  const canGoBack =
    activeTab.kind === "server" && activeTab.historyIndex > 0;
  const canGoForward =
    activeTab.kind === "server" &&
    activeTab.historyIndex < activeTab.history.length - 1;

  const navigateActiveTab = (rawRoute: string) => {
    const nextRoute = normalizeRoute(rawRoute);
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== activeTab.id || tab.kind !== "server") return tab;
        const current = tab.history[tab.historyIndex];
        if (current === nextRoute) {
          return { ...tab, localReload: tab.localReload + 1 };
        }
        const nextHistory = [
          ...tab.history.slice(0, tab.historyIndex + 1),
          nextRoute,
        ];
        const portSuffix = tab.port ? `:${tab.port}` : "";
        return {
          ...tab,
          history: nextHistory,
          historyIndex: nextHistory.length - 1,
          title:
            nextRoute === "/"
              ? portSuffix
                ? `App ${portSuffix}`
                : "App"
              : nextRoute,
          localReload: tab.localReload + 1,
        };
      })
    );
  };

  const handleBack = () => {
    if (!canGoBack) return;
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== activeTab.id) return tab;
        const nextIdx = Math.max(0, tab.historyIndex - 1);
        const route = tab.history[nextIdx] ?? "/";
        const portSuffix = tab.port ? `:${tab.port}` : "";
        return {
          ...tab,
          historyIndex: nextIdx,
          title:
            route === "/" ? (portSuffix ? `App ${portSuffix}` : "App") : route,
        };
      })
    );
  };

  const handleForward = () => {
    if (!canGoForward) return;
    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== activeTab.id) return tab;
        const nextIdx = Math.min(tab.history.length - 1, tab.historyIndex + 1);
        const route = tab.history[nextIdx] ?? "/";
        const portSuffix = tab.port ? `:${tab.port}` : "";
        return {
          ...tab,
          historyIndex: nextIdx,
          title:
            route === "/" ? (portSuffix ? `App ${portSuffix}` : "App") : route,
        };
      })
    );
  };

  const handleHome = () => {
    if (activeTab.kind === "html") {
      const serverTab = tabs.find((t) => t.kind === "server");
      if (serverTab) setActiveTabId(serverTab.id);
      return;
    }
    navigateActiveTab("/");
  };

  const handleReloadActive = () => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeTab.id
          ? { ...tab, localReload: tab.localReload + 1 }
          : tab
      )
    );
    onTriggerReload();
  };

  const handleNewTab = () => {
    const port = currentServer?.port ?? activePort ?? null;
    const id = `tab-${Date.now()}`;
    const newTab: BrowserTab = {
      id,
      kind: "server",
      title: port ? `App :${port}` : "New Tab",
      port,
      history: ["/"],
      historyIndex: 0,
      localReload: 0,
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(id);
  };

  const handleCloseTab = (tabId: string) => {
    if (tabId === "tab-wasm-html") {
      onClearCustomPreview();
    }
    setTabs((prev) => {
      if (prev.length <= 1) return prev;
      const idx = prev.findIndex((t) => t.id === tabId);
      const next = prev.filter((t) => t.id !== tabId);
      if (activeTabId === tabId) {
        const fallback = next[Math.max(0, idx - 1)] ?? next[0];
        if (fallback) setActiveTabId(fallback.id);
      }
      return next;
    });
  };

  const handleChangeTabPort = (port: number) => {
    onSelectPort(port);
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === activeTab.id && tab.kind === "server"
          ? {
              ...tab,
              port,
              title:
                tab.history[tab.historyIndex] === "/"
                  ? `App :${port}`
                  : tab.history[tab.historyIndex],
              localReload: tab.localReload + 1,
            }
          : tab
      )
    );
  };

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab.kind !== "server") return;
    navigateActiveTab(pathInput);
  };

  const frameWidth =
    viewport === "mobile"
      ? "390px"
      : viewport === "tablet"
      ? "768px"
      : "100%";

  return (
    <div className="flex flex-col h-full bg-[#0b0d12] min-w-0">
      {/* Mini-Browser Tab Bar */}
      <div className="flex items-center gap-0.5 px-1.5 h-8 bg-[#0b0e15] border-b border-white/[0.06] overflow-x-auto shrink-0 select-none">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              title={
                tab.kind === "server"
                  ? `${tab.title} (${tab.history[tab.historyIndex]})`
                  : tab.title
              }
              className={`group flex items-center gap-1.5 h-6 px-2 rounded-md text-[11px] cursor-pointer max-w-[155px] shrink-0 transition-colors ${
                isActive
                  ? "bg-[#151924] text-slate-100 border border-white/[0.08]"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200 border border-transparent"
              }`}
            >
              <Globe
                className={`w-3 h-3 shrink-0 ${
                  tab.kind === "html"
                    ? "text-violet-400"
                    : isActive
                    ? "text-emerald-400"
                    : "text-slate-500"
                }`}
              />
              <span className="truncate font-medium">{tab.title}</span>
              {tabs.length > 1 && (
                <button
                  type="button"
                  aria-label={`Close ${tab.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseTab(tab.id);
                  }}
                  className="p-0.5 rounded opacity-60 group-hover:opacity-100 hover:bg-white/10 text-slate-400 hover:text-slate-100"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={handleNewTab}
          title="Open new preview tab"
          className="ide-btn p-1 rounded-md text-slate-400 hover:text-slate-100 hover:bg-white/[0.07] shrink-0 ml-0.5"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Browser Navigation Toolbar (Back, Forward, Reload, Home, Port, URL, Viewports) */}
      <div className="flex items-center gap-1 px-2 h-9 bg-[#0e1118] border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            disabled={!canGoBack}
            title="Back"
            className="ide-btn p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleForward}
            disabled={!canGoForward}
            title="Forward"
            className="ide-btn p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleReloadActive}
            title="Reload tab"
            className="ide-btn p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleHome}
            title="Go to root (/)"
            className="ide-btn p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeTab.kind === "server" && servers.length > 0 && (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setPortMenuOpen((o) => !o)}
              className="ide-btn inline-flex items-center gap-1 bg-[#151924] text-emerald-300 border border-emerald-500/25 rounded px-1.5 py-0.5 text-[11px] font-mono"
              title="Switch active preview port"
            >
              :{currentServer?.port}
              {servers.length > 1 && <ChevronDown className="w-3 h-3" />}
            </button>
            {portMenuOpen && servers.length > 1 && (
              <div className="absolute left-0 top-full mt-1 z-30 min-w-[92px] rounded-lg bg-[#121622] border border-white/10 shadow-xl py-1">
                {servers.map((s) => (
                  <button
                    key={s.port}
                    type="button"
                    onClick={() => {
                      handleChangeTabPort(s.port);
                      setPortMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-mono ${
                      s.port === currentServer?.port
                        ? "bg-indigo-500/18 text-emerald-300"
                        : "text-slate-300 hover:bg-white/[0.06]"
                    }`}
                  >
                    <span>:{s.port}</span>
                    {s.port === currentServer?.port && (
                      <Check className="w-3 h-3 text-emerald-400" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* URL bar */}
        <form onSubmit={handleSubmitUrl} className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 bg-[#151924] border border-white/[0.07] focus-within:border-indigo-500/60 rounded-md px-2 h-6 overflow-hidden">
            <input
              type="text"
              value={pathInput}
              readOnly={activeTab.kind === "html"}
              onChange={(e) => setPathInput(e.target.value)}
              className="flex-1 min-w-0 w-full bg-transparent text-[11.5px] font-mono text-slate-200 outline-none truncate"
              placeholder="/"
              title={
                activeTab.kind === "server" && currentServer
                  ? `http://localhost:${currentServer.port}${currentRoute}`
                  : activeTab.title
              }
            />
          </div>
        </form>

        {/* Responsive viewport buttons */}
        <div className="hidden lg:flex items-center bg-[#151924] rounded-md p-0.5 border border-white/[0.06] shrink-0">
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
              <Icon className="w-3 h-3" />
            </button>
          ))}
        </div>

        {iframeSrc && activeTab.kind === "server" && (
          <a
            href={iframeSrc}
            target="_blank"
            rel="opener"
            title="Open in new browser tab"
            className="ide-btn p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] shrink-0"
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
        {activeTab.kind === "html" && activeTab.htmlContent ? (
          <div style={{ width: frameWidth }} className="h-full">
            <iframe
              key={`${activeTab.id}-${activeTab.localReload}-${reloadNonce}`}
              srcDoc={activeTab.htmlContent}
              title={activeTab.title}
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
              key={`${activeTab.id}-${iframeSrc}-${activeTab.localReload}-${reloadNonce}`}
              src={iframeSrc}
              title={`Code0 Live Preview — ${activeTab.title}`}
              className="w-full h-full bg-white border-0"
              allow="cross-origin-isolated"
            />
          </div>
        ) : fallbackSrcDoc ? (
          <div style={{ width: frameWidth }} className="h-full">
            <iframe
              key={`static-${activeTab.localReload}-${reloadNonce}`}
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
                  PHP HTML script to view live output here.
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
