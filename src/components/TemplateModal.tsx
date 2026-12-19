import React from "react";
import { Boxes, Check, RotateCcw, X } from "lucide-react";
import { STARTER_TEMPLATES } from "../templates/starterTemplates";
import type { StarterTemplate } from "../types";

interface TemplateModalProps {
  open: boolean;
  currentTemplateId: string;
  onClose: () => void;
  onSelectTemplate: (template: StarterTemplate) => void;
}

export const TemplateModal: React.FC<TemplateModalProps> = ({
  open,
  currentTemplateId,
  onClose,
  onSelectTemplate,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal w-full max-w-2xl bg-[#121622] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
              <Boxes className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Sandbox Templates
              </h2>
              <p className="text-xs text-slate-400">
                Each template boots inside a fresh, isolated browser WebContainer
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

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {STARTER_TEMPLATES.map((tpl) => {
            const isActive = tpl.id === currentTemplateId;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onSelectTemplate(tpl);
                  onClose();
                }}
                className={`ide-btn text-left p-4 rounded-xl border transition-colors ${
                  isActive
                    ? "bg-indigo-500/12 border-indigo-500/45"
                    : "bg-[#171c2b] border-white/[0.07] hover:border-indigo-400/40 hover:bg-[#1b2133]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[13.5px] font-semibold text-slate-100">
                    {tpl.name}
                  </span>
                  <span className="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-white/[0.07] text-indigo-300">
                    {tpl.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed mb-3">
                  {tpl.description}
                </p>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{Object.keys(tpl.files).length} starter files</span>
                  {isActive ? (
                    <span className="inline-flex items-center gap-1 text-indigo-300 font-medium">
                      <RotateCcw className="w-3 h-3" />
                      Reset current
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <Check className="w-3 h-3 opacity-0" />
                      Load sandbox
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
