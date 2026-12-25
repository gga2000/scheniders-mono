"use client";

/**
 * Native `<dialog>` zoom: `showModal()` gives focus trapping + Escape;
 * a click on the backdrop (the dialog element itself) closes; the page
 * scroll is locked while open. The image is laid out at twice the
 * viewport's smaller side inside a pan area that allows both scrolling
 * and pinch-zoom, so a phone can actually inspect the product. `at` opens
 * it on the spot that was tapped, given as shares of the photo.
 */

import Image from "next/image";
import { useCallback, useEffect, useRef } from "react";
import { isOptimizableImageHost } from "./image";
import { MaterialIcon } from "./primitives";

export function ZoomDialog({
  src,
  alt,
  open,
  onClose,
  closeLabel,
  at,
}: {
  src: string;
  alt: string;
  open: boolean;
  onClose: () => void;
  closeLabel: string;
  at?: { x: number; y: number };
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pan = useRef<HTMLDivElement>(null);
  const x = at?.x;
  const y = at?.y;

  const lookAt = useCallback(() => {
    const el = pan.current;
    if (!el || x === undefined || y === undefined) return;
    el.scrollTo(el.scrollWidth * x - el.clientWidth / 2, el.scrollHeight * y - el.clientHeight / 2);
  }, [x, y]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      lookAt();
      const prev = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      return () => {
        document.documentElement.style.overflow = prev;
      };
    }
    if (dialog.open) dialog.close();
    return undefined;
  }, [open, lookAt]);

  return (
    <dialog
      ref={ref}
      aria-label={alt}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-bk-ink/85"
    >
      {open && (
        <div className="relative h-full w-full">
          <div
            ref={pan}
            className="h-full w-full overflow-auto overscroll-contain [direction:ltr]"
            style={{ touchAction: "pan-x pan-y pinch-zoom" }}
          >
            <Image
              src={src}
              alt={alt}
              width={1600}
              height={1600}
              sizes="200vw"
              unoptimized={!isOptimizableImageHost(src)}
              onLoad={lookAt}
              className="block h-auto max-w-none"
              style={{ width: "200vmin" }}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="absolute end-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full shadow-md focus-visible:outline-none focus-visible:ring-2 ring-bk-focus"
            style={{
              backgroundColor: "var(--bk-surface, #ffffff)",
              color: "var(--bk-ink, #1a1a1a)",
            }}
          >
            <MaterialIcon name="close" />
          </button>
        </div>
      )}
    </dialog>
  );
}
