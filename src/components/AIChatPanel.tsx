import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  CheckCheck,
  Copy,
  FileCode2,
  GraduationCap,
  KeyRound,
  Play,
  Send,
  Settings2,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  User,
} from "lucide-react";
import {
  AI_PROVIDERS,
  isProviderConfigured,
} from "../services/aiProviders";
import type { AIAction, AIConfig, ChatMessage } from "../types";

interface AIChatPanelProps {
  config: AIConfig;
  messages: ChatMessage[];
  isGenerating: boolean;
  activeFile: string | null;
  draftPrompt: string;
  onDraftPromptChange: (val: string) => void;
  onSendMessage: (prompt: string) => void;
  onStopGeneration: () => void;
  onClearChat: () => void;
  onToggleMode: (mode: "agent" | "mentor") => void;
  onOpenSettings: () => void;
  onApplyAction: (messageId: string, action: AIAction) => void;
  onApplyAllActions: (messageId: string) => void;
}

const QUICK_PROMPTS = [
  "Add dark/light theme toggle to the app",
  "Build a Pomodoro timer widget in the UI",
  "Explain how this workspace works",
  "Add a new REST endpoint and wire it to the frontend",
];

function renderMessageText(text: string, onCopy: (code: string) => void) {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("```") && part.endsWith("```")) {
      const inner = part.slice(3, -3);
      const firstNewline = inner.indexOf("\n");
      const lang =
        firstNewline > -1 ? inner.slice(0, firstNewline).trim() : "";
      const code =
        firstNewline > -1 ? inner.slice(firstNewline + 1) : inner.trim();

      return (
        <div
          key={idx}
          className="my-2 rounded-lg overflow-hidden border border-white/[0.08] bg-[#0a0c12]"
        >
          <div className="flex items-center justify-between px-2.5 py-1 bg-white/[0.03] border-b border-white/[0.06] text-[10.5px] text-slate-400">
            <span className="font-mono">{lang || "code"}</span>
            <button
              type="button"
              onClick={() => onCopy(code)}
              className="inline-flex items-center gap-1 hover:text-slate-100"
            >
              <Copy className="w-3 h-3" />
              Copy
            </button>
          </div>
          <pre className="p-2.5 overflow-x-auto text-[11.5px] leading-relaxed font-mono text-slate-200">
            <code>{code}</code>
          </pre>
        </div>
      );
    }

    return (
      <div
        key={idx}
        className="whitespace-pre-wrap break-words leading-relaxed"
      >
        {part}
      </div>
    );
  });
}

export const AIChatPanel: React.FC<AIChatPanelProps> = ({
  config,
  messages,
  isGenerating,
  activeFile,
  draftPrompt,
  onDraftPromptChange,
  onSendMessage,
  onStopGeneration,
  onClearChat,
  onToggleMode,
  onOpenSettings,
  onApplyAction,
  onApplyAllActions,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [expandedActionId, setExpandedActionId] = useState<string | null>(null);

  const configured = isProviderConfigured(config);
  const providerMeta =
    AI_PROVIDERS.find((p) => p.id === config.provider) ?? AI_PROVIDERS[0];

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftPrompt.trim();
    if (!trimmed || isGenerating) return;
    onSendMessage(trimmed);
  };

  const handleCopy = (code: string) => {
    void navigator.clipboard.writeText(code);
  };

  return (
    <aside className="flex flex-col h-full bg-[#0e1118] border-l border-white/[0.06] min-w-0">
      {/* Header */}
      <div className="flex items-center justify-between px-3 h-9 border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <span className="text-[11.5px] font-semibold uppercase tracking-wider text-slate-200 whitespace-nowrap">
            AI
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Agent vs Mentor switcher */}
          <div className="flex items-center bg-[#151924] rounded-md p-0.5 border border-white/[0.06]">
            <button
              type="button"
              onClick={() => onToggleMode("agent")}
              title="Agent mode: directly writes files and runs commands"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors ${
                config.mode === "agent"
                  ? "bg-indigo-500/25 text-indigo-200"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Bot className="w-3 h-3" />
              Agent
            </button>
            <button
              type="button"
              onClick={() => onToggleMode("mentor")}
              title="Mentor mode: guides you with hints & explanations"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors ${
                config.mode === "mentor"
                  ? "bg-amber-500/20 text-amber-200"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <GraduationCap className="w-3 h-3" />
              Mentor
            </button>
          </div>

          <button
            type="button"
            onClick={onClearChat}
            title="Clear conversation"
            className="ide-btn p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="Configure AI API Key & Model"
            className="ide-btn p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Active provider / BYOK status strip */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#121622] border-b border-white/[0.05] text-[11px] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              configured ? "bg-emerald-400" : "bg-amber-400"
            }`}
          />
          <span className="text-slate-300 font-medium truncate">
            {providerMeta.shortName}
          </span>
          <span className="text-slate-500 font-mono truncate">
            {config.models[config.provider] || "Verify key to pick model"}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="text-indigo-400 hover:text-indigo-300 font-medium shrink-0 ml-2"
        >
          {configured ? "Switch model" : "Add API key"}
        </button>
      </div>

      {/* Messages area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-3"
      >
        {!configured && messages.length === 0 && (
          <div className="p-3.5 rounded-xl bg-indigo-500/[0.08] border border-indigo-500/25 space-y-2.5">
            <div className="flex items-center gap-2 text-indigo-200 font-medium text-xs">
              <KeyRound className="w-4 h-4 text-indigo-400 shrink-0" />
              Bring Your Own AI Key
            </div>
            <p className="text-[11.5px] text-slate-300/90 leading-relaxed">
              Connect OpenAI, Claude, Gemini, OpenRouter, or local Ollama. Your
              key stays strictly inside your browser and lets the AI create
              files, fix bugs, and install npm packages right in this sandbox.
            </p>
            <button
              type="button"
              onClick={onOpenSettings}
              className="ide-btn w-full py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-medium"
            >
              Configure API Key
            </button>
          </div>
        )}

        {messages.length === 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold px-0.5">
              Try asking
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onDraftPromptChange(q)}
                  className="ide-btn text-left px-2.5 py-2 rounded-lg bg-[#151924] hover:bg-[#1b2131] border border-white/[0.06] text-[12px] text-slate-300 hover:text-slate-100"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const hasUnapplied = Boolean(
            msg.actions?.some(
              (a) =>
                (a.type === "write_file" || a.type === "delete_file") &&
                !a.applied
            )
          );

          return (
            <div
              key={msg.id}
              className={`rounded-xl p-3 text-[12.5px] border ${
                isUser
                  ? "bg-indigo-500/12 border-indigo-500/25 text-slate-100"
                  : "bg-[#141824] border-white/[0.07] text-slate-200"
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  {isUser ? (
                    <>
                      <User className="w-3.5 h-3.5 text-indigo-300" />
                      <span className="text-indigo-200">You</span>
                    </>
                  ) : (
                    <>
                      <Bot className="w-3.5 h-3.5 text-cyan-400" />
                      <span className="text-cyan-200">
                        {config.mode === "mentor" ? "Mentor" : "Code0 AI"}
                      </span>
                    </>
                  )}
                </div>
                {msg.isStreaming && (
                  <span className="text-[10px] text-indigo-300 animate-pulse">
                    streaming...
                  </span>
                )}
              </div>

              {msg.error ? (
                <div className="text-rose-300 text-xs bg-rose-500/10 border border-rose-500/25 rounded-lg p-2.5">
                  {msg.error}
                </div>
              ) : (
                <div className="space-y-2">
                  {msg.content && renderMessageText(msg.content, handleCopy)}
                </div>
              )}

              {/* Executable sandbox actions */}
              {msg.actions && msg.actions.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-white/[0.07] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      Sandbox Actions ({msg.actions.length})
                    </span>
                    {hasUnapplied && !msg.isStreaming && (
                      <button
                        type="button"
                        onClick={() => onApplyAllActions(msg.id)}
                        className="ide-btn inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-medium"
                      >
                        <CheckCheck className="w-3 h-3" />
                        Apply All
                      </button>
                    )}
                  </div>

                  {msg.actions.map((action) => {
                    const isExpanded = expandedActionId === action.id;
                    if (action.type === "run_command") {
                      return (
                        <div
                          key={action.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#0b0e16] border border-white/[0.07]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <code className="text-[11.5px] text-emerald-200 truncate">
                              {action.command}
                            </code>
                          </div>
                          <button
                            type="button"
                            onClick={() => onApplyAction(msg.id, action)}
                            className="ide-btn inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 shrink-0"
                          >
                            <Play className="w-2.5 h-2.5 fill-current" />
                            {action.executed ? "Run Again" : "Run"}
                          </button>
                        </div>
                      );
                    }

                    if (action.type === "delete_file") {
                      return (
                        <div
                          key={action.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#0b0e16] border border-rose-500/20"
                        >
                          <span className="text-[11.5px] font-mono text-rose-300 truncate">
                            Delete {action.path}
                          </span>
                          <button
                            type="button"
                            disabled={action.applied}
                            onClick={() => onApplyAction(msg.id, action)}
                            className="ide-btn px-2 py-1 rounded text-[11px] font-medium bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 disabled:opacity-50"
                          >
                            {action.applied ? "Deleted" : "Delete"}
                          </button>
                        </div>
                      );
                    }

                    const lineCount = action.content.split("\n").length;
                    return (
                      <div
                        key={action.id}
                        className="rounded-lg bg-[#0b0e16] border border-white/[0.07] overflow-hidden"
                      >
                        <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedActionId(isExpanded ? null : action.id)
                            }
                            className="flex items-center gap-2 min-w-0 text-left"
                          >
                            <FileCode2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                            <span className="text-[11.5px] font-mono text-slate-200 truncate">
                              {action.path}
                            </span>
                            <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                              {lineCount}L
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onApplyAction(msg.id, action)}
                            className={`ide-btn inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium shrink-0 ${
                              action.applied
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200"
                            }`}
                          >
                            {action.applied ? (
                              <>
                                <Check className="w-3 h-3" />
                                Applied
                              </>
                            ) : (
                              "Apply"
                            )}
                          </button>
                        </div>
                        {isExpanded && (
                          <pre className="max-h-52 overflow-auto p-2.5 border-t border-white/[0.06] text-[11px] font-mono text-slate-300 bg-[#080a10]">
                            {action.content}
                          </pre>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-white/[0.06] bg-[#0b0d12] shrink-0"
      >
        {activeFile && (
          <div className="flex items-center justify-between mb-1.5 px-1 text-[10.5px] text-slate-500">
            <span className="truncate">
              Context:{" "}
              <span className="text-slate-300 font-mono">{activeFile}</span>
              {config.includeProjectContext ? " + workspace" : ""}
            </span>
          </div>
        )}
        <div className="relative rounded-xl bg-[#141824] border border-white/[0.08] focus-within:border-indigo-500/60 transition-colors">
          <textarea
            rows={3}
            value={draftPrompt}
            onChange={(e) => onDraftPromptChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (draftPrompt.trim() && !isGenerating) {
                  onSendMessage(draftPrompt.trim());
                }
              }
            }}
            placeholder={
              configured
                ? config.mode === "agent"
                  ? "Describe a feature to build, file to edit, or bug to fix..."
                  : "Ask a question for hints and explanations..."
                : "Add an API key above, or draft your prompt..."
            }
            className="w-full resize-none bg-transparent px-3 pt-2.5 pb-9 text-[12.5px] text-slate-100 placeholder:text-slate-500 outline-none"
          />
          <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGeneration}
                className="ide-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-medium"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draftPrompt.trim()}
                className="ide-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white text-xs font-medium"
              >
                <Send className="w-3 h-3" />
                Send
              </button>
            )}
          </div>
        </div>
      </form>
    </aside>
  );
};
