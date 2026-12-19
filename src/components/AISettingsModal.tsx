import React, { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  AI_PROVIDERS,
  clearStoredAIKeys,
  testProviderConnection,
} from "../services/aiProviders";
import type { AIConfig, AIProviderId } from "../types";

interface AISettingsModalProps {
  open: boolean;
  config: AIConfig;
  onClose: () => void;
  onSave: (next: AIConfig) => void;
}

export const AISettingsModal: React.FC<AISettingsModalProps> = ({
  open,
  config,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<AIConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  React.useEffect(() => {
    if (open) {
      setDraft(config);
      setTestResult(null);
      setShowKey(false);
    }
  }, [open, config]);

  if (!open) return null;

  const currentMeta =
    AI_PROVIDERS.find((p) => p.id === draft.provider) ?? AI_PROVIDERS[0];

  const handleSelectProvider = (id: AIProviderId) => {
    setDraft((prev) => ({ ...prev, provider: id }));
    setTestResult(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const reply = await testProviderConnection(draft);
      setTestResult({ ok: true, message: `Connected: ${reply.slice(0, 60)}` });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : "Connection failed",
      });
    } finally {
      setTesting(false);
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
    setTestResult({ ok: true, message: "All API keys cleared from browser." });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal w-full max-w-xl bg-[#121622] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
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
                Bring your own key — stored locally in this browser only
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
              Zero backend server: your API key stays in{" "}
              <code className="text-emerald-300">localStorage</code> and talks
              directly from your browser to the chosen AI provider.
            </span>
          </div>

          {/* Provider selector */}
          <div>
            <label className="block text-[11.5px] font-medium text-slate-400 mb-2">
              Provider
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AI_PROVIDERS.map((p) => {
                const active = draft.provider === p.id;
                const hasKey = Boolean(draft.apiKeys[p.id]?.trim());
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
                    {hasKey && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                        title="Key saved"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Base URL if custom provider */}
          {currentMeta.supportsBaseUrl && (
            <div>
              <label className="block text-[11.5px] font-medium text-slate-400 mb-1.5">
                OpenAI-Compatible Base URL
              </label>
              <input
                type="url"
                value={draft.customBaseUrl}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    customBaseUrl: e.target.value,
                  }))
                }
                placeholder="http://localhost:11434/v1"
                className="w-full bg-[#0b0e16] border border-white/10 focus:border-indigo-500/70 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 outline-none"
              />
            </div>
          )}

          {/* API Key input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11.5px] font-medium text-slate-400">
                {currentMeta.name} API Key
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
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={draft.apiKeys[draft.provider] ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    apiKeys: {
                      ...prev.apiKeys,
                      [prev.provider]: e.target.value,
                    },
                  }))
                }
                placeholder={currentMeta.placeholder}
                autoComplete="off"
                className="w-full bg-[#0b0e16] border border-white/10 focus:border-indigo-500/70 rounded-lg pl-3 pr-10 py-2 text-xs font-mono text-slate-100 outline-none"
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
          </div>

          {/* Model selector + custom model override */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-medium text-slate-400 mb-1.5">
                Preset Model
              </label>
              <select
                value={
                  currentMeta.models.some(
                    (m) => m.id === draft.models[draft.provider]
                  )
                    ? draft.models[draft.provider]
                    : "__custom__"
                }
                onChange={(e) => {
                  if (e.target.value !== "__custom__") {
                    setDraft((prev) => ({
                      ...prev,
                      models: {
                        ...prev.models,
                        [prev.provider]: e.target.value,
                      },
                    }));
                  }
                }}
                className="w-full bg-[#0b0e16] border border-white/10 focus:border-indigo-500/70 rounded-lg px-2.5 py-2 text-xs text-slate-100 outline-none"
              >
                {currentMeta.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
                <option value="__custom__">Custom Model ID...</option>
              </select>
            </div>
            <div>
              <label className="block text-[11.5px] font-medium text-slate-400 mb-1.5">
                Model ID
              </label>
              <input
                type="text"
                value={draft.models[draft.provider] ?? ""}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    models: {
                      ...prev.models,
                      [prev.provider]: e.target.value,
                    },
                  }))
                }
                className="w-full bg-[#0b0e16] border border-white/10 focus:border-indigo-500/70 rounded-lg px-3 py-2 text-xs font-mono text-slate-100 outline-none"
              />
            </div>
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
                  Automatically write AI-generated files directly into the
                  sandbox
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

          {testResult && (
            <div
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs border ${
                testResult.ok
                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-200"
                  : "bg-rose-500/10 border-rose-500/25 text-rose-200"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{testResult.message}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#0e1118] border-t border-white/[0.08]">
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
              onClick={handleTest}
              disabled={testing}
              className="ide-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/10 disabled:opacity-50"
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Test Connection
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="ide-btn px-4 py-1.5 rounded-lg text-xs font-medium bg-indigo-500 hover:bg-indigo-400 text-white shadow-sm"
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
