"use client";

import { useState } from "react";
import { cartLineKey, type LocaleCode } from "@scheniders/shared";
import { governorateLabel, type GovernorateCode } from "@scheniders/shared/governorates";
import type { SectionTenant } from "@scheniders/sections";
import type { CustomerDetails } from "@scheniders/sections/helpers/customer-memory";
import { readOrderRefusal } from "@scheniders/sections/helpers/order-submission";
import { ORDER_ENDPOINT } from "@scheniders/sections/helpers/submit-order";
import { useSay } from "@scheniders/sections/helpers/voice";
import { useOwnOrder, type OwnOrder } from "@/components/baskets/use-own-order";
import type { GroupItem } from "@/lib/group-basket";
import { linePrices } from "@/lib/line-prices";
import type { ReorderLine } from "@/lib/reorder";
import { R } from "./strings";

export interface ReorderPiece {
  key: string;
  line: ReorderLine;
  /** How many of it are ordered now. */
  quantity: number;
  /** One of them, at that quantity's price. */
  price: number;
}

const keyOf = (line: ReorderLine) => [line.product_id, line.variant_id, cartLineKey(line)].join();

/** The last order as the customer changes it: more or fewer of each piece, never more than the shop has. */
export function useReorder({ tenant, lines, customer, governorate, locale }: {
  tenant: SectionTenant;
  lines: readonly ReorderLine[];
  customer: CustomerDetails | null;
  governorate: GovernorateCode | null;
  locale: LocaleCode;
}): { pieces: ReorderPiece[]; items: GroupItem[]; change: (piece: ReorderPiece, quantity: number) => void; order: OwnOrder } {
  const [asked, setAsked] = useState<Readonly<Record<string, number>>>({});
  const say = useSay(locale);
  const quantities = lines.map((line) => Math.min(asked[keyOf(line)] ?? line.quantity, line.most));
  const prices = linePrices(lines, quantities);
  const pieces = lines.map((line, i) => ({ key: keyOf(line), line, quantity: quantities[i], price: prices[i] }));
  const items = pieces.flatMap(({ line, quantity, price }): GroupItem[] =>
    quantity === 0
      ? []
      : [
          {
            product_id: line.product_id,
            variant_id: line.variant_id,
            name: line.title,
            variant_name: line.variant,
            price,
            quantity,
            ...(line.box_pieces ? { box_pieces: line.box_pieces } : {}),
            ...(line.gift_wrap ? { gift_wrap: true, gift_wrap_price: line.wrap } : {}),
          },
        ],
  );
  const order = useOwnOrder({
    tenant,
    url: ORDER_ENDPOINT,
    mark: JSON.stringify(pieces.map(({ key, quantity, price }) => [key, quantity, price])),
    items,
    governorate,
    remembered: customer,
    body: (who) => ({
      city: governorateLabel(who.governorate_code, "ar"),
      // The server names a box's pieces itself.
      items: items.map(({ box_pieces, ...item }) => ({ ...item, ...(box_pieces ? { box_pieces: box_pieces.map((product_id) => ({ product_id, name: "" })) } : {}) })),
    }),
    stale: (refusal) => (readOrderRefusal(refusal).issues.length > 0 ? say(R.changed) : undefined),
    locale,
  });
  return { pieces, items, change: ({ key }, quantity) => setAsked((all) => ({ ...all, [key]: quantity })), order };
}
