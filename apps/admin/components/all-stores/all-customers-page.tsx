"use client";

import { useState } from "react";
import { StaleLine } from "@/components/shared/stale-line";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { useCustomersPage, useCustomersSummary, useStoreShops, type CustomerFilters } from "@/hooks/use-all-stores";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useSettled } from "@/hooks/use-settled";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import { AllCustomersView } from "./all-customers-view";
import { CustomerWindow } from "./customer-window";

const START: CustomerFilters = { q: "", gov: null, shop: null, segment: null, sort: "spent", dir: "desc" };

/** The All customers page with its reads: the view draws, this part asks. */
export function AllCustomersPage() {
  const [lang, setLang] = useMerchantsLang();
  const [filters, setFilters] = useState<CustomerFilters>(START);
  const [offset, setOffset] = useState(0);
  const q = useSettled(filters.q);
  const summary = useCustomersSummary();
  const shops = useStoreShops();
  const page = useCustomersPage({ ...filters, q }, offset);
  const [person, setPerson] = useState<string | null>(null);
  const now = new Date(useLiveTick());

  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="space-y-3 p-4 md:p-6">
        <StaleLine read={summary} what={lang === "ar" ? "الأرقام" : "the numbers"} />
        <StaleLine read={page} what={lang === "ar" ? "الزبائن" : "the customers"} kept="list" />
        <AllCustomersView
          filters={filters}
          onFilters={setFilters}
          offset={offset}
          onOffset={setOffset}
          summary={summary.data}
          summaryError={summary.error}
          onRetrySummary={() => summary.refetch()}
          shops={shops.data ?? []}
          page={page.data}
          pageError={page.error}
          onRetryPage={() => page.refetch()}
          pageLoading={page.isPlaceholderData}
          onOpen={setPerson}
          now={now}
          langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />}
        />
      </div>
      <CustomerWindow personKey={person} lang={lang} onClose={() => setPerson(null)} onOpen={setPerson} />
    </ConsoleLangProvider>
  );
}
