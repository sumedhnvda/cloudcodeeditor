import React, { useCallback, useRef } from "react";

interface ResizeHandleProps {
  direction: "horizontal" | "vertical";
  onResize: (delta: number) => void;
  className?: string;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  direction,
  onResize,
  className = "",
}) => {
  const lastPosRef = useRef<number>(0);
  const draggingRef = useRef<boolean>(false);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      draggingRef.current = true;
      lastPosRef.current = direction === "horizontal" ? e.clientX : e.clientY;
      e.currentTarget.setPointerCapture(e.pointerId);
      document.body.classList.add("is-resizing");
    },
    [direction]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      const currentPos = direction === "horizontal" ? e.clientX : e.clientY;
      const delta = currentPos - lastPosRef.current;
      if (delta !== 0) {
        lastPosRef.current = currentPos;
        onResize(delta);
      }
    },
    [direction, onResize]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Already released
    }
    document.body.classList.remove("is-resizing");
  }, []);

  const isH = direction === "horizontal";

  return (
    <div
      role="separator"
      aria-orientation={isH ? "vertical" : "horizontal"}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`group relative z-20 shrink-0 select-none ${
        isH ? "w-[4px] cursor-col-resize" : "h-[4px] cursor-row-resize"
      } ${className}`}
    >
      <div
        className={`absolute inset-0 bg-white/[0.06] transition-colors duration-150 group-hover:bg-indigo-500/60 group-active:bg-indigo-400 ${
          isH ? "w-[1px] left-[1.5px] group-hover:w-[2px] group-hover:left-[1px]" : "h-[1px] top-[1.5px] group-hover:h-[2px] group-hover:top-[1px]"
        }`}
      />
    </div>
  );
};
