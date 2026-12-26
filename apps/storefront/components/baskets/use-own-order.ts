"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { pixelContentsFromItems, type DeliveryOption, type LocaleCode } from "@scheniders/shared";
import type { GovernorateCode } from "@scheniders/shared/governorates";
import type { SectionTenant } from "@scheniders/sections";
import { useCart } from "@scheniders/sections/helpers/cart-store";
import { basketTotals } from "@scheniders/sections/helpers/cart-totals";
import { writeCustomerMemory, type CustomerDetails } from "@scheniders/sections/helpers/customer-memory";
import { useDeliveryOptions, useOpenDeliveryChoice } from "@scheniders/sections/helpers/delivery-chips.client";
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
import type { Bill } from "./bill";

export interface OwnOrder {
  own: OwnRecipient;
  bill: Bill;
  /** The customer's, when they came by the link the shop sent with it. */
  sorryCredit: SorryCredit;
  /** The delivery times the shop has open, the soonest taken until another is; null in a shop without them. */
  times: { open: DeliveryOption[]; taken: DeliveryOption } | null;
  press: () => Promise<void>;
  answer: OrderPress | null;
  /** The page is bringing what changed. */
  refreshing: boolean;
  trouble: OrderTrouble | null;
}

/**
 * An order this phone's own customer makes in one step (order-sheet.tsx):
 * everybody's pieces of a shared basket, or the last order again. It counts
 * the money as the checkout does, with this phone's code and offers, and the
 * cart stays as it is.
 */
export function useOwnOrder({ tenant, url, mark, items, governorate, remembered, body, placed, stale, locale }: {
  tenant: SectionTenant;
  url: string;
  /** Another one as soon as a piece, a quantity or a price changes. */
  mark: string;
  items: readonly GroupItem[];
  /** Where this phone's last order went. */
  governorate: GovernorateCode | null;
  /** What the page itself has of the customer. */
  remembered?: CustomerDetails | null;
  /** What the route takes besides the customer, the code and the total. */
  body: (who: OwnDetails) => object;
  placed?: () => void;
  /** What to say when the page no longer shows what would be ordered (null: nothing, it says so itself), and undefined when that is not why. The page then brings what changed. */
  stale: (refusal: unknown) => string | null | undefined;
  locale: LocaleCode;
}): OwnOrder {
  const router = useRouter();
  const base = useStoreBase();
  const [refreshing, startRefresh] = useTransition();
  const coupon = useCart((s) => s.coupon);
  const setCoupon = useCart((s) => s.setCoupon);
  const own = useOwnRecipient(governorate, locale, remembered);
  const sorryCredit = useSorryCredit(tenant.id, own.card ? own.card.phone : own.recipient.form.phone);
  const open = useDeliveryOptions(tenant.store_config_v2?.commerce?.delivery_schedule);
  const taken = useOpenDeliveryChoice(tenant.id, open) ?? open?.[0];
  const totals = basketTotals(tenant, items, coupon, own.governorate, sorryCredit.applies);
  const { credit } = totals;
  const { agreed, setAgreed } = useAgreedTotal([mark, totals.code, credit].join(), own.governorate);
  const off = totals.offer + totals.discount;
  const bill: Bill = agreed
    ? { off, credit, delivery: { known: true, fee_iqd: agreed.deliveryFee }, total: agreed.total }
    : { off, credit, delivery: totals.delivery, total: totals.total };
  const key = useRef<OrderKey | null>(null);
  const sent = useRef<OwnDetails | null>(null);

  const { press, answer, trouble } = useOrderButton({
    url,
    locale,
    async order() {
      const who = await own.check();
      if (!who) return null;
      const order = {
        tenant_id: tenant.id,
        ...who,
        ...body(who),
        ...(taken ? { delivery: { date: taken.date, window_id: taken.window_id } } : {}),
        ...(totals.code ? { coupon_code: totals.code } : {}),
      };
      sent.current = who;
      key.current = orderKeyFor(key.current, JSON.stringify(order));
      return {
        ...order,
        ...offersShown(liveOffersOf(tenant), items, tenant.store_config_v2?.commerce?.shipping, who.governorate_code),
        shown_total: bill.total,
        idempotency_key: key.current.key,
        event_id: key.current.eventId,
      };
    },
    placed(order) {
      if (!sent.current || !key.current) return;
      placed?.();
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
      const changed = stale(data);
      if (changed !== undefined) {
        startRefresh(() => router.refresh());
        return changed;
      }
      const { totalChanged, couponRefused } = readOrderRefusal(data);
      if (totalChanged && sent.current) setAgreed(totalChanged, sent.current.governorate_code);
      if (couponRefused || totalChanged?.couponEnded) setCoupon(null);
      offersChanged(data);
      return undefined;
    },
  });
  return { own, bill, sorryCredit, times: open && taken ? { open, taken } : null, press, answer, refreshing, trouble };
}
