"use client";

import { useState } from "react";
import Image from "next/image";
import * as Dialog from "@radix-ui/react-dialog";
import { FocusReturnContent } from "@scheniders/ui/focus-return";
import { X, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";

interface ReceiptZoomProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string;
  alt: string;
  onError: () => void;
}

/** A receipt photo over the page: whole at first, and one press closer to read the small print. */
export function ReceiptZoom({ open, onOpenChange, src, alt, onError }: ReceiptZoomProps) {
  const t = useT();
  const lang = useConsoleLang();
  const [close, setClose] = useState(false);
  const label = close ? t("Show all of it", "شوفها كلها") : t("Closer", "قرّب أكثر");
  const Icon = close ? ZoomOut : ZoomIn;
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setClose(false);
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <FocusReturnContent
          lang={lang}
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 flex h-[94vh] w-[min(94vw,56rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--background)] shadow-2xl outline-none"
        >
          <div className="flex items-center gap-2 border-b border-[var(--card-border)] px-4 py-2.5">
            <Dialog.Title className="name-dir min-w-0 flex-1 truncate text-sm font-semibold text-foreground" title={alt}>
              {alt}
            </Dialog.Title>
            <button
              type="button"
              onClick={() => setClose(!close)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--card-border)] px-3 py-1.5 text-[13px] font-semibold hover:bg-foreground/5"
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
            <Dialog.Close
              aria-label={t("Close", "سكّر")}
              className="shrink-0 rounded-lg p-1.5 text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-auto bg-foreground/[0.04]">
            <button
              type="button"
              aria-label={label}
              onClick={() => setClose(!close)}
              className={cn("block w-full", close ? "cursor-zoom-out" : "h-full cursor-zoom-in p-3")}
            >
              <Image
                src={src}
                alt=""
                width={900}
                height={1600}
                unoptimized
                onError={onError}
                className={close ? "h-auto w-full" : "h-full w-full object-contain"}
              />
            </button>
          </div>
        </FocusReturnContent>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
