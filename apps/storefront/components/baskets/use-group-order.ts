"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { pixelContentsFromItems, type LocaleCode } from "@scheniders/shared";
import type { GovernorateCode } from "@scheniders/shared/governorates";
import type { SectionTenant } from "@scheniders/sections";
import { goOut } from "@scheniders/sections/group-basket/store";
import { useCart } from "@scheniders/sections/helpers/cart-store";
import { basketTotals } from "@scheniders/sections/helpers/cart-totals";
import { writeCustomerMemory } from "@scheniders/sections/helpers/customer-memory";
import { liveOffersOf, offersChanged, offersShown } from "@scheniders/sections/helpers/offer-basket";
import { useOrderButton, type OrderTrouble } from "@scheniders/sections/helpers/order-button";
import type { OrderPress } from "@scheniders/sections/helpers/order-press";
import { orderKeyFor, readOrderRefusal, useAgreedTotal, type OrderKey } from "@scheniders/sections/helpers/order-submission";
import { useOwnRecipient, type OwnDetails, type OwnRecipient } from "@scheniders/sections/helpers/own-recipient";
import { handOffPurchase } from "@scheniders/sections/helpers/pixels";
import { useStoreBase } from "@scheniders/sections/helpers/store-context";
import { goToThankYou, type OrderReceipt } from "@scheniders/sections/helpers/thank-you";
import { useSorryCredit, type SorryCredit } from "@scheniders/sections/helpers/use-sorry-credit";
import type { GroupItem } from "@/lib/group-basket";
import type { GroupBill } from "./group-bill";
import { gw } from "./group-strings";
import { staleWhy } from "./stale";

export const GROUP_ORDER_URL = "/api/group-basket/order";

export interface GroupOrder {
  own: OwnRecipient;
  bill: GroupBill;
  /** The payer's, when they came by the link the shop sent with it. */
  sorryCredit: SorryCredit;
  press: () => Promise<void>;
  answer: OrderPress | null;
  /** The page is bringing what changed. */
  refreshing: boolean;
  trouble: OrderTrouble | null;
}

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
}): GroupOrder {
  const router = useRouter();
  const base = useStoreBase();
  const [refreshing, startRefresh] = useTransition();
  const coupon = useCart((s) => s.coupon);
  const setCoupon = useCart((s) => s.setCoupon);
  const own = useOwnRecipient(governorate, locale);
  const sorryCredit = useSorryCredit(tenant.id, own.card ? own.card.phone : own.recipient.form.phone);
  const totals = basketTotals(tenant, items, coupon, own.governorate, sorryCredit.applies);
  const { credit } = totals;
  const { agreed, setAgreed } = useAgreedTotal([mark, totals.code, credit].join(), own.governorate);
  const off = totals.offer + totals.discount;
  const bill: GroupBill = agreed
    ? { off, credit, delivery: { known: true, fee_iqd: agreed.deliveryFee }, total: agreed.total }
    : { off, credit, delivery: totals.delivery, total: totals.total };
  const key = useRef<OrderKey | null>(null);
  const sent = useRef<OwnDetails | null>(null);

  const { press, answer, trouble } = useOrderButton({
    url: GROUP_ORDER_URL,
    locale,
    async order() {
      const who = await own.check();
      if (!who) return null;
      const order = { tenant_id: tenant.id, mark, ...who, ...(totals.code ? { coupon_code: totals.code } : {}) };
      sent.current = who;
      key.current = orderKeyFor(key.current, JSON.stringify(order));
      return {
        ...order,
        ...offersShown(liveOffersOf(tenant), items, tenant.store_config_v2?.commerce?.shipping, who.governorate_code),
        shown_total: bill.total,
        event_id: key.current.eventId,
      };
    },
    placed(order) {
      if (!sent.current || !key.current) return;
      goOut(code, true);
      writeCustomerMemory(tenant.id, sent.current);
      const receipt: OrderReceipt = {
        items: items.map(({ name, variant_name, quantity, price }) => ({ name, variant: variant_name, qty: quantity, price })),
        subtotal: totals.subtotal - off - credit,
        delivery_fee: bill.delivery.known ? bill.delivery.fee_iqd : 0,
        total: bill.total,
      };
      void handOffPurchase({
        tenantId: tenant.id,
        phone: sent.current.phone,
        data: pixelContentsFromItems(items),
        eventId: key.current.eventId,
      }).then(() => goToThankYou(base, order, receipt));
    },
    refused(_status, data) {
      const why = staleWhy(data);
      if (why !== undefined) {
        startRefresh(() => router.refresh());
        // Ordered by somebody else, or over: the page says that itself.
        return why === "changed" ? gw("changed", locale) : null;
      }
      const { totalChanged, couponRefused } = readOrderRefusal(data);
      if (totalChanged && sent.current) setAgreed(totalChanged, sent.current.governorate_code);
      if (couponRefused || totalChanged?.couponEnded) setCoupon(null);
      offersChanged(data);
      return undefined;
    },
  });
  return { own, bill, sorryCredit, press, answer, refreshing, trouble };
}
