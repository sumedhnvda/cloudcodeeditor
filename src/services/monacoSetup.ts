import * as monaco from "monaco-editor";
import { loader } from "@monaco-editor/react";
import editorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import jsonWorker from "monaco-editor/esm/vs/language/json/json.worker?worker";
import cssWorker from "monaco-editor/esm/vs/language/css/css.worker?worker";
import htmlWorker from "monaco-editor/esm/vs/language/html/html.worker?worker";
import tsWorker from "monaco-editor/esm/vs/language/typescript/ts.worker?worker";

let initialized = false;

export function initMonacoLocally(): void {
  if (initialized) return;
  initialized = true;

  (self as unknown as { MonacoEnvironment?: unknown }).MonacoEnvironment = {
    getWorker(_: string, label: string) {
      if (label === "json") return new jsonWorker();
      if (label === "css" || label === "scss" || label === "less") {
        return new cssWorker();
      }
      if (label === "html" || label === "handlebars" || label === "razor") {
        return new htmlWorker();
      }
      if (label === "typescript" || label === "javascript") {
        return new tsWorker();
      }
      return new editorWorker();
    },
  };

  loader.config({ monaco });

  // Define a refined custom dark theme matching Code0's palette
  monaco.editor.defineTheme("code0-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "64748b", fontStyle: "italic" },
      { token: "keyword", foreground: "a78bfa" },
      { token: "string", foreground: "34d399" },
      { token: "number", foreground: "fbbf24" },
      { token: "type", foreground: "38bdf8" },
      { token: "identifier", foreground: "e2e8f0" },
      { token: "function", foreground: "60a5fa" },
    ],
    colors: {
      "editor.background": "#0d1017",
      "editor.foreground": "#e2e8f0",
      "editor.lineHighlightBackground": "#161b26",
      "editorLineNumber.foreground": "#475569",
      "editorLineNumber.activeForeground": "#94a3b8",
      "editor.selectionBackground": "#4f46e540",
      "editor.inactiveSelectionBackground": "#4f46e522",
      "editorCursor.foreground": "#818cf8",
      "editorIndentGuide.background1": "#1e2433",
      "editorIndentGuide.activeBackground1": "#334155",
      "editorGutter.background": "#0d1017",
      "editorWidget.background": "#121622",
      "editorWidget.border": "#262d40",
      "minimap.background": "#0d1017",
    },
  });

  monaco.editor.defineTheme("code0-light", {
    base: "vs",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#ffffff",
      "editor.lineHighlightBackground": "#f8fafc",
      "editorLineNumber.foreground": "#94a3b8",
      "editorLineNumber.activeForeground": "#334155",
      "editorGutter.background": "#ffffff",
    },
  });
}
