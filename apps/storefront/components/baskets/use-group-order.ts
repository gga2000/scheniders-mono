"use client";

import type { LocaleCode } from "@scheniders/shared";
import type { GovernorateCode } from "@scheniders/shared/governorates";
import type { SectionTenant } from "@scheniders/sections";
import { goOut } from "@scheniders/sections/group-basket/store";
import { useVoice } from "@scheniders/sections/helpers/voice";
import type { GroupItem } from "@/lib/group-basket";
import { gw } from "./group-strings";
import { staleWhy } from "./stale";
import { useOwnOrder, type OwnOrder } from "./use-own-order";

export const GROUP_ORDER_URL = "/api/group-basket/order";

/**
 * Everybody's pieces as one order, placed by whoever pays: this phone's
 * customer, its code and its offers. A basket that changed meanwhile is shown
 * again before anything is ordered.
 */
export function useGroupOrder({ tenant, code, mark, items, governorate, locale }: {
  tenant: SectionTenant;
  code: string;
  /** groupMark of what the page shows. */
  mark: string;
  items: readonly GroupItem[];
  governorate: GovernorateCode | null;
  locale: LocaleCode;
}): OwnOrder {
  const voice = useVoice();
  return useOwnOrder({
    tenant,
    url: GROUP_ORDER_URL,
    mark,
    items,
    governorate,
    body: () => ({ mark }),
    placed: () => goOut(code, true),
    stale(refusal) {
      const why = staleWhy(refusal);
      // Ordered by somebody else, or over: the page says that itself.
      return why === undefined ? undefined : why === "changed" ? gw("changed", locale, voice) : null;
    },
    locale,
  });
}
