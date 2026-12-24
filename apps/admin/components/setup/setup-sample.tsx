"use client";

import { useState } from "react";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import { setupQueue, storeLinkMessage, type SetupFacts } from "@/lib/shop-setup";
import type { TrialTrack } from "@/lib/trial-tracks";
import { SetupDesk, SetupQueue } from "./setup-view";

/* Invented shops for the Previews page: Noor is on the phone with a perfume shop, two steps done. */

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function sampleTrack(n: number, name: string, now: number, hoursOld: number, check: Partial<TrialTrack["check"]>, orders = 0): TrialTrack {
  return {
    tenant_id: uid(n),
    display_id: 100300 + n,
    name,
    slug: `shop-${n}`,
    created_at: new Date(now - hoursOld * 3_600_000).toISOString(),
    trial_ends_at: new Date(now + (168 - hoursOld) * 3_600_000).toISOString(),
    owner_phone: "07700000001",
    plan_price_iqd: 25000,
    steps: [],
    check: { logo: false, products: 0, products_without_photo: 0, delivery_prices: false, store_visitors: 0, ...check },
    orders,
    delivered: 0,
    lock_reason: null,
    exit_reason: null,
  };
}

export function SetupSample() {
  const [lang, setLang] = useMerchantsLang();
  const [now] = useState(() => Date.now());
  const [facts, setFacts] = useState<SetupFacts>(() => ({
    tenant_id: uid(1),
    name: "عطور الرافدين",
    display_id: 100301,
    slug: "rafidain",
    owner_phone: "07700000001",
    products: 4,
    logo: true,
    delivery_prices: false,
    store_order_at: null,
    call: { id: uid(90), started_at: new Date(now - 252_000).toISOString(), link_sent_at: null, admin_name: "Noor" },
    last_finished_at: null,
    link_sent_at: null,
  }));
  const tracks = [
    sampleTrack(1, "عطور الرافدين", now, 2, { products: 4, logo: true }),
    sampleTrack(2, "Dijla Watches", now, 5, {}),
    sampleTrack(3, "بيت القهوة", now, 26, { products: 2 }),
    sampleTrack(4, "Basra Kids", now, 50, { products: 9, logo: true, delivery_prices: true }),
  ];
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="space-y-4">
        <div className="flex justify-end">
          <MerchantsLangSwitch lang={lang} onChange={setLang} />
        </div>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <SetupQueue rows={setupQueue(tracks, new Date(now))} now={new Date(now)} picked={uid(1)} onPick={() => undefined} />
          <SetupDesk
            facts={facts}
            linkMessage={storeLinkMessage(facts)}
            onStep={(step) => step === "link_sent" && setFacts((f) => ({ ...f, link_sent_at: new Date().toISOString() }))}
            onSavePrices={() => setFacts((f) => ({ ...f, delivery_prices: true }))}
            saving={null}
          />
        </div>
      </div>
    </ConsoleLangProvider>
  );
}
