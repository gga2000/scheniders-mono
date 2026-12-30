"use client";

import { useState, type ReactNode } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import type { GovernorateCode } from "@scheniders/shared/governorates";
import type { SectionTenant } from "@scheniders/sections";
import { readCustomerMemory } from "@scheniders/sections/helpers/customer-memory";
import { readsRtl } from "@scheniders/sections/helpers/reading";
import { SOFT_PRIMARY, SoftPrimaryBody } from "@scheniders/sections/helpers/soft-commerce";
import { warmOrderRoute } from "@scheniders/sections/helpers/submit-order";
import { useVoice } from "@scheniders/sections/helpers/voice";
import { whatsappLink } from "@scheniders/sections/helpers/whatsapp";
import type { GroupItem } from "@/lib/group-basket";
import { BASKET_BODY, BASKET_PAGE, BottomBar } from "./basket-page";
import { BillLines, BillTotal } from "./bill";
import { AddLink, ShareLink } from "./group-links";
import { G, gw } from "./group-strings";
import { OrderSheet } from "./order-sheet";
import { BasketReceipt } from "./receipt";
import { GROUP_ORDER_URL, useGroupOrder } from "./use-group-order";

/** Who looks at the basket: the only one in it so far, the one who is in it longest, or one of the others. */
export type GroupRole = "alone" | "host" | "member";

/**
 * The basket as somebody in it sees it, under who took what (`children`): the
 * link for one more, what it all comes to, and one yellow button. Alone it
 * sends the link, for the one whose basket it is it orders everything, and for
 * the others it leads back to the store. Anybody in it can be the one who pays.
 */
export function GroupInside({ tenant, code, mark, url, name, role, full, items, governorate, whatsapp, locale, children }: {
  tenant: SectionTenant;
  code: string;
  mark: string;
  /** The page's own address. */
  url: string;
  /** What this phone's shopper goes by in the basket. */
  name: string;
  role: GroupRole;
  /** Nobody else fits in it. */
  full: boolean;
  items: readonly GroupItem[];
  /** Where this phone's last order went. */
  governorate: GovernorateCode | null;
  whatsapp: string | null;
  locale: LocaleCode;
  children: ReactNode;
}) {
  const [ordering, setOrdering] = useState(false);
  const voice = useVoice();
  const order = useGroupOrder({ tenant, code, mark, items, governorate, locale });
  const { bill, refreshing, own } = order;
  const some = items.length > 0;

  function openOrder() {
    warmOrderRoute(GROUP_ORDER_URL);
    own.recall(readCustomerMemory(tenant.id), name);
    setOrdering(true);
  }

  return (
    <div className={BASKET_PAGE}>
      <div className={BASKET_BODY}>
        {children}
        {role === "alone" || full ? null : <ShareLink url={url} main={false} locale={locale} />}
        {some ? (
          <div className="mt-3">
            <BasketReceipt>
              <BillLines bill={bill} delivery={gw("delivery", locale, voice)} locale={locale} />
              <BillTotal bill={bill} atDoor={role !== "member"} locale={locale} />
            </BasketReceipt>
          </div>
        ) : null}
        {some && role !== "host" ? (
          <button
            type="button"
            onClick={openOrder}
            className="mx-auto mt-2 flex min-h-11 items-center rounded px-3 text-center font-bk-body text-sm font-bold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
          >
            {gw(role === "alone" ? "nobodyElse" : "payer", locale, voice)}
          </button>
        ) : null}
      </div>
      <BottomBar>
        {role === "alone" ? (
          <ShareLink url={url} main locale={locale} />
        ) : role === "host" && some ? (
          <button type="button" onClick={openOrder} disabled={refreshing} aria-busy={refreshing || undefined} className={SOFT_PRIMARY}>
            <SoftPrimaryBody label={gw("orderAll", locale, voice)} rtl={readsRtl(locale)} busy={refreshing} />
          </button>
        ) : (
          <AddLink locale={locale} />
        )}
      </BottomBar>
      {ordering && some ? (
        <OrderSheet
          title={gw("where", locale, voice)}
          order={order}
          tenant={tenant}
          delivery={gw("delivery", locale, voice)}
          whatsappHref={whatsappLink(whatsapp, `${resolveI18n(G.sayOrder, locale)}\n${url}\n${(own.card ?? own.recipient.form).address_details}`.trim())}
          onClose={() => setOrdering(false)}
          locale={locale}
        />
      ) : null}
    </div>
  );
}
