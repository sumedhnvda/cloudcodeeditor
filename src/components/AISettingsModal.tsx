import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  AI_PROVIDERS,
  clearStoredAIKeys,
  verifyAndFetchModels,
} from "../services/aiProviders";
import type { AIConfig, AIProviderId, DiscoveredModel } from "../types";

interface AISettingsModalProps {
  open: boolean;
  config: AIConfig;
  onClose: () => void;
  onSave: (next: AIConfig) => void;
}

function formatContextLen(tokens?: number): string | null {
  if (!tokens || tokens <= 0) return null;
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, "")}M ctx`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K ctx`;
  return `${tokens} ctx`;
}

export const AISettingsModal: React.FC<AISettingsModalProps> = ({
  open,
  config,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<AIConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyStatus, setVerifyStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Custom theme-matched searchable dropdown state
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [codingOnly, setCodingOnly] = useState(true);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setDraft(config);
      setVerifyStatus(null);
      setShowKey(false);
      setDropdownOpen(false);
      setModelSearch("");
      setCodingOnly(true);
    }
  }, [open, config]);

  // Close custom dropdown when clicking outside
  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [dropdownOpen]);

  const currentMeta =
    AI_PROVIDERS.find((p) => p.id === draft.provider) ?? AI_PROVIDERS[0];

  const discoveredForProvider: DiscoveredModel[] = useMemo(
    () => draft.discoveredModels[draft.provider] ?? [],
    [draft.discoveredModels, draft.provider]
  );

  const hasVerifiedModels = discoveredForProvider.length > 0;
  const selectedModelId = draft.models[draft.provider] ?? "";
  const selectedModelObj = discoveredForProvider.find(
    (m) => m.id === selectedModelId
  );

  const hasCodingSubset = useMemo(
    () => discoveredForProvider.some((m) => (m.codingPriority ?? 1) >= 2),
    [discoveredForProvider]
  );

  const visibleModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    let list = discoveredForProvider;
    if (codingOnly && hasCodingSubset && !q) {
      list = list.filter((m) => (m.codingPriority ?? 1) >= 2);
    }
    if (q) {
      list = list.filter(
        (m) =>
          m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)
      );
    }
    return list;
  }, [discoveredForProvider, modelSearch, codingOnly, hasCodingSubset]);

  if (!open) return null;

  const handleSelectProvider = (id: AIProviderId) => {
    setDraft((prev) => ({ ...prev, provider: id }));
    setVerifyStatus(null);
    setDropdownOpen(false);
    setModelSearch("");
  };

  const handleKeyChange = (nextKey: string) => {
    // Changing the API key invalidates the previous live model list until re-verified
    setDraft((prev) => ({
      ...prev,
      apiKeys: { ...prev.apiKeys, [prev.provider]: nextKey },
      models: { ...prev.models, [prev.provider]: "" },
      discoveredModels: { ...prev.discoveredModels, [prev.provider]: [] },
    }));
    setVerifyStatus(null);
    setDropdownOpen(false);
  };

  const handleBaseUrlChange = (nextUrl: string) => {
    setDraft((prev) => ({
      ...prev,
      customBaseUrl: nextUrl,
      models: { ...prev.models, custom: "" },
      discoveredModels: { ...prev.discoveredModels, custom: [] },
    }));
    setVerifyStatus(null);
    setDropdownOpen(false);
  };

  const handleVerifyAndFetch = async () => {
    setVerifying(true);
    setVerifyStatus(null);
    try {
      const models = await verifyAndFetchModels(
        draft.provider,
        draft.apiKeys[draft.provider] ?? "",
        draft.customBaseUrl
      );
      setDraft((prev) => {
        const currentSelected = prev.models[prev.provider];
        const stillValid = models.some((m) => m.id === currentSelected);
        return {
          ...prev,
          discoveredModels: {
            ...prev.discoveredModels,
            [prev.provider]: models,
          },
          models: {
            ...prev.models,
            [prev.provider]: stillValid ? currentSelected : models[0].id,
          },
        };
      });
      setVerifyStatus({
        ok: true,
        message: `Key verified — loaded ${models.length} available model${
          models.length === 1 ? "" : "s"
        } from ${currentMeta.shortName}.`,
      });
      setDropdownOpen(true);
    } catch (err) {
      setVerifyStatus({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : "Verification failed. Please check your API key.",
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  const handleClearKeys = () => {
    const clean = clearStoredAIKeys();
    setDraft(clean);
    onSave(clean);
    setDropdownOpen(false);
    setVerifyStatus({
      ok: true,
      message: "All API keys and cached models cleared from browser.",
    });
  };

  const canSave =
    hasVerifiedModels &&
    Boolean(selectedModelId.trim()) &&
    (draft.provider === "custom"
      ? Boolean(draft.customBaseUrl.trim())
      : Boolean(draft.apiKeys[draft.provider]?.trim()));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal w-full max-w-xl bg-[#121622] border border-white/10 rounded-2xl shadow-2xl overflow-visible"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
              <KeyRound className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                AI Provider &amp; API Keys (BYOK)
              </h2>
              <p className="text-xs text-slate-400">
                Verify your key to load live models directly from the provider
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.07]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Privacy note */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-500/[0.07] border border-emerald-500/20 text-xs text-emerald-200/90">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Zero backend: your key stays strictly in your browser{" "}
              <code className="text-emerald-300">localStorage</code> and fetches
              models directly from your chosen provider.
            </span>
          </div>

          {/* Step 1: Provider selector */}
          <div>
            <label className="block text-[11.5px] font-medium text-slate-400 mb-2">
              1. Choose Provider
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AI_PROVIDERS.map((p) => {
                const active = draft.provider === p.id;
                const ready =
                  Boolean(draft.models[p.id]?.trim()) &&
                  (p.id === "custom"
                    ? Boolean(draft.customBaseUrl.trim())
                    : Boolean(draft.apiKeys[p.id]?.trim()));
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectProvider(p.id)}
                    className={`ide-btn flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? "bg-indigo-500/18 border-indigo-400/60 text-indigo-100"
                        : "bg-[#171c2b] border-white/[0.07] text-slate-300 hover:border-white/20"
                    }`}
                  >
                    <span className="truncate">{p.shortName}</span>
                    {ready && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                        title="Verified & ready"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Base URL */}
          {currentMeta.supportsBaseUrl && (
            <div>
              <label className="block text-[11.5px] font-medium text-slate-400 mb-1.5">
                OpenAI-Compatible Base URL
              </label>
              <input
                type="url"
                value={draft.customBaseUrl}
                onChange={(e) => handleBaseUrlChange(e.target.value)}
                placeholder="http://localhost:11434/v1"
                className="w-full bg-[#0b0e16] border border-white/10 focus:border-indigo-500/70 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 outline-none"
              />
            </div>
          )}

          {/* Step 2: API Key + Verify button */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11.5px] font-medium text-slate-400">
                2. Enter &amp; Verify {currentMeta.name} API Key
              </label>
              <a
                href={currentMeta.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300"
              >
                Get API key
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? "text" : "password"}
                  value={draft.apiKeys[draft.provider] ?? ""}
                  onChange={(e) => handleKeyChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleVerifyAndFetch();
                    }
                  }}
                  placeholder={currentMeta.placeholder}
                  autoComplete="off"
                  className="w-full bg-[#0b0e16] border border-white/10 focus:border-indigo-500/70 rounded-lg pl-3 pr-9 py-2 text-xs font-mono text-slate-100 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  title={showKey ? "Hide key" : "Show key"}
                >
                  {showKey ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleVerifyAndFetch()}
                disabled={
                  verifying ||
                  (draft.provider !== "custom" &&
                    !draft.apiKeys[draft.provider]?.trim())
                }
                className="ide-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-indigo-500 hover:bg-indigo-400 text-white disabled:opacity-45 shrink-0"
              >
                {verifying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                {hasVerifiedModels ? "Refresh" : "Verify & Load"}
              </button>
            </div>
          </div>

          {verifyStatus && (
            <div
              className={`flex items-start gap-2 px-3 py-2 rounded-lg text-xs border ${
                verifyStatus.ok
                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-200"
                  : "bg-rose-500/10 border-rose-500/25 text-rose-200"
              }`}
            >
              {verifyStatus.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
              )}
              <span className="break-words">{verifyStatus.message}</span>
            </div>
          )}

          {/* Step 3: Live Model Selector (ONLY unlocked after key verification) */}
          <div ref={dropdownRef} className="relative">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11.5px] font-medium text-slate-400">
                3. Select Available Model
              </label>
              {hasVerifiedModels && (
                <span className="text-[10.5px] font-mono text-emerald-300">
                  {discoveredForProvider.length} live from API
                </span>
              )}
            </div>

            {!hasVerifiedModels ? (
              <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-[#0b0e16] border border-dashed border-white/10 text-xs text-slate-400">
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>
                  Verify your {currentMeta.shortName} API key first to fetch the
                  live models your account has access to.
                </span>
              </div>
            ) : (
              <>
                {/* Custom theme-matched trigger button */}
                <button
                  type="button"
                  onClick={() => setDropdownOpen((o) => !o)}
                  className="ide-btn w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#0b0e16] border border-white/10 hover:border-indigo-500/50 focus:border-indigo-500/70 text-left outline-none"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-100 truncate">
                        {selectedModelObj?.label ||
                          selectedModelId ||
                          "Choose a model..."}
                      </p>
                      {selectedModelObj &&
                        selectedModelObj.label !== selectedModelObj.id && (
                          <p className="text-[10.5px] font-mono text-slate-500 truncate">
                            {selectedModelObj.id}
                          </p>
                        )}
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                      dropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {/* Custom theme-matched searchable popover menu */}
                {dropdownOpen && (
                  <div className="mt-1.5 rounded-xl bg-[#121622] border border-white/10 shadow-2xl overflow-hidden">
                    {/* Search + filter pills */}
                    <div className="p-2 border-b border-white/[0.07] space-y-2 bg-[#0e1118]">
                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
                        <input
                          autoFocus
                          type="text"
                          value={modelSearch}
                          onChange={(e) => setModelSearch(e.target.value)}
                          placeholder={`Search ${discoveredForProvider.length} models...`}
                          className="w-full bg-[#0b0e16] border border-white/[0.08] focus:border-indigo-500/60 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none"
                        />
                      </div>

                      {hasCodingSubset && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setCodingOnly(true)}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                              codingOnly
                                ? "bg-indigo-500/20 text-indigo-200 border border-indigo-500/30"
                                : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.05] border border-transparent"
                            }`}
                          >
                            Coding &amp; Top
                          </button>
                          <button
                            type="button"
                            onClick={() => setCodingOnly(false)}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                              !codingOnly
                                ? "bg-indigo-500/20 text-indigo-200 border border-indigo-500/30"
                                : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.05] border border-transparent"
                            }`}
                          >
                            All Models ({discoveredForProvider.length})
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Scrollable options list */}
                    <div className="max-h-56 overflow-y-auto py-1">
                      {visibleModels.length === 0 ? (
                        <p className="px-3 py-4 text-center text-xs text-slate-500">
                          No models match &ldquo;{modelSearch}&rdquo;
                        </p>
                      ) : (
                        visibleModels.map((m) => {
                          const isSelected = m.id === selectedModelId;
                          const ctxLabel = formatContextLen(m.contextLength);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setDraft((prev) => ({
                                  ...prev,
                                  models: {
                                    ...prev.models,
                                    [prev.provider]: m.id,
                                  },
                                }));
                                setDropdownOpen(false);
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                                isSelected
                                  ? "bg-indigo-500/18 text-indigo-100"
                                  : "text-slate-200 hover:bg-white/[0.05]"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-medium truncate">
                                    {m.label}
                                  </span>
                                  {ctxLabel && (
                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400 shrink-0">
                                      {ctxLabel}
                                    </span>
                                  )}
                                </div>
                                {m.label !== m.id && (
                                  <p className="text-[10.5px] font-mono text-slate-500 truncate">
                                    {m.id}
                                  </p>
                                )}
                              </div>
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Agent behavior toggles */}
          <div className="pt-2 border-t border-white/[0.06] space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-slate-200">
                  Include full workspace context
                </p>
                <p className="text-[11px] text-slate-500">
                  Sends project files (up to 28 KB) so AI understands cross-file
                  edits
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.includeProjectContext}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    includeProjectContext: e.target.checked,
                  }))
                }
                className="accent-indigo-500 w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-slate-200">
                  Auto-apply file changes in Agent mode
                </p>
                <p className="text-[11px] text-slate-500">
                  Automatically write AI-generated files directly into your
                  workspace
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.autoApply}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    autoApply: e.target.checked,
                  }))
                }
                className="accent-indigo-500 w-4 h-4"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#0e1118] border-t border-white/[0.08] rounded-b-2xl">
          <button
            type="button"
            onClick={handleClearKeys}
            className="ide-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-rose-300 hover:bg-rose-500/15"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Keys
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="ide-btn px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/[0.07]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className="ide-btn px-4 py-1.5 rounded-lg text-xs font-medium bg-indigo-500 hover:bg-indigo-400 text-white shadow-sm disabled:opacity-40"
              title={
                canSave
                  ? "Save verified provider and selected model"
                  : "Verify your API key and select a model first"
              }
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
