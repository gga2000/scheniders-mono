"use client";
// Where shoppers stop, first-party: which blocks of the page a visit reached
// and which it tapped, added to the store's daily counts by /api/blocks and
// read beside each block in the store editor. Sent when the shopper leaves the
// page or the tab; coming back sends only what is new.
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** The page's own blocks in order. Overlays and the sticky header stay on the
 *  screen wherever the shopper is, so reaching them says nothing. */
const BLOCKS = "[data-section-id]:not([data-section-overlay]):not([data-section-chrome])";
const TAPPABLE = "a, button, input, select, textarea, label, summary, [role='button']";

export function BlocksBeacon({ tenantId, pageId, blockIds }: { tenantId: string; pageId: string; blockIds: string[] }) {
  const pathname = usePathname();
  const ids = blockIds.join(" ");
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const own = new Set(ids.split(" "));
    const blocks = Array.from(document.querySelectorAll<HTMLElement>(BLOCKS)).filter((el) => own.has(el.dataset.sectionId ?? ""));
    if (blocks.length === 0) return;

    const reached = new Set<string>();
    const tapped = new Set<string>();
    const sent = { visit: false, reached: new Set<string>(), tapped: new Set<string>() };
    const idOf = (el: HTMLElement): string => el.dataset.sectionId ?? "";

    // A fast scroll can jump over a block between two frames. Being further
    // down means passing it, unless it isn't drawn for this shopper at all.
    const reach = (last: number): void => {
      for (const el of blocks.slice(0, last + 1)) {
        if (!reached.has(idOf(el)) && el.getClientRects().length > 0) reached.add(idOf(el));
      }
    };
    const io = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          reach(blocks.findIndex((el) => el === entry.target));
        }
      },
      // Really on the screen, not a first line peeking in at the bottom.
      { rootMargin: "0px 0px -15% 0px" },
    );
    for (const el of blocks) io.observe(el);

    const onClick = (e: MouseEvent): void => {
      if (!(e.target instanceof Element)) return;
      const block = e.target.closest(TAPPABLE)?.closest<HTMLElement>(BLOCKS);
      if (!block || !own.has(idOf(block))) return;
      reached.add(idOf(block));
      tapped.add(idOf(block));
    };
    // Capture: a block that stops the click itself was still tapped.
    document.addEventListener("click", onClick, true);

    const send = (): void => {
      const fresh = {
        reached: [...reached].filter((id) => !sent.reached.has(id)),
        tapped: [...tapped].filter((id) => !sent.tapped.has(id)),
      };
      if (sent.visit && fresh.reached.length === 0 && fresh.tapped.length === 0) return;
      const visit = !sent.visit;
      sent.visit = true;
      for (const id of fresh.reached) sent.reached.add(id);
      for (const id of fresh.tapped) sent.tapped.add(id);
      void fetch("/api/blocks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenant_id: tenantId, page: pageId, visit, ...fresh }),
        keepalive: true,
      }).catch((error: unknown) => {
        // Fire-and-forget: a lost visit only undercounts, so it never reaches
        // the shopper, but it is not silent either.
        console.warn("[blocks-beacon] send failed", error);
      });
    };
    const onHide = (): void => {
      if (document.visibilityState === "hidden") send();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      io.disconnect();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onHide);
      send();
    };
  }, [tenantId, pageId, pathname, ids]);
  return null;
}
