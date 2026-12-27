"use client";

import { useState } from "react";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { addDays, dayOf } from "@/lib/baghdad-day";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import { formatCount } from "@/lib/format";
import type { CloseApp, DayClose, DayReceipt, MoneyClose } from "@/lib/money-close";
import { CloseDayView } from "./close-day-view";
import { drawnReceipt } from "./drawn-receipt";

/*
 * Invented days for the Previews page: yesterday closed 25,000 apart by a
 * receipt staff had refused, the day before with a receipt under the wrong
 * app, today still open. Each day's figures are added up from its receipts.
 */

type SampleLine = [app: CloseApp, shop: string, iqd: number, hour: number, state?: DayReceipt["state"]];
interface SampleDay {
  back: number;
  lines: SampleLine[];
  close?: { qi: number; zain: number; by: string; note?: string };
}

const DAYS: SampleDay[] = [
  { back: 6, lines: [["qi", "ساعات بابل", 89000, 11], ["zain", "بيت الكوت", 25000, 14]], close: { qi: 89000, zain: 25000, by: "Karrar" } },
  { back: 5, lines: [] },
  { back: 4, lines: [["qi", "حلويات نينوى", 25000, 10], ["qi", "أزياء النخيل", 25000, 17], ["zain", "Basra Toys", 9000, 19]], close: { qi: 50000, zain: 9000, by: "Noor" } },
  { back: 3, lines: [["qi", "موبايلات دجلة", 89000, 12], ["qi", "Tigris Watches", 25000, 20]], close: { qi: 114000, zain: 0, by: "Karrar" } },
  { back: 2, lines: [["qi", "ساعات بابل", 25000, 13], ["zain", "بيت الكوت", 25000, 15], ["zain", "كتب الرصافة", 9000, 21]], close: { qi: 34000, zain: 25000, by: "Noor" } },
  {
    back: 1,
    lines: [
      ["qi", "موبايلات دجلة", 89000, 10],
      ["qi", "أزياء النخيل", 25000, 12],
      ["qi", "متجر عطور الرافدين", 25000, 21, "refused"],
      ["qi", "حلويات نينوى", 25000, 22],
      ["zain", "Basra Toys", 25000, 16],
    ],
    close: { qi: 164000, zain: 25000, by: "Karrar", note: "الفرق من وصل متجر عطور الرافدين اللي رفضناه. فلوسه وصلت، راح أتصل بيهم." },
  },
  {
    back: 0,
    lines: [
      ["qi", "ساعات بابل", 25000, 9],
      ["qi", "Tigris Watches", 25000, 10],
      ["zain", "كتب الرصافة", 9000, 10],
      ["qi", "حلويات نينوى", 25000, 11],
      ["zain", "بيت الكوت", 9000, 12],
      ["qi", "أزياء النخيل", 25000, 13, "waiting"],
    ],
  },
];

const receiptsOf = ({ back, lines }: SampleDay, today: string): DayReceipt[] =>
  lines.map(([app, shop, iqd, hour, state = "in"], i) => ({
    id: `${back}-${i}`,
    tenant_id: "sample",
    shop,
    app,
    state,
    iqd,
    sent_at: `${addDays(today, -back)}T${String(hour).padStart(2, "0")}:${10 + i * 7}:00+03:00`,
    online: false,
    receipt_url: drawnReceipt(app === "qi" ? "Qi" : "Zain Cash", formatCount(iqd), `${app === "qi" ? "QI77419" : "ZC1182"}${back}${i}035`, addDays(today, -back)),
    receipt_kind: "image",
  }));

function sampleClose(day: SampleDay, now: number): DayClose {
  const today = dayOf(now);
  const sum = (app: CloseApp, state: DayReceipt["state"]) =>
    receiptsOf(day, today).reduce((total, line) => total + (line.app === app && line.state === state ? line.iqd : 0), 0);
  const sums = (app: CloseApp) => ({ in_iqd: sum(app, "in"), waiting_iqd: sum(app, "waiting"), refused_iqd: sum(app, "refused") });
  return {
    day: addDays(today, -day.back),
    ours: { qi: sums("qi"), zain: sums("zain") },
    by_hand_iqd: 0,
    // Each one closed the next morning.
    close: day.close
      ? {
          qi_iqd: day.close.qi,
          zain_iqd: day.close.zain,
          note: day.close.note ?? null,
          closed_by: day.close.by,
          closed_at: new Date(now - (day.back - 1) * 86_400_000).toISOString(),
        }
      : null,
  };
}

function sampleDays(now: number): MoneyClose {
  const today = dayOf(now);
  return { day: today, today, days: DAYS.map((day) => sampleClose(day, now)), receipts: receiptsOf(DAYS[DAYS.length - 1], today) };
}

export function CloseDaySample() {
  const [lang, setLang] = useMerchantsLang();
  const [data, setData] = useState(() => sampleDays(Date.now()));
  const shown = data.days.find((d) => d.day === data.day);
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="grid grid-cols-1 gap-3">
        <div className="flex justify-end">
          <MerchantsLangSwitch lang={lang} onChange={setLang} />
        </div>
        <CloseDayView
          key={`${data.day}:${shown?.close?.closed_at ?? "open"}`}
          data={data}
          saving={false}
          onPickDay={(day) =>
            setData((was) => {
              const picked = DAYS.find(({ back }) => addDays(was.today, -back) === day);
              return { ...was, day, receipts: picked ? receiptsOf(picked, was.today) : [] };
            })
          }
          onSave={(body) =>
            setData((was) => ({
              ...was,
              days: was.days.map((d) =>
                d.day === body.day
                  ? { ...d, close: { qi_iqd: body.qi_iqd, zain_iqd: body.zain_iqd, note: body.note, closed_by: "Ali", closed_at: new Date().toISOString() } }
                  : d,
              ),
            }))
          }
        />
      </div>
    </ConsoleLangProvider>
  );
}
