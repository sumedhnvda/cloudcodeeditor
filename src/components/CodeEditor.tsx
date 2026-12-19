import React, { useRef } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import {
  FileCode2,
  Loader2,
  Play,
  Save,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import type { EditorCursor, FileMap } from "../types";
import { getFileAccentColor, getMonacoLanguage } from "../utils/fileUtils";
import { getRunnableLabel } from "../services/wasmRuntimes";

interface CodeEditorProps {
  files: FileMap;
  openTabs: string[];
  activeFile: string | null;
  dirtyFiles: Set<string>;
  theme: "dark" | "light";
  autoSave: boolean;
  isRunningFile: boolean;
  onToggleAutoSave: () => void;
  onRunActiveFile: (path: string) => void;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onChangeContent: (path: string, value: string) => void;
  onSaveFile: (path: string) => void;
  onCursorChange: (cursor: EditorCursor) => void;
  onAskAIWithFile: (path: string, selectedText?: string) => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  files,
  openTabs,
  activeFile,
  dirtyFiles,
  theme,
  autoSave,
  isRunningFile,
  onToggleAutoSave,
  onRunActiveFile,
  onSelectTab,
  onCloseTab,
  onChangeContent,
  onSaveFile,
  onCursorChange,
  onAskAIWithFile,
}) => {
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const activeFileRef = useRef<string | null>(activeFile);
  activeFileRef.current = activeFile;

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      if (activeFileRef.current) {
        onSaveFile(activeFileRef.current);
      }
    });

    editor.onDidChangeCursorPosition((e) => {
      onCursorChange({
        line: e.position.lineNumber,
        column: e.position.column,
      });
    });
  };

  const handleFormat = () => {
    editorRef.current?.getAction("editor.action.formatDocument")?.run();
  };

  const handleAskAI = () => {
    if (!activeFile) return;
    const editor = editorRef.current;
    const selection = editor?.getSelection();
    const selectedText =
      selection && !selection.isEmpty()
        ? editor?.getModel()?.getValueInRange(selection)
        : undefined;
    onAskAIWithFile(activeFile, selectedText);
  };

  const content = activeFile ? files[activeFile] ?? "" : "";
  const isDirty = activeFile ? dirtyFiles.has(activeFile) : false;
  const runLabel = getRunnableLabel(activeFile);

  return (
    <div className="flex flex-col h-full bg-[#0d1017] min-w-0">
      {/* Tabs bar */}
      <div className="flex items-center h-9 bg-[#0e1118] border-b border-white/[0.06] overflow-x-auto shrink-0">
        {openTabs.map((tabPath) => {
          const isActive = tabPath === activeFile;
          const tabDirty = dirtyFiles.has(tabPath);
          const fileName = tabPath.split("/").pop() ?? tabPath;
          return (
            <div
              key={tabPath}
              onClick={() => onSelectTab(tabPath)}
              title={tabPath}
              className={`group flex items-center gap-2 h-full px-3 text-[12.5px] cursor-pointer border-r border-white/[0.05] shrink-0 transition-colors ${
                isActive
                  ? "bg-[#0d1017] text-slate-100 border-t-2 border-t-indigo-400"
                  : "text-slate-400 hover:bg-white/[0.03] hover:text-slate-200 border-t-2 border-t-transparent"
              }`}
            >
              <FileCode2
                className={`w-3.5 h-3.5 shrink-0 ${getFileAccentColor(tabPath)}`}
              />
              <span className="max-w-[140px] truncate">{fileName}</span>
              {tabDirty ? (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
              ) : null}
              <button
                type="button"
                aria-label={`Close ${fileName}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tabPath);
                }}
                className="p-0.5 rounded opacity-60 group-hover:opacity-100 hover:bg-white/10 text-slate-400 hover:text-slate-100"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Breadcrumbs & editor actions */}
      {activeFile && (
        <div className="flex items-center justify-between gap-2 px-3 h-8 bg-[#0d1017] border-b border-white/[0.05] text-[12px] shrink-0 overflow-hidden">
          <div className="flex items-center gap-1.5 text-slate-400 truncate min-w-0">
            {activeFile.split("/").map((seg, idx, arr) => (
              <React.Fragment key={`${seg}-${idx}`}>
                <span
                  className={
                    idx === arr.length - 1
                      ? "text-slate-200 font-medium truncate"
                      : "text-slate-500 shrink-0"
                  }
                >
                  {seg}
                </span>
                {idx < arr.length - 1 && (
                  <span className="text-slate-600">/</span>
                )}
              </React.Fragment>
            ))}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {runLabel && (
              <button
                type="button"
                onClick={() => onRunActiveFile(activeFile)}
                disabled={isRunningFile}
                className="ide-btn inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 disabled:opacity-50 whitespace-nowrap"
                title={`Execute ${activeFile}`}
              >
                {isRunningFile ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Play className="w-2.5 h-2.5 fill-current" />
                )}
                {runLabel}
              </button>
            )}
            <button
              type="button"
              onClick={handleAskAI}
              className="ide-btn inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 whitespace-nowrap"
              title="Ask AI about this file or selection"
            >
              <Sparkles className="w-3 h-3" />
              Ask AI
            </button>
            <button
              type="button"
              onClick={handleFormat}
              className="ide-btn hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
              title="Format document"
            >
              <Wand2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onToggleAutoSave}
              className={`ide-btn inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-medium border whitespace-nowrap ${
                autoSave
                  ? "bg-indigo-500/12 border-indigo-500/25 text-indigo-300"
                  : "bg-transparent border-white/[0.08] text-slate-500 hover:text-slate-300"
              }`}
              title={
                autoSave
                  ? "Auto-Save is ON (click to disable)"
                  : "Auto-Save is OFF (click to enable)"
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  autoSave ? "bg-emerald-400" : "bg-slate-500"
                }`}
              />
              Auto
            </button>
            <button
              type="button"
              onClick={() => onSaveFile(activeFile)}
              className={`ide-btn inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                isDirty
                  ? "text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]"
              }`}
              title="Save now (Cmd/Ctrl+S)"
            >
              <Save className="w-3 h-3" />
              {isDirty ? (autoSave ? "Saving" : "Save") : "Saved"}
            </button>
          </div>
        </div>
      )}

      {/* Editor surface */}
      <div className="flex-1 min-h-0 relative">
        {activeFile ? (
          <Editor
            path={activeFile}
            language={getMonacoLanguage(activeFile)}
            value={content}
            theme={theme === "dark" ? "code0-dark" : "code0-light"}
            onMount={handleMount}
            onChange={(val) => onChangeContent(activeFile, val ?? "")}
            options={{
              fontFamily:
                '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: 13,
              lineHeight: 20,
              fontLigatures: true,
              minimap: { enabled: false },
              glyphMargin: false,
              lineNumbersMinChars: 3,
              scrollBeyondLastLine: false,
              smoothScrolling: true,
              cursorBlinking: "smooth",
              cursorSmoothCaretAnimation: "on",
              tabSize: 2,
              automaticLayout: true,
              padding: { top: 12, bottom: 16 },
              bracketPairColorization: { enabled: true },
              guides: { bracketPairs: true, indentation: true },
              renderWhitespace: "selection",
            }}
          />
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 select-none">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mb-4">
              <FileCode2 className="w-6 h-6 text-indigo-400" />
            </div>
            <h3 className="text-sm font-medium text-slate-200 mb-1">
              No file open
            </h3>
            <p className="text-xs text-slate-500 max-w-xs leading-relaxed mb-4">
              Select a file from the Explorer or press{" "}
              <kbd className="px-1.5 py-0.5 rounded bg-white/[0.07] text-slate-300 font-mono text-[11px]">
                Ctrl/⌘ P
              </kbd>{" "}
              to quick-open any file.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
