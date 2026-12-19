import React, { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type { FileMap, FileNode } from "../types";
import { buildFileTree, getFileAccentColor, normalizePath } from "../utils/fileUtils";

interface FileExplorerProps {
  files: FileMap;
  emptyDirs: string[];
  activeFile: string | null;
  dirtyFiles: Set<string>;
  onSelectFile: (path: string) => void;
  onCreateFile: (path: string) => void;
  onCreateFolder: (path: string) => void;
  onDeletePath: (path: string) => void;
  onRenamePath: (oldPath: string, newPath: string) => void;
  onUploadFiles: (uploaded: FileMap) => void;
  onSyncFromSandbox: () => void;
  onDownloadZip: () => void;
  isSyncing?: boolean;
  workspaceLabel?: string;
}

export const FileExplorer: React.FC<FileExplorerProps> = ({
  files,
  emptyDirs,
  activeFile,
  dirtyFiles,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onDeletePath,
  onRenamePath,
  onUploadFiles,
  onSyncFromSandbox,
  onDownloadZip,
  isSyncing = false,
  workspaceLabel = "Session VFS",
}) => {
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(["public", "src"])
  );
  const [filter, setFilter] = useState("");
  const [creating, setCreating] = useState<{
    type: "file" | "folder";
    parentDir: string;
  } | null>(null);
  const [createValue, setCreateValue] = useState("");
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const tree = useMemo(() => buildFileTree(files, emptyDirs), [files, emptyDirs]);

  const filteredFiles = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return null;
    return Object.keys(files)
      .filter((p) => p.toLowerCase().includes(q))
      .sort();
  }, [files, filter]);

  const toggleDir = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const startCreate = (type: "file" | "folder", parentDir = "") => {
    if (parentDir) {
      setExpanded((prev) => new Set(prev).add(parentDir));
    }
    setCreating({ type, parentDir });
    setCreateValue("");
  };

  const commitCreate = () => {
    if (!creating) return;
    const trimmed = normalizePath(createValue.trim());
    if (trimmed) {
      const fullPath = creating.parentDir
        ? `${creating.parentDir}/${trimmed}`
        : trimmed;
      if (creating.type === "file") {
        onCreateFile(fullPath);
      } else {
        onCreateFolder(fullPath);
        setExpanded((prev) => new Set(prev).add(fullPath));
      }
    }
    setCreating(null);
    setCreateValue("");
  };

  const commitRename = () => {
    if (!renamingPath) return;
    const newName = renameValue.trim();
    if (newName && !newName.includes("/")) {
      const parts = renamingPath.split("/");
      parts[parts.length - 1] = newName;
      const nextPath = parts.join("/");
      if (nextPath !== renamingPath) {
        onRenamePath(renamingPath, nextPath);
      }
    }
    setRenamingPath(null);
    setRenameValue("");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;
    const uploaded: FileMap = {};
    for (const file of Array.from(selected)) {
      const text = await file.text();
      uploaded[normalizePath(file.name)] = text;
    }
    onUploadFiles(uploaded);
    e.target.value = "";
  };

  const renderNode = (node: FileNode, depth: number) => {
    const isDir = node.type === "directory";
    const isOpen = expanded.has(node.path);
    const isActive = activeFile === node.path;
    const isDirty = dirtyFiles.has(node.path);
    const isRenaming = renamingPath === node.path;

    return (
      <div key={node.path}>
        <div
          style={{ paddingLeft: `${depth * 14 + 10}px` }}
          onClick={() => {
            if (isRenaming) return;
            if (isDir) toggleDir(node.path);
            else onSelectFile(node.path);
          }}
          className={`group flex items-center justify-between pr-2 py-[5px] text-[13px] cursor-pointer select-none transition-colors duration-100 ${
            isActive
              ? "bg-indigo-500/15 text-indigo-200 border-r-2 border-indigo-400"
              : "text-slate-300 hover:bg-white/[0.04] hover:text-slate-100"
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {isDir ? (
              <>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                )}
                {isOpen ? (
                  <FolderOpen className="w-4 h-4 text-indigo-400/90 shrink-0" />
                ) : (
                  <Folder className="w-4 h-4 text-indigo-400/75 shrink-0" />
                )}
              </>
            ) : (
              <>
                <span className="w-3.5 shrink-0" />
                <FileCode2
                  className={`w-3.5 h-3.5 shrink-0 ${getFileAccentColor(node.path)}`}
                />
              </>
            )}

            {isRenaming ? (
              <input
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitRename();
                  if (e.key === "Escape") setRenamingPath(null);
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full bg-[#0a0c12] text-slate-100 text-[12.5px] px-1.5 py-0.5 rounded border border-indigo-500/70 outline-none"
              />
            ) : (
              <span className="truncate font-normal">{node.name}</span>
            )}

            {isDirty && !isRenaming && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                title="Unsaved changes"
              />
            )}
          </div>

          {!isRenaming && (
            <div className="hidden group-hover:flex items-center gap-0.5 shrink-0 ml-1">
              {isDir && (
                <button
                  type="button"
                  title="New file inside folder"
                  onClick={(e) => {
                    e.stopPropagation();
                    startCreate("file", node.path);
                  }}
                  className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-slate-100"
                >
                  <FilePlus2 className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                title="Rename"
                onClick={(e) => {
                  e.stopPropagation();
                  setRenamingPath(node.path);
                  setRenameValue(node.name);
                }}
                className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-slate-100"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Delete"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeletePath(node.path);
                }}
                className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {isDir && isOpen && (
          <div>
            {creating && creating.parentDir === node.path && (
              <div
                style={{ paddingLeft: `${(depth + 1) * 14 + 14}px` }}
                className="pr-2 py-1"
              >
                <input
                  autoFocus
                  placeholder={
                    creating.type === "file" ? "filename.js" : "folder-name"
                  }
                  value={createValue}
                  onChange={(e) => setCreateValue(e.target.value)}
                  onBlur={commitCreate}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitCreate();
                    if (e.key === "Escape") setCreating(null);
                  }}
                  className="w-full bg-[#0a0c12] text-slate-100 text-[12.5px] px-2 py-1 rounded border border-indigo-500/70 outline-none"
                />
              </div>
            )}
            {node.children?.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="flex flex-col h-full bg-[#0e1118] border-r border-white/[0.06] select-none">
      {/* Header */}
      <div className="flex items-center justify-between px-3 h-9 border-b border-white/[0.06] shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Explorer
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="New File"
            onClick={() => startCreate("file", "")}
            className="ide-btn p-1.5 rounded hover:bg-white/[0.07] text-slate-400 hover:text-slate-100"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="New Folder"
            onClick={() => startCreate("folder", "")}
            className="ide-btn p-1.5 rounded hover:bg-white/[0.07] text-slate-400 hover:text-slate-100"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Upload local files"
            onClick={() => uploadInputRef.current?.click()}
            className="ide-btn p-1.5 rounded hover:bg-white/[0.07] text-slate-400 hover:text-slate-100"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Sync files from WebContainer"
            onClick={onSyncFromSandbox}
            className="ide-btn p-1.5 rounded hover:bg-white/[0.07] text-slate-400 hover:text-slate-100"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-indigo-400" : ""}`}
            />
          </button>
          <button
            type="button"
            title="Export project as ZIP"
            onClick={onDownloadZip}
            className="ide-btn p-1.5 rounded hover:bg-white/[0.07] text-slate-400 hover:text-slate-100"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
        <input
          ref={uploadInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileUpload}
        />
      </div>

      {/* Filter input */}
      <div className="px-2.5 py-2 border-b border-white/[0.05] shrink-0">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter files..."
            className="w-full bg-[#151924] text-slate-200 placeholder:text-slate-500 text-[12px] pl-8 pr-2.5 py-1.5 rounded-md border border-white/[0.06] focus:border-indigo-500/60 outline-none transition-colors"
          />
        </div>
      </div>

      {/* Tree */}
      <div className="flex-1 overflow-y-auto py-1.5">
        {creating && creating.parentDir === "" && (
          <div className="px-3 py-1">
            <input
              autoFocus
              placeholder={
                creating.type === "file" ? "path/to/file.js" : "folder-name"
              }
              value={createValue}
              onChange={(e) => setCreateValue(e.target.value)}
              onBlur={commitCreate}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitCreate();
                if (e.key === "Escape") setCreating(null);
              }}
              className="w-full bg-[#0a0c12] text-slate-100 text-[12.5px] px-2 py-1 rounded border border-indigo-500/70 outline-none"
            />
          </div>
        )}

        {filteredFiles ? (
          filteredFiles.length > 0 ? (
            filteredFiles.map((filePath) => (
              <button
                key={filePath}
                type="button"
                onClick={() => onSelectFile(filePath)}
                className={`w-full flex items-center gap-2 px-3 py-1.5 text-left text-[12.5px] transition-colors ${
                  activeFile === filePath
                    ? "bg-indigo-500/15 text-indigo-200"
                    : "text-slate-300 hover:bg-white/[0.04]"
                }`}
              >
                <FileCode2
                  className={`w-3.5 h-3.5 shrink-0 ${getFileAccentColor(filePath)}`}
                />
                <span className="truncate">{filePath}</span>
              </button>
            ))
          ) : (
            <p className="px-3 py-4 text-[12px] text-slate-500 text-center">
              No files match "{filter}"
            </p>
          )
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>

      {/* Footer info */}
      <div className="px-3 py-2 border-t border-white/[0.06] text-[11px] text-slate-500 flex items-center justify-between">
        <span className="tabular-nums">{Object.keys(files).length} files</span>
        <span className="truncate ml-2">{workspaceLabel}</span>
      </div>
    </aside>
  );
};
