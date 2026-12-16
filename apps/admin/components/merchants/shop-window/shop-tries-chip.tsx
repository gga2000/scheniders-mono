"use client";

import { useQuery } from "@tanstack/react-query";
import { FlaskConical } from "lucide-react";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatUntilDay } from "@/lib/format";
import { okOrLoadFailure } from "@/lib/load-failure";
import { toolName } from "@/lib/plan-control";

const triesSchema = z.object({
  tries: z.array(z.object({ feature_key: z.string(), is_on: z.boolean(), ends_at: z.string() })),
});

/**
 * "Trying: Price tests" in the shop window's header (build plan idea 28): a
 * tool Ali switched on for this shop only, until its end date. Nothing shows
 * when the shop tries nothing, or while the read fails.
 */
export function ShopTriesChip({ tenantId }: { tenantId: string }) {
  const t = useT();
  const lang = useConsoleLang();
  const read = useQuery({
    queryKey: ["admin", "shop-tries", tenantId],
    queryFn: async () =>
      triesSchema.parse(await okOrLoadFailure(await adminFetch(`/api/plans/tries?tenant=${tenantId}`), "the tools this shop is trying").json()),
    staleTime: 60_000,
  });
  const tries = read.data?.tries.filter((x) => x.is_on) ?? [];
  if (tries.length === 0) return null;
  const names = tries.map((x) => toolName(x.feature_key, t)).join(", ");
  const until = tries.map((x) => `${toolName(x.feature_key, t)}: ${formatUntilDay(x.ends_at, new Date(), lang)}`).join(" · ");

  return (
    <span
      className="inline-flex max-w-[260px] items-center gap-1.5 rounded-full bg-violet-100 px-2.5 py-0.5 text-[13px] font-semibold text-violet-800 dark:bg-violet-400/15 dark:text-violet-300"
      title={t(`Trying until it ends, whatever the plan says. ${until}`, `يجربها لحد ما تخلص، شنو ما جانت خطته. ${until}`)}
    >
      <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="truncate" dir="auto" title={names}>
        {t(`Trying: ${names}`, `يجرب: ${names}`)}
      </span>
    </span>
  );
}
