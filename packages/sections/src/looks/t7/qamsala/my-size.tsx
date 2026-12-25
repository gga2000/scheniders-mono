"use client";

// The size a shopper found on the scale, kept on this device for this shop,
// and painted wherever the shop lists its sizes: on the cards' labels and
// under the same size on a product's page. Never chosen for him.

import { takeLane, useTakenLanes } from "../../t1/track/lane-memory";

export const rememberSize = takeLane;

export function useMySize(tenantId: string): string | null {
  const taken = useTakenLanes(tenantId);
  return (taken.last ? taken[taken.last] : undefined) ?? null;
}

export function MySize({ tenantId }: { tenantId: string }) {
  const size = useMySize(tenantId);
  // A size is the merchant's own text: only plain characters go in a selector.
  if (!size || !/^[\p{L}\p{N} .,/+-]{1,16}$/u.test(size)) return null;
  return (
    <style data-my-size="">
      {`[data-size="${size}"]{background:var(--bk-primary);color:var(--bk-on-primary)}[data-axis-value="${size}"]:not([aria-pressed=true]){box-shadow:inset 0 -5px 0 var(--bk-primary)}`}
    </style>
  );
}
