"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { PageHead } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { ShopWindowHost } from "@/components/merchants/shop-window/shop-window";
import { MyWorkView } from "@/components/my-work/my-work-view";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useMyWork } from "@/hooks/use-my-work";
import { hasPermission } from "@/lib/admin-permissions";
import { ConsoleLangProvider, useMerchantsLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { formatDay } from "@/lib/format";
import { useShopWindow } from "@/store/use-shop-window";

/**
 * My work (admin app package 4, idea 10): what is the signed-in person's
 * today. Arabic first, with the same عربي / EN switch as Merchants. A super
 * admin picks anyone on Team today to see their page.
 */
export default function MyWorkPage() {
  const [lang, setLang] = useMerchantsLang();
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="p-4 md:p-6">
        <MyWorkScreen lang={lang} onLang={setLang} />
      </div>
      <ShopWindowHost />
    </ConsoleLangProvider>
  );
}

function MyWorkScreen({ lang, onLang }: { lang: ConsoleLang; onLang: (lang: ConsoleLang) => void }) {
  const t = useT();
  const { role, user } = useAdminAuth();
  const [person, setPerson] = useState<string | null>(null);
  const read = useMyWork(person);
  const openShop = useShopWindow((s) => s.open);
  const canOpenOthers = role !== null && hasPermission(role, "open_anyones_work");

  const work = read.data;
  // Also while someone else's page is loading or failed to load, so the way back never disappears.
  const lookingAtOther = person !== null || Boolean(work?.person && user?.id && work.person.id !== user.id);
  const now = work ? new Date(work.now) : new Date();

  return (
    <div className="mx-auto grid max-w-[1400px] gap-5">
      <PageHead
        title={t("My work", "شغلي")}
        note={
          work?.person
            ? `${work.person.name} · ${formatDay(now, now, lang)}`
            : undefined
        }
      >
        {lookingAtOther && (
          <button
            type="button"
            onClick={() => setPerson(null)}
            className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-[13px] font-semibold text-foreground hover:bg-foreground/5"
          >
            {t("Back to my work", "ارجع لشغلي")}
          </button>
        )}
        <MerchantsLangSwitch lang={lang} onChange={onLang} />
      </PageHead>

      {lookingAtOther && work?.person && (
        <p className="rounded-2xl bg-amber-100 px-4 py-2.5 text-[13px] font-medium text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
          {t(`You are looking at ${work.person.name}'s work. Nothing here changes for them.`, `دا تشوف شغل ${work.person.name}. ماكو شي يتغير عنده.`)}
        </p>
      )}

      <StaleLine read={read} what={t("the work list", "قائمة الشغل")} kept="list" />

      {read.isLoading ? (
        <div className="flex justify-center py-32">
          <Loader2 className="h-8 w-8 animate-spin text-foreground/70" aria-label={t("Loading", "دا نحمّل")} />
        </div>
      ) : !work ? (
        <LoadError what={t("your work list", "قائمة شغلك")} shows="list" error={read.error} onRetry={() => read.refetch()} retrying={read.isFetching} />
      ) : (
        <MyWorkView
          work={work}
          now={now}
          personId={work.person?.id ?? ""}
          onOpenShop={openShop}
          onPickPerson={canOpenOthers ? (id) => setPerson(id === user?.id ? null : id) : undefined}
        />
      )}
    </div>
  );
}
