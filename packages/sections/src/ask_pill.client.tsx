"use client";

import { useEffect, useState } from "react";
import { MaterialIcon } from "./helpers/primitives";
import { cn } from "./helpers/utils";

/** `rtl`: the icon on the reading side in Arabic (the document is LTR in every locale). */
export function AskPillClient({ href, label, rtl }: { href: string; label: string; rtl: boolean }) {
  // Out of the way on the first screen; rises once the shopper scrolls on.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > window.innerHeight * 0.8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-ask-pill
      data-bottom-bar=""
      data-shown={shown ? "true" : "false"}
      aria-hidden={!shown}
      tabIndex={shown ? undefined : -1}
      className={cn(
        "fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-30 mx-auto flex h-[52px] w-fit items-center gap-2 rounded-full px-5 font-bk-body text-sm font-semibold text-bk-ink shadow-bk-card backdrop-blur-xl transition-[transform,translate,opacity] duration-500 motion-reduce:transition-none",
        shown ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-[140%] opacity-0",
        rtl && "[direction:rtl]",
      )}
      style={{ backgroundColor: "color-mix(in srgb, var(--bk-surface) 80%, transparent)" }}
    >
      <MaterialIcon name="chat" className="text-xl text-bk-success" />
      {label}
    </a>
  );
}
