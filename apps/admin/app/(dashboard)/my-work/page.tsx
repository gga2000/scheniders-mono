"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHead, SkeletonRows } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { ShopWindowHost } from "@/components/merchants/shop-window/shop-window";
import { MyWorkView } from "@/components/my-work/my-work-view";
import { GiveTaskDialog } from "@/components/my-work/give-task-dialog";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { MY_WORK_KEY, useMyWork } from "@/hooks/use-my-work";
import { usePayingGoal } from "@/hooks/use-paying-goal";
import { hasPermission } from "@/lib/admin-permissions";
import { ConsoleLangProvider, useMerchantsLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { formatDay } from "@/lib/format";
import { sendStep } from "@/lib/send-json";
import { useShopWindow } from "@/store/use-shop-window";

/**
 * My work (admin app package 4, idea 10): what is the signed-in person's
 * today, as one to-do list with the day and the paying-shops goal on top
 * (round 2, Ali 16 Dec 2026). Arabic first, with the same عربي / EN switch as
 * Merchants. A super admin picks anyone on the team to see their page, and
 * gives anyone a task.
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
  const canGiveTasks = role !== null && hasPermission(role, "give_staff_tasks");
  const goal = usePayingGoal();
  const queryClient = useQueryClient();
  const [giveTo, setGiveTo] = useState<string | null>(null);
  const tick = useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) =>
      sendStep(`/api/staff-tasks/${id}`, { done }, "PATCH", undefined, t("The tick was not saved.", "الشطب ما انحفظ.")),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MY_WORK_KEY }),
    onError: (error) => toast.error(error.message),
  });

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
        <div className="grid gap-4" aria-label={t("Loading", "دا نحمّل")}>
          <SkeletonRows count={1} row="h-[92px]" />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
            <SkeletonRows count={7} row="h-[62px]" />
            <SkeletonRows count={2} row="h-[230px]" />
          </div>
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
          goal={goal.data ?? null}
          onGiveTask={canGiveTasks ? setGiveTo : undefined}
          onTickTask={(id, done) => tick.mutate({ id, done })}
          tickingTaskId={tick.isPending ? (tick.variables?.id ?? null) : null}
        />
      )}
      {canGiveTasks && work && (
        <GiveTaskDialog personId={giveTo} people={work.team.map((m) => ({ id: m.id, name: m.name }))} onClose={() => setGiveTo(null)} />
      )}
    </div>
  );
}
