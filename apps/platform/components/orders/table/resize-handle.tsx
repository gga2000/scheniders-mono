"use client";

import { cn } from "@/lib/utils";

/** Which side of its column a handle sits on; the pinned last column can only grow to the left. */
export type ResizeEdge = "left" | "right";

// Resize handle component
export const ResizeHandle = ({ columnKey, edge = "right", onResizeStart, onDoubleClick }: { columnKey: string; edge?: ResizeEdge; onResizeStart: (key: string, e: React.MouseEvent, edge: ResizeEdge) => void; onDoubleClick: (key: string) => void }) => (
    <div
        className={cn("absolute top-0 bottom-0 w-1 cursor-col-resize hover:bg-blue-400/50 active:bg-blue-500/50 z-10 group-hover:bg-gray-300/30 transition-colors", edge === "left" ? "left-0" : "right-0")}
        onMouseDown={(e) => onResizeStart(columnKey, e, edge)}
        onDoubleClick={(e) => { e.stopPropagation(); onDoubleClick(columnKey); }}
    />
);
