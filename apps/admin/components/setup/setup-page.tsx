"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { PageHead } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useStaffTexts } from "@/hooks/use-staff-texts";
import { adminFetch } from "@/lib/admin-fetch";
import { ConsoleLangProvider, useMerchantsLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { sendStep } from "@/lib/send-json";
import { setupFactsSchema, setupQueue, storeLinkMessage } from "@/lib/shop-setup";
import { trialTracksSchema } from "@/lib/trial-tracks";
import { SetupDesk, SetupDeskEmpty, SetupQueue, type SetupStepAction } from "./setup-view";

const SETUP_KEY = ["admin", "setup"] as const;

/** Set-up calls: ?shop=<id> opens a shop's desk, from the list, My work or a phone alert. */
export function SetupPage() {
  const [lang, setLang] = useMerchantsLang();
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="p-4 md:p-6">
        <SetupScreen lang={lang} onLang={setLang} />
      </div>
    </ConsoleLangProvider>
  );
}

function SetupScreen({ lang, onLang }: { lang: ConsoleLang; onLang: (lang: ConsoleLang) => void }) {
  const t = useT();
  const router = useRouter();
  const asked = useSearchParams().get("shop");
  const picked = z.string().uuid().safeParse(asked).data ?? null;
  const tick = useLiveTick(60_000);
  const now = useMemo(() => new Date(tick), [tick]);

  const tracks = useQuery({
    queryKey: [...SETUP_KEY, "queue"],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/trials/tracks"), "the new shops");
      return z.object({ tracks: trialTracksSchema }).parse(await res.json()).tracks;
    },
    refetchInterval: pollEvery(60_000),
  });

  return (
    <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-5">
      <PageHead title={t("Set-up calls", "اتصالات التجهيز")} note={t("Set a new shop up with the owner on the phone.", "جهز المتجر الجديد ويا صاحبه على التلفون.")}>
        <MerchantsLangSwitch lang={lang} onChange={onLang} />
      </PageHead>
      <StaleLine read={tracks} what={t("the new shops", "المتاجر الجديدة")} kept="list" />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        {tracks.isLoading ? (
          <Loading />
        ) : !tracks.data ? (
          <LoadError what={t("the new shops", "المتاجر الجديدة")} shows="list" error={tracks.error} onRetry={() => tracks.refetch()} retrying={tracks.isFetching} />
        ) : (
          <SetupQueue rows={setupQueue(tracks.data, now)} now={now} picked={picked} onPick={(id) => router.replace(`/setup?shop=${id}`, { scroll: false })} />
        )}
        {picked ? <ShopDesk key={picked} shopId={picked} /> : <SetupDeskEmpty lang={lang} />}
      </div>
    </div>
  );
}

function Loading() {
  const t = useT();
  return (
    <div className="flex justify-center py-24">
      <Loader2 className="h-7 w-7 animate-spin text-foreground/70" aria-label={t("Loading", "دا نحمّل")} />
    </div>
  );
}

function ShopDesk({ shopId }: { shopId: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const { overrides } = useStaffTexts();
  const read = useQuery({
    queryKey: [...SETUP_KEY, "shop", shopId],
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch(`/api/setup/${shopId}`), "this shop");
      return setupFactsSchema.parse(await res.json());
    },
    // Every 5 seconds on a call, so a step ticks while the owner is still talking.
    refetchInterval: (query) => pollEvery(query.state.data?.call ? 5_000 : 30_000)(query),
  });
  const reread = () => queryClient.invalidateQueries({ queryKey: SETUP_KEY });

  const step = useMutation({
    mutationFn: (name: SetupStepAction) => sendStep(`/api/setup/${shopId}/step`, { step: name }, "POST", undefined, t("The step was not saved.", "الخطوة ما انحفظت.")),
    onSuccess: (_, name) => {
      if (name === "finish") toast.success(t("Call finished. The welcome call is ticked off.", "خلص الاتصال، وانشطب اتصال الترحيب."));
      return reread();
    },
    onError: (error) => {
      toast.error(error.message);
      void reread();
    },
  });
  const prices = useMutation({
    mutationFn: (body: { baghdad: number; others: number }) => sendStep(`/api/setup/${shopId}/delivery-prices`, body, "POST", undefined, t("The prices were not saved.", "الأسعار ما انحفظت.")),
    onSuccess: () => {
      toast.success(t("Delivery prices are on the store.", "أسعار التوصيل صارت بالمتجر."));
      return reread();
    },
    onError: (error) => {
      toast.error(error.message);
      void reread();
    },
  });

  if (read.isLoading) return <Loading />;
  if (!read.data) return <LoadError what={t("this shop", "هذا المتجر")} error={read.error} onRetry={() => read.refetch()} retrying={read.isFetching} />;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <StaleLine read={read} what={t("this shop", "هذا المتجر")} />
      <SetupDesk
        facts={read.data}
        linkMessage={storeLinkMessage(read.data, overrides)}
        onStep={(name) => step.mutate(name)}
        onSavePrices={(body) => prices.mutate(body)}
        saving={step.isPending ? (step.variables ?? null) : prices.isPending ? "prices" : null}
      />
    </div>
  );
}
