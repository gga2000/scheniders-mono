"use client";

import { useEffect } from "react";
import { GroupBar, GroupNotice } from "./bar";
import type { GroupLayerProps } from "./layer";
import { useGroup, useGroupStore } from "./store";
import { meetServed, watchCart } from "./sync";

export function GroupWatchRender({ served, tenantId, locale, bar, product }: GroupLayerProps) {
  const group = useGroup(served);
  const over = useGroupStore((s) => s.over);
  useEffect(watchCart, []);
  useEffect(() => meetServed(served, tenantId), [served, tenantId]);

  if (over) return <GroupNotice over={over} locale={locale} />;
  return group && bar ? <GroupBar group={group} product={bar === "add" ? product : undefined} locale={locale} /> : null;
}
