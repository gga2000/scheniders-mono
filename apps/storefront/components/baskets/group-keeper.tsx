"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { GroupState } from "@scheniders/shared/group-basket";
import { groupNews } from "@scheniders/sections/group-basket/calls";
import { useGroupStore, type ServedGroup } from "@scheniders/sections/group-basket/store";
import { meetServed, watchCart } from "@scheniders/sections/group-basket/sync";

/** How long the page waits before it asks for news; half as long again each time, till the longest. */
const [FIRST_MS, LONGEST_MS] = [5_000, 30_000];

/**
 * Keeps the basket's page true while others add to it from their own phones,
 * and this phone's place in it as the store's other pages do (GroupLayer).
 * Draws nothing.
 */
export function GroupKeeper({ tenantId, code, version, state, served }: {
  tenantId: string;
  code: string;
  /** What the page shows. */
  version: number;
  state: GroupState;
  /** The basket this phone is in: this one, another, or none. */
  served: ServedGroup | null;
}) {
  const router = useRouter();
  const open = state === "open";
  useEffect(watchCart, []);
  useEffect(() => meetServed(served, tenantId), [served, tenantId]);

  // What this phone heard since the page was drawn.
  const heard = useGroupStore((s) => (s.record?.group.code === code ? s.record.group.version : 0));
  const closed = useGroupStore((s) => s.over?.group.code === code);
  useEffect(() => {
    // The page itself says it, in place of the notice on the store's other pages.
    if (closed) useGroupStore.setState({ over: null });
    if (open && (closed || heard > version)) router.refresh();
  }, [closed, heard, open, version, router]);

  // What the others did.
  useEffect(() => {
    if (!open) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wait = FIRST_MS;
    let gone = false;
    const later = () => {
      clearTimeout(timer);
      if (!gone && !document.hidden) timer = setTimeout(() => void ask(), wait);
    };
    const ask = async () => {
      const news = await groupNews(tenantId, code);
      if (gone) return;
      if (news && (news.version !== version || news.state !== "open")) router.refresh();
      wait = Math.min(LONGEST_MS, wait * 1.5);
      later();
    };
    const onSight = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      wait = FIRST_MS;
      void ask();
    };
    later();
    document.addEventListener("visibilitychange", onSight);
    return () => {
      gone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onSight);
    };
  }, [open, tenantId, code, version, router]);

  return null;
}
