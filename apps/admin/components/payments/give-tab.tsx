"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift as GiftIcon, Loader2, Lock, Search } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { okOrLoadFailure } from "@/lib/load-failure";
import { formatDay, formatIQD, formatWhen } from "@/lib/format";
import { planLabel, type AdminAction } from "@/types/admin";
import { lockedBecause } from "@/lib/billing-lock-label";
import {
  GIFT_DESK_KEY,
  GIVE_STEPS,
  giftDeskSchema,
  giftShopStatus,
  giveStepFor,
  shopNumberFrom,
  type Gift,
  type GiftShop,
  type RecentGift,
} from "@/lib/gift-desk";
import { giftWhat } from "@/lib/gift-words";
import { NEEDS_MONEY_KEY } from "@/lib/needs-money";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { FieldInput } from "@/components/merchants/detail/action-ui";
import { GiveFreeDays } from "@/components/payments/give-free-days";
import { useConsoleLang, useT } from "@/lib/console-lang";

/**
 * Give (money desk g3, g4, k4): free days for one shop, found by its number,
 * written in the ledger as a gift with its worth, and the gifts given so far,
 * this shop's and the latest across shops. Only free days: no credit, no
 * discount. Trial days need extend_trial; days on a paid month and a free
 * unlock need a super admin, as on the shop page.
 */
export function GiveTab() {
  const t = useT();
  const { role } = useAdminAuth();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const [number, setNumber] = useState<number | null>(null);
  const [badNumber, setBadNumber] = useState(false);

  const read = useQuery({
    queryKey: [...GIFT_DESK_KEY, number],
    queryFn: async () => {
      const query = number === null ? "" : `?number=${number}`;
      const res = okOrLoadFailure(await adminFetch(`/api/money-desk/gifts${query}`), "the gifts");
      return giftDeskSchema.parse(await res.json());
    },
  });
  const { data, error, isLoading, isError, isFetching, refetch } = read;

  const find = (event: FormEvent) => {
    event.preventDefault();
    const next = typed.trim() === "" ? null : shopNumberFrom(typed);
    setBadNumber(typed.trim() !== "" && next === null);
    if (typed.trim() === "" || next !== null) setNumber(next);
  };
  const reread = () => {
    void queryClient.invalidateQueries({ queryKey: GIFT_DESK_KEY });
    void queryClient.invalidateQueries({ queryKey: NEEDS_MONEY_KEY });
  };

  return (
    <div data-testid="give-tab" className="space-y-4">
      <p className="text-[13px] text-foreground/70 max-w-2xl">
        {t(
          "Free days for a shop: a longer trial, free days on its month, or a free unlock. Each is written in the shop's wallet as a gift with what it is worth, and the reason stays with the team.",
          "أيام مجانية لمتجر: تجربة أطول، أو أيام مجانية على شهره، أو فتح ببلاش. كل وحدة تنكتب بمحفظة المتجر كهدية مع شكد تسوى، والسبب يبقى عند الفريق.",
        )}
      </p>

      <form onSubmit={find} className="flex max-w-md items-center gap-2" role="search" aria-label={t("Find a shop", "دوّر على متجر")}>
        <FieldInput
          inputMode="numeric"
          aria-label={t("Shop number", "رقم المتجر")}
          placeholder={t("Shop number, like 100095", "رقم المتجر، مثل 100095")}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          className="tabular-nums"
        />
        <button
          type="submit"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-2 text-[13px] font-semibold text-background hover:bg-foreground/85"
        >
          <Search className="h-4 w-4" aria-hidden />
          {t("Find", "دوّر")}
        </button>
      </form>
      {badNumber && <p className="text-[13px] text-[var(--ink-red)]">{t("A shop number is digits only, like 100095.", "رقم المتجر أرقام بس، مثل 100095.")}</p>}

      <StaleLine read={read} what={t("the gifts", "الهدايا")} kept="page" />
      {isError && !data ? (
        <LoadError compact what={t("the gifts", "الهدايا")} shows="page" onRetry={() => refetch()} retrying={isFetching} error={error} />
      ) : isLoading || !data ? (
        <div className="flex items-center justify-center py-16 text-foreground/70">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : (
        <>
          {data.searched !== null && !data.shop && (
            <p className="pastel-card p-4 text-sm text-foreground" data-testid="give-no-shop">
              {t(`No shop has the number ${data.searched}.`, `ماكو متجر رقمه ${data.searched}.`)}
            </p>
          )}
          {data.shop && (
            <ShopGive
              key={data.shop.tenant_id}
              shop={data.shop}
              can={(action) => (role ? hasPermission(role, action) : false)}
              reread={reread}
            />
          )}
          <section className="space-y-2" aria-label={t("Latest gifts", "آخر الهدايا")}>
            <h2 className="text-[15px] font-semibold text-foreground">{t("Latest gifts", "آخر الهدايا")}</h2>
            {data.recent.length === 0 ? (
              <p className="text-[13px] text-foreground/70">{t("No free days given yet.", "ماكو أيام مجانية انطت بعد.")}</p>
            ) : (
              <GiftTable gifts={data.recent} withShop />
            )}
          </section>
        </>
      )}
    </div>
  );
}

function ShopGive({ shop, can, reread }: { shop: GiftShop; can: (action: AdminAction) => boolean; reread: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const plan = shop.plan ? planLabel(shop.plan) : null;
  const chosen = giveStepFor(shop, lang);
  const ends = shop.status === "trial" ? shop.trial_ends_at : shop.current_period_end;
  return (
    <div className="space-y-3" data-testid="give-shop">
      <div className="pastel-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/merchants/${shop.tenant_id}`} dir="auto" className="text-[15px] font-semibold text-foreground hover:underline">
            {shop.business_name ?? t("Shop", "متجر")}
          </Link>
          {shop.display_id !== null && <span className="text-xs text-foreground/70 tabular-nums">#{shop.display_id}</span>}
          <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-xs font-semibold text-foreground/80">
            {giftShopStatus(shop, lang)}
          </span>
        </div>
        <p className="mt-1 text-[13px] text-foreground/80">
          {plan && (
            <>
              {t(`${plan} plan, ${formatIQD(shop.price_iqd)} a month`, `خطة ${plan}، ${formatIQD(shop.price_iqd)} بالشهر`)} ·{" "}
            </>
          )}
          {t("Wallet", "المحفظة")}{" "}
          <span className={shop.balance_iqd < 0 ? "font-semibold text-[var(--ink-red)]" : "font-semibold"}>
            {formatIQD(shop.balance_iqd)}
          </span>
          {ends && (
            <>
              {" "}
              ·{" "}
              {shop.status === "trial"
                ? t("Trial ends", "تنتهي التجربة")
                : shop.auto_renew === false
                  ? t("Month ends", "ينتهي الشهر")
                  : t("Renews", "يتجدد")}{" "}
              {formatDay(ends, new Date(), lang)}
            </>
          )}
        </p>
        {shop.lock_reason && (
          <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-[var(--ink-red)]">
            <Lock className="h-3 w-3" aria-hidden />
            {lockedBecause(shop.lock_reason, "", lang)}
          </p>
        )}
      </div>

      {"step" in chosen ? (
        <GiveFreeDays shop={shop} step={chosen.step} allowed={can(GIVE_STEPS[chosen.step].permission)} reread={reread} />
      ) : (
        <p className="pastel-card p-4 text-[13px] text-foreground" data-testid="give-why-not">
          {chosen.why}
        </p>
      )}

      <section className="space-y-2" aria-label={t("This shop's gifts", "هدايا هذا المتجر")}>
        <h2 className="text-[15px] font-semibold text-foreground">{t("This shop's gifts", "هدايا هذا المتجر")}</h2>
        {shop.gifts.length === 0 ? (
          <p className="text-[13px] text-foreground/70">{t("No free days given to this shop yet.", "ماكو أيام مجانية انطت لهذا المتجر بعد.")}</p>
        ) : (
          <GiftTable gifts={shop.gifts} />
        )}
      </section>
    </div>
  );
}

function GiftTable({ gifts, withShop = false }: { gifts: ReadonlyArray<Gift | RecentGift>; withShop?: boolean }) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <div className="pastel-card overflow-x-auto p-0">
      <table className="w-full text-sm" data-testid={withShop ? "gifts-latest" : "gifts-shop"}>
        <thead>
          <tr className="text-left text-xs text-foreground/70">
            {withShop && <th className="px-4 py-2.5 font-medium">{t("Shop", "المتجر")}</th>}
            <th className="px-4 py-2.5 font-medium">{t("Gave", "الهدية")}</th>
            <th className="px-4 py-2.5 text-right font-medium">{t("Worth", "تسوى")}</th>
            <th className="px-4 py-2.5 font-medium">{t("Until", "لحد")}</th>
            <th className="px-4 py-2.5 font-medium">{t("By", "منو")}</th>
            <th className="px-4 py-2.5 font-medium">{t("Reason", "السبب")}</th>
            <th className="px-4 py-2.5 font-medium">{t("When", "شوكت")}</th>
          </tr>
        </thead>
        <tbody>
          {gifts.map((gift) => (
            <tr key={gift.id} className="border-t border-[var(--card-border)] align-top" data-testid="gift-row">
              {withShop && "tenant_id" in gift && (
                <td className="px-4 py-2.5">
                  <Link href={`/merchants/${gift.tenant_id}`} dir="auto" className="font-medium text-foreground hover:underline">
                    {gift.business_name ?? t("Shop", "متجر")}
                  </Link>
                  {gift.display_id !== null && <span className="ml-1.5 text-xs text-foreground/70 tabular-nums">#{gift.display_id}</span>}
                </td>
              )}
              <td className="px-4 py-2.5 text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <GiftIcon className="h-3.5 w-3.5 text-foreground/70" aria-hidden />
                  {capitalised(giftWhat(gift.kind, gift.days, lang))}
                </span>
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums whitespace-nowrap">{formatIQD(gift.worth_iqd)}</td>
              <td className="px-4 py-2.5 whitespace-nowrap">{formatDay(gift.until, new Date(), lang)}</td>
              <td className="px-4 py-2.5 text-foreground/80">{gift.by}</td>
              <td className="px-4 py-2.5 text-foreground/80">
                {gift.reason ? <bdi>{gift.reason}</bdi> : <span className="text-foreground/50">{t("None", "ماكو")}</span>}
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap text-foreground/70">{formatWhen(gift.created_at, new Date(), lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function capitalised(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}
