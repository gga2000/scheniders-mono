"use client";

// =====================================================================
// pdp_gallery — look "stage": the photo, as large as the screen
// =====================================================================
// A tap on the big photo lifts it off the page: the whole product first, on
// the shop's own ground, then as close as the shopper likes. What the fingers
// do is in pdp_gallery.hold; here is only what stands on the screen.
//
// The file the stage has shown is at hand, so nothing waits for the network;
// a sharper one comes once the shopper looks closely.
// =====================================================================

import Image from "next/image";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { LocaleCode } from "@scheniders/shared";
import { fillCount, VIEWER_STRINGS } from "./image-gallery-viewer-strings";
import { chromeString } from "./helpers/chrome-strings";
import { isOptimizableImageHost } from "./helpers/image";
import { MaterialIcon } from "./helpers/primitives";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";
import { PhotoArrows } from "./pdp_gallery.arrows.client";
import { holdPhoto, PHOTO_GAP, type Hold, type Side } from "./pdp_gallery.hold";
import { label, STAGE } from "./pdp_gallery.parts";

/** The file of a photo looked at closely is this wide. */
const SHARP = 2048;

interface PhotoProps {
  src: string;
  alt: string;
  /** Its width over its height, for one the page has shown already. */
  shape?: number;
  /** Looked at closely. */
  near: boolean;
}

function LargePhoto({ src, alt, shape: known, near }: PhotoProps) {
  const [shape, setShape] = useState(known);
  const [there, setThere] = useState(known !== undefined);
  const file = { src, fill: true, loading: "eager", draggable: false, unoptimized: !isOptimizableImageHost(src), className: "object-contain" } as const;
  // Two sizes of one photo differ by a hair: the first one tells its shape.
  const measure = (img: HTMLImageElement) => setShape((was) => was ?? img.naturalWidth / img.naturalHeight);
  return (
    <span
      data-large-photo=""
      className={cn("relative block shrink-0 origin-top-left", near ? "cursor-zoom-out" : "cursor-zoom-in")}
      style={{ width: `min(100cqw, 100cqh * ${shape ?? 1})`, aspectRatio: shape ?? 1 }}
    >
      {/* The small one from under the stage stands in for a photo that is still on its way. */}
      {!there && <Image {...file} alt="" sizes="80px" onLoad={(e) => measure(e.currentTarget)} />}
      <Image
        {...file}
        alt={alt}
        // On the screen with the first frame: the one on the page goes as this one comes.
        decoding="sync"
        sizes={near ? `${Math.floor(SHARP / window.devicePixelRatio)}px` : STAGE.sizes}
        onLoad={(e) => {
          measure(e.currentTarget);
          setThere(true);
        }}
      />
    </span>
  );
}

interface Props {
  images: string[];
  /** The photo it opens with, and its shape. */
  start: number;
  shape: number | undefined;
  name: string;
  locale: LocaleCode;
  /** The photo on show, in its place on the page. */
  photoOnPage: () => HTMLImageElement | undefined;
  onShow: (i: number) => void;
  onClose: () => void;
}

export function LargeView({ images, start, shape, name, locale, photoOnPage, onShow, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const hold = useRef<Hold>(null);
  const [at, setAt] = useState(start);
  const [near, setNear] = useState(false);
  const last = images.length - 1;
  const rtl = readsRtl(locale);
  const words = VIEWER_STRINGS[locale === "en" ? "en" : "ar"];

  // The next photo lies where the reader looks for it: at the left in Arabic.
  const toward = (side: Side) => at + (rtl ? -side : side);
  const beside = useEffectEvent((side: Side) => images[toward(side)] !== undefined);
  const onPage = useEffectEvent(photoOnPage);
  const gone = useEffectEvent(onClose);
  const onTurn = useEffectEvent((side: Side) =>
    flushSync(() => {
      setAt(toward(side));
      onShow(toward(side));
    }),
  );

  useLayoutEffect(() => {
    const box = dialog.current;
    if (!box || !ground.current || !strip.current || !tools.current) return;
    const photos = strip.current;
    const from = document.activeElement;
    if (!box.open) box.showModal();
    const held = holdPhoto(
      { dialog: box, covers: [ground.current, tools.current], strip: photos },
      {
        photo: () => photos.querySelector<HTMLElement>("[data-on-show]>[data-large-photo]"),
        onPage: () => onPage(),
        beside: (side) => beside(side),
        onTurn: (side) => onTurn(side),
        onNear: setNear,
        gone: () => gone(),
      },
    );
    hold.current = held;
    return () => {
      hold.current = null;
      held.stop();
      box.close();
      // The photo it was opened from may have turned out of sight: the one that stands there now has the focus.
      if (from?.closest("[inert]")) onPage()?.closest("button")?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      data-gallery-large=""
      aria-label={label("zoomed_image_of", locale).replace("{name}", () => name)}
      onCancel={(e) => {
        e.preventDefault();
        hold.current?.leave();
      }}
      // Closed by the phone itself, without asking.
      onClose={(e) => {
        if (!e.currentTarget.open) onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none touch-none select-none overflow-hidden bg-transparent p-0 text-bk-ink backdrop:bg-transparent"
    >
      <div ref={ground} className="absolute inset-0 bg-bk-surface" />
      <div ref={strip} className="absolute inset-0">
        {images.map(
          (src, i) =>
            Math.abs(i - at) <= 1 && (
              <div
                key={src}
                data-on-show={i === at ? "" : undefined}
                aria-hidden={i !== at}
                className="absolute inset-0 flex items-center justify-center [container-type:size] lg:px-24 lg:py-16"
                style={{ transform: `translateX(calc(${rtl ? at - i : i - at} * (100% + ${PHOTO_GAP}px)))` }}
              >
                <LargePhoto src={src} alt={name} shape={i === start ? shape : undefined} near={near && i === at} />
              </div>
            ),
        )}
      </div>
      <div ref={tools}>
        <button
          type="button"
          onClick={() => hold.current?.leave()}
          aria-label={chromeString("close", locale)}
          className={cn(
            "absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] flex h-12 w-12 items-center justify-center rounded-full bg-bk-surface-alt text-bk-ink shadow-md focus-visible:outline-none focus-visible:ring-2 ring-bk-focus",
            PRESSABLE,
          )}
        >
          <MaterialIcon name="close" className="text-2xl" />
        </button>
        <div className={cn("transition-opacity duration-bk-fast motion-reduce:transition-none", near && "pointer-events-none opacity-0")}>
          <PhotoArrows at={at} last={last} locale={locale} onStep={(step) => hold.current?.turn(rtl === (step === 1) ? -1 : 1)} />
          {last > 0 && (
            <p
              aria-live="polite"
              className="pointer-events-none absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] mx-auto w-fit rounded-full bg-bk-ink px-4 py-1.5 font-bk-body text-sm font-bold tabular-nums text-bk-surface [unicode-bidi:plaintext]"
            >
              {fillCount(words.counter, at + 1, images.length)}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
