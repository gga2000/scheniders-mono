"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@scheniders/shared";
import { DISPLAY, TEXT } from "./look";

/** A window that rises from the bottom of the phone. The browser's own dialog keeps focus in it, and Back or Escape closes it. */
export function Sheet({ open, title, close, onClose, children }: { open: boolean; title: string; close: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current;
    if (!dialog || !open) return;
    dialog.showModal();
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = before;
      dialog.close();
    };
  }, [open]);
  return (
    <dialog
      ref={box} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={cn("mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-[560px] overflow-y-auto overscroll-contain rounded-t-[28px] bg-white p-0 text-[#1d1715] backdrop:bg-[#1d1715]/60 motion-safe:animate-[bk-fade-up_240ms_ease-out_both]", TEXT)}
    >
      {open && (
        <>
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-white py-3 pl-5 pr-3">
            <h2 className={cn("text-[24px] font-bold leading-tight", DISPLAY)}>{title}</h2>
            <button type="button" aria-label={close} onClick={onClose} className="grid size-12 place-items-center rounded-full bg-[#f1ebdf]"><X className="size-5" strokeWidth={2.5} aria-hidden="true" /></button>
          </div>
          {children}
        </>
      )}
    </dialog>
  );
}
