"use client";

import { useState } from "react";
import { StaleLine } from "@/components/shared/stale-line";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { useOrderStream, useOrdersStrip, useRevealPhone, useStoreShops, type OrderFilters } from "@/hooks/use-all-stores";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useSettled } from "@/hooks/use-settled";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import { AllOrdersView } from "./all-orders-view";
import { CustomerWindow } from "./customer-window";

const START: OrderFilters = { shop: null, gov: null, group: null, q: "", range: "today" };

/** The All orders page with its reads: the view draws, this part asks. */
export function AllOrdersPage() {
  const [lang, setLang] = useMerchantsLang();
  const [filters, setFilters] = useState<OrderFilters>(START);
  // The search asks the server once typing pauses; the box shows every key at once.
  const q = useSettled(filters.q);
  const asked = { ...filters, q };
  const strip = useOrdersStrip(asked);
  const shops = useStoreShops();
  const stream = useOrderStream(asked);
  const reveal = useRevealPhone();
  const [revealed, setRevealed] = useState<Record<string, readonly string[]>>({});
  const [person, setPerson] = useState<string | null>(null);
  const now = new Date(useLiveTick(30_000));

  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="space-y-3 p-4 md:p-6">
        <StaleLine read={strip} what={lang === "ar" ? "الأرقام" : "the numbers"} />
        <StaleLine read={stream.head} what={lang === "ar" ? "الطلبات الجديدة" : "the new orders"} kept="list" />
        <AllOrdersView
          filters={filters}
          onFilters={setFilters}
          strip={strip.data}
          stripError={strip.error}
          onRetryStrip={() => strip.refetch()}
          shops={shops.data ?? []}
          orders={stream.orders}
          ordersError={stream.head.error}
          onRetryOrders={() => stream.head.refetch()}
          fresh={stream.fresh.length}
          gap={stream.gap}
          onShowFresh={stream.showFresh}
          arrived={stream.arrived}
          hasMore={stream.hasMore}
          olderLoading={stream.olderLoading}
          olderFailed={stream.olderFailed}
          onLoadOlder={stream.loadOlder}
          revealed={revealed}
          revealing={reveal.isPending && reveal.variables && "order_id" in reveal.variables ? reveal.variables.order_id : null}
          onReveal={(orderId) =>
            reveal.mutate({ order_id: orderId }, { onSuccess: (phones) => setRevealed((prev) => ({ ...prev, [orderId]: phones })) })
          }
          onOpenPerson={setPerson}
          now={now}
          langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />}
        />
      </div>
      <CustomerWindow personKey={person} lang={lang} onClose={() => setPerson(null)} onOpen={setPerson} />
    </ConsoleLangProvider>
  );
}
