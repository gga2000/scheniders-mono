"use client";

import { useState } from "react";
import { Segmented } from "@/components/shared/kit";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { ConsoleLangProvider, useMerchantsLang, type ConsoleLang } from "@/lib/console-lang";
import { setupQueue, storeLinkMessage, type SetupFacts } from "@/lib/shop-setup";
import type { TrialTrack } from "@/lib/trial-tracks";
import { SetupDesk } from "./setup-desk";
import { SetupQueue } from "./setup-queue";

/* Invented shops for the Previews page: Noor is on the phone with a perfume shop, and the other moments of a call. */

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function sampleTrack(n: number, name: string, now: number, hoursOld: number, check: Partial<TrialTrack["check"]>, callBy: string | null = null): TrialTrack {
  return {
    tenant_id: uid(n),
    display_id: 100300 + n,
    name,
    slug: `shop-${n}`,
    created_at: new Date(now - hoursOld * 3_600_000).toISOString(),
    trial_ends_at: new Date(now + (168 - hoursOld) * 3_600_000).toISOString(),
    owner_phone: "07700000001",
    setup_call_by: callBy,
    plan_price_iqd: 25000,
    steps: [],
    check: { logo: false, products: 0, products_without_photo: 0, delivery_prices: false, store_visitors: 0, store_order: false, link_sent: false, ...check },
    orders: 0,
    delivered: 0,
    lock_reason: null,
    exit_reason: null,
  };
}

const MOMENTS = ["before", "call", "draft", "ready"] as const;
type Moment = (typeof MOMENTS)[number];
const MOMENT_WORDS: Record<Moment, Record<ConsoleLang, string>> = {
  before: { en: "Before the call", ar: "قبل الاتصال" },
  call: { en: "On the call", ar: "بالاتصال" },
  draft: { en: "Prices not published", ar: "أسعار ما منشورة" },
  ready: { en: "All done", ar: "كلشي جاهز" },
};

function sampleFacts(moment: Moment, now: number): SetupFacts {
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const facts: SetupFacts = {
    tenant_id: uid(1),
    name: "عطور الرافدين",
    display_id: 100301,
    slug: "rafidain",
    owner_phone: "07700000001",
    products: 0,
    logo: false,
    delivery_prices: false,
    delivery_from_iqd: null,
    delivery_to_iqd: null,
    delivery_in_draft: false,
    store_order_at: null,
    call: null,
    last_finished_at: null,
    link_sent_at: null,
  };
  if (moment === "before") return facts;
  const call = { id: uid(90), started_at: ago(4.2), link_sent_at: null, admin_name: "Noor" };
  if (moment === "call") return { ...facts, products: 4, logo: true, call };
  if (moment === "draft") return { ...facts, products: 4, logo: true, delivery_in_draft: true, call };
  return { ...facts, products: 4, logo: true, delivery_prices: true, delivery_from_iqd: 3000, delivery_to_iqd: 5000, store_order_at: ago(3), link_sent_at: ago(1), call: { ...call, link_sent_at: ago(1) } };
}

export function SetupSample() {
  const [lang, setLang] = useMerchantsLang();
  const [now] = useState(() => Date.now());
  const [moment, setMoment] = useState<Moment>("call");
  const [facts, setFacts] = useState<SetupFacts>(() => sampleFacts("call", now));
  const tracks = [
    sampleTrack(
      1,
      "عطور الرافدين",
      now,
      2,
      {
        products: facts.products,
        logo: facts.logo,
        delivery_prices: facts.delivery_prices,
        store_order: facts.store_order_at !== null,
        link_sent: facts.link_sent_at !== null,
      },
      facts.call?.admin_name,
    ),
    sampleTrack(2, "Dijla Watches", now, 5, { products: 1 }, "Karrar"),
    sampleTrack(3, "بيت القهوة", now, 26, { products: 2 }),
    sampleTrack(4, "Basra Kids", now, 50, { products: 9, logo: true, delivery_prices: true }),
  ];
  const show = (next: Moment) => {
    setMoment(next);
    setFacts(sampleFacts(next, now));
  };
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented label="Moment" value={moment} options={MOMENTS.map((value) => ({ value, label: MOMENT_WORDS[value][lang] }))} onChange={show} />
          <MerchantsLangSwitch lang={lang} onChange={setLang} />
        </div>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <SetupQueue rows={setupQueue(tracks, new Date(now), uid(1))} now={new Date(now)} picked={uid(1)} onPick={() => undefined} />
          <SetupDesk
            key={moment}
            facts={facts}
            linkMessage={storeLinkMessage(facts)}
            onStep={(step) => {
              if (step === "start") show("call");
              if (step === "finish") show("before");
              if (step === "link_sent") setFacts((f) => ({ ...f, link_sent_at: new Date().toISOString() }));
            }}
            onSavePrices={({ baghdad, others }) =>
              setFacts((f) => ({ ...f, delivery_prices: true, delivery_from_iqd: Math.min(baghdad, others), delivery_to_iqd: Math.max(baghdad, others) }))
            }
            saving={null}
          />
        </div>
      </div>
    </ConsoleLangProvider>
  );
}
