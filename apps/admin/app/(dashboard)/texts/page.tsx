"use client";

import { useMemo } from "react";
import { PageHead } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { StaffTextsView } from "@/components/texts/staff-texts-view";
import { useCan } from "@/hooks/use-admin-auth";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useStaffTexts } from "@/hooks/use-staff-texts";
import { ConsoleLangProvider, useConsoleLang, useMerchantsLang, useT } from "@/lib/console-lang";

/** «WhatsApp texts» (build plan package 2, idea 25). Arabic first; every staff member reads, a super admin edits. */
export default function StaffTextsPage() {
  const [lang, setLang] = useMerchantsLang();
  return (
    <ConsoleLangProvider lang={lang}>
      <StaffTexts langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />} />
    </ConsoleLangProvider>
  );
}

function StaffTexts({ langSwitch }: { langSwitch: React.ReactNode }) {
  const t = useT();
  const lang = useConsoleLang();
  const can = useCan();
  const tick = useLiveTick(60_000);
  const now = useMemo(() => new Date(tick), [tick]);
  const { read } = useStaffTexts();

  return (
    <div className="space-y-5 p-4 md:p-6" lang={lang}>
      <PageHead
        title={t("WhatsApp texts", "نصوص الواتساب")}
        note={t(
          "What staff send shop owners from their own WhatsApp, as the owner reads it.",
          "اللي يدزه الموظفين لأصحاب المتاجر من واتسابهم، مثل ما يقراه صاحب المتجر.",
        )}
      >
        {langSwitch}
      </PageHead>
      <StaleLine read={read} what={t("the WhatsApp texts", "نصوص الواتساب")} kept="list" />
      {read.isError && !read.data ? (
        <LoadError what={t("the WhatsApp texts", "نصوص الواتساب")} error={read.error} onRetry={() => read.refetch()} retrying={read.isFetching} shows="list" />
      ) : read.data ? (
        <StaffTextsView rows={read.data} canEdit={can("edit_staff_texts")} now={now} />
      ) : (
        <div className="space-y-3" aria-label={t("Loading", "دنقرا")}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[120px] animate-pulse rounded-2xl bg-foreground/[0.06]" />
          ))}
        </div>
      )}
    </div>
  );
}
