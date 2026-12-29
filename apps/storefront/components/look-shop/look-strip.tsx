"use client";

import { ArrowLeft, Store } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { lookShopPageShown } from "@scheniders/shared/look-shop";
import { platformTargetOrigin } from "@/lib/preview-origin";

const noSubscription = () => () => {};
const insideFrame = () => window.self !== window.top;

/** Tells the merchant app around the frame which page of the shop shows. */
function useSayPage(inFrame: boolean): void {
  const path = usePathname();
  useEffect(() => {
    const merchantApp = inFrame ? platformTargetOrigin() : null;
    if (merchantApp) window.parent.postMessage(lookShopPageShown(path), merchantApp);
  }, [inFrame, path]);
}

/** In a frame the shop stands on a drawn phone, which has no scroll bar at its side. */
const NO_SCROLL_BAR = "html{scrollbar-width:none}html::-webkit-scrollbar{display:none}";

/**
 * The line over a shop that is only being looked at: what it is, and the way
 * to the merchant app to choose its look. Inside the merchant app's own frame
 * the page around it says both, so nothing shows there.
 */
export function LookStrip({
  children,
  action,
  href,
  framed,
}: {
  /** What this shop is, in one short line. */
  children: React.ReactNode;
  action: string;
  href: string;
  /** The page was asked for by a frame (Sec-Fetch-Dest). */
  framed: boolean;
}): React.ReactElement {
  const inFrame = useSyncExternalStore(noSubscription, insideFrame, () => framed);
  useSayPage(inFrame);
  if (inFrame) return <style>{NO_SCROLL_BAR}</style>;
  return (
    <div
      data-look-strip=""
      lang="ar"
      className="flex min-h-[52px] flex-row-reverse items-center justify-between gap-3 bg-[#1d1715] px-4 py-2 text-white"
      style={{ fontFamily: "'IBM Plex Sans Arabic', 'Noto Sans Arabic', system-ui, sans-serif" }}
    >
      <p className="flex min-w-0 flex-row-reverse items-center gap-2 text-sm leading-snug [direction:rtl]">
        <Store aria-hidden size={18} strokeWidth={2} className="shrink-0 text-[#ffd29a]" />
        <span className="min-w-0 line-clamp-2">{children}</span>
      </p>
      <a
        href={href}
        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#d91f36] px-4 text-[13px] font-bold text-white"
      >
        <ArrowLeft aria-hidden size={15} strokeWidth={2.5} />
        {action}
      </a>
    </div>
  );
}
