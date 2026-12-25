"use client";

import { useState } from "react";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { addDays, dayOf } from "@/lib/baghdad-day";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import type { DayClose, MoneyClose } from "@/lib/money-close";
import { CloseDayView } from "./close-day-view";

/*
 * Invented days for the Previews page: yesterday closed 25,000 apart, the day
 * before with a receipt under the wrong app, today still open.
 */

function sampleDays(now: number): MoneyClose {
  const today = dayOf(now);
  const day = (back: number, qi: number, zain: number, apps: [number, number] | null, by = "Karrar", note: string | null = null, waiting = 0): DayClose => ({
    day: addDays(today, -back),
    ours: {
      qi: { in_iqd: qi, waiting_iqd: waiting, refused_iqd: 0 },
      zain: { in_iqd: zain, waiting_iqd: 0, refused_iqd: 0 },
    },
    // Each one closed the next morning.
    close: apps && { qi_iqd: apps[0], zain_iqd: apps[1], note, closed_by: by, closed_at: new Date(now - (back - 1) * 86_400_000).toISOString() },
  });
  return {
    day: today,
    today,
    days: [
      day(6, 89000, 25000, [89000, 25000]),
      day(5, 0, 0, null),
      day(4, 50000, 9000, [50000, 9000], "Noor"),
      day(3, 114000, 0, [114000, 0]),
      day(2, 25000, 34000, [34000, 25000], "Noor"),
      day(1, 159000, 25000, [184000, 25000], "Karrar", "حولوا 25,000 الساعة 9 بالليل وما اكو وصل. راح أسأل متجر عطور الرافدين."),
      day(0, 75000, 18000, null, "", null, 25000),
    ],
  };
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
          onPickDay={(day) => setData((was) => ({ ...was, day }))}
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
