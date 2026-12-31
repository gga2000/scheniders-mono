"use client";

import { cn } from "@scheniders/shared";
import { accountHill, shortDay } from "@scheniders/shared/wholesale";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { grouped } from "@/lib/shop-link/words";
import { DISPLAY } from "../look";
import { useShop } from "../shop-context";

/** What is left between the two today, big, and the days that led to it. */
export function AccountHill() {
  const { page, words } = useShop();
  const { balance, today } = page;
  const tone = balance > 0 ? "red" : "green";
  const { sky, hill, ink } = HILL_TONES[tone];
  const days = accountHill(page.moves.filter((move) => move.adds !== 0).toReversed(), today);
  const last = days.length - 1;
  return (
    // The hill's own colour stands under its foot, so none of the sky shows round the bottom corners.
    <section className="flex min-h-[300px] flex-col overflow-hidden rounded-[26px]" style={{ background: `linear-gradient(to top, ${hill} 28px, ${sky} 0)`, color: ink }}>
      <div className="px-5 pt-5">
        <h2 className="text-left text-[17px] font-bold">{balance > 0 ? words.owes : balance < 0 ? words.his : words.account}</h2>
        <p className={cn("text-left text-[clamp(48px,16vw,72px)] font-bold leading-[1.05]", DISPLAY)}>{balance ? grouped(Math.abs(balance)) : words.clean}</p>
      </div>
      <HillChart
        className="min-h-[170px] flex-1" label={words.account} tone={tone} foot highlight={last}
        points={days.map((d, i) => ({ label: d.before ? "" : d.day === today ? words.ago(today, today) : shortDay(d.day), value: Math.max(0, d.balance), text: d.before || i === last ? "" : grouped(Math.max(0, d.balance)), at: d.at }))}
      />
    </section>
  );
}
