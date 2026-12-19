import React, { useEffect, useMemo, useState } from "react";
import { FileCode2, Search } from "lucide-react";
import { getFileAccentColor } from "../utils/fileUtils";

interface QuickOpenModalProps {
  open: boolean;
  filePaths: string[];
  onClose: () => void;
  onSelect: (path: string) => void;
}

export const QuickOpenModal: React.FC<QuickOpenModalProps> = ({
  open,
  filePaths,
  onClose,
  onSelect,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...filePaths].sort();
    if (!q) return sorted;
    return sorted.filter((p) => p.toLowerCase().includes(q));
  }, [filePaths, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg mx-4 bg-[#121622] border border-white/10 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-3.5 h-11 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(i + 1, matches.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(i - 1, 0));
              }
              if (e.key === "Enter" && matches[selectedIndex]) {
                onSelect(matches[selectedIndex]);
                onClose();
              }
            }}
            placeholder="Jump to file..."
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 outline-none"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.07] text-slate-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto py-1.5">
          {matches.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-500">
              No matching files found
            </p>
          ) : (
            matches.map((filePath, idx) => (
              <button
                key={filePath}
                type="button"
                onClick={() => {
                  onSelect(filePath);
                  onClose();
                }}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-[13px] ${
                  idx === selectedIndex
                    ? "bg-indigo-500/20 text-indigo-100"
                    : "text-slate-300"
                }`}
              >
                <FileCode2
                  className={`w-4 h-4 shrink-0 ${getFileAccentColor(filePath)}`}
                />
                <span className="truncate font-mono text-[12.5px]">
                  {filePath}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
