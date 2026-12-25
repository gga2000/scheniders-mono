"use client";

import { useQuery } from "@tanstack/react-query";
import { FlaskConical } from "lucide-react";
import { usePracticeOrderActions } from "@/components/merchant-guide/use-merchant-guide-data";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { orderKeys } from "@/hooks/use-orders-query";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";

/** The guide's practice orders still in the shop: said apart from every number, in the purple of their stamp, and cleared from here. */
export function PracticeBox({ tenantId }: { tenantId: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { end, ending } = usePracticeOrderActions(tenantId);
    const { data: count } = useQuery({
        // Under the orders' own keys, so clearing them (or the guide ending the practice) reads it again.
        queryKey: [...orderKeys.all, "practice-count", tenantId],
        queryFn: async () => {
            const { count: left, error } = await supabase
                .from("orders")
                .select("id", { count: "exact", head: true })
                .eq("tenant_id", tenantId)
                .eq("guide_practice", true)
                .is("deleted_at", null);
            if (error) throw error;
            return left ?? 0;
        },
    });
    if (!count) return null;
    const clear = (): void => {
        end(undefined).catch(() => toast.error(t("firstDays.practice.failed")));
    };
    return (
        <section data-testid="first-days-practice" className="flex items-center gap-4 rounded-[28px] border-2 border-dashed border-purple-400 bg-[var(--card-bg)] p-5 text-foreground">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-purple-100 text-purple-700">
                <FlaskConical className="h-5 w-5" aria-hidden="true" />
            </span>
            <div dir={dir} className="min-w-0 flex-1 text-left">
                <h2 className="text-lg font-bold">
                    {t("firstDays.practice.title")} <span className="tabular-nums">({count})</span>
                </h2>
                <p className="text-sm text-muted">{t("firstDays.practice.note")}</p>
            </div>
            <button
                type="button"
                onClick={clear}
                disabled={ending}
                data-testid="first-days-practice-clear"
                className="h-11 shrink-0 rounded-full border border-[var(--card-border)] px-6 text-[15px] font-bold hover:bg-[var(--background)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 disabled:opacity-60"
            >
                <span dir={dir}>{t("firstDays.practice.clear")}</span>
            </button>
        </section>
    );
}
