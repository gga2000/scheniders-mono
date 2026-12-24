"use client";

// =====================================================================
// PairAnswer: «تفتح حسابك على هذا الكمبيوتر؟» on the phone
// =====================================================================
// The code on a computer's sign-in page opens this (lib/computer-sign-in.ts).
// It names the computer (browser, system, and the city or country it asked
// from) and asks once. The person picks the number the computer shows from
// three; yes with that number signs that computer in as this person, any
// other number closes the code. That is what stops a code someone sent by
// link (security audit A-02): with no computer in front of them there is no
// number to match. The page also warns plainly against such codes. Signed out
// here, the person signs in first and comes back.
// =====================================================================

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Check, Laptop, Loader2, X } from "lucide-react";
import { z } from "zod";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useStoreName } from "@/hooks/use-store-name";
import { authedFetch } from "@/lib/authed-fetch";
import { SIGN_IN_CHOICE_COUNT, computerSignInPath, describePlace } from "@/lib/computer-sign-in";
import { rememberComputerOpened } from "@/lib/computer-setup-hints";
import { cn } from "@/lib/utils";

const detailSchema = z.object({
    success: z.literal(true),
    data: z.object({
        browser: z.string(),
        os: z.string(),
        country: z.string().nullable(),
        city: z.string().nullable(),
        choices: z.array(z.number().int()).length(SIGN_IN_CHOICE_COUNT),
        created_at: z.string(),
        state: z.enum(["waiting", "approved", "declined", "expired", "used"]),
    }),
});
type Detail = z.infer<typeof detailSchema>["data"];

class GoneError extends Error {}

async function readDetail(id: string): Promise<Detail> {
    const res = await authedFetch(`/api/auth/computer-sign-in/${id}`);
    if (res.status === 410) throw new GoneError("expired");
    if (!res.ok) throw new Error(`computer sign-in look failed: HTTP ${res.status}`);
    return detailSchema.parse(await res.json()).data;
}

type Answer = { answer: "yes"; number: number } | { answer: "no" };

const answeredSchema = z.object({
    success: z.literal(true),
    data: z.object({ answer: z.enum(["yes", "no", "wrong_number"]) }),
});
type Outcome = z.infer<typeof answeredSchema>["data"]["answer"];

async function sendAnswer(id: string, answer: Answer): Promise<Outcome> {
    const res = await authedFetch(`/api/auth/computer-sign-in/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(answer),
    });
    if (res.status === 410) throw new GoneError("expired");
    if (!res.ok) throw new Error(`computer sign-in answer failed: HTTP ${res.status}`);
    return answeredSchema.parse(await res.json()).data.answer;
}

function regionName(country: string, language: string): string {
    return new Intl.DisplayNames([language], { type: "region" }).of(country) ?? country;
}

export function PairAnswer({ id }: { id: string }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const { user, tenantId, isLoading } = useAuth();
    const { data: shopName } = useStoreName(user ? tenantId : null);
    const [now] = useState(() => Date.now());
    const [picked, setPicked] = useState<number | null>(null);

    // Signed out on this phone (the camera opened another browser): sign in, then back here.
    useEffect(() => {
        if (!isLoading && !user) router.replace(`/login?returnTo=${encodeURIComponent(computerSignInPath(id))}`);
    }, [isLoading, user, router, id]);

    const detail = useQuery({
        queryKey: ["computer-sign-in", id],
        queryFn: () => readDetail(id),
        enabled: !!user,
        retry: (count, error) => !(error instanceof GoneError) && count < 2,
        staleTime: Infinity,
    });
    const answer = useMutation({
        mutationFn: (choice: Answer) => sendAnswer(id, choice),
        onSuccess: (outcome) => {
            if (outcome === "yes") rememberComputerOpened();
        },
    });

    const backToApp = () => router.push("/orders");

    if (isLoading || !user || detail.isPending) {
        return (
            <div role="status" className="flex items-center justify-center gap-2 py-16 text-[14px] text-[#8A847A]">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                <bdi>{t("pair.loading")}</bdi>
            </div>
        );
    }

    const expired =
        detail.error instanceof GoneError ||
        answer.error instanceof GoneError ||
        (detail.data !== undefined && detail.data.state !== "waiting" && !answer.isSuccess);

    if (answer.isSuccess || expired) {
        const opened = answer.data === "yes";
        const closedAs = answer.data === "no" ? "declined" : answer.data === "wrong_number" ? "wrong" : "expired";
        const title = opened ? t("pair.opened.title") : t(`pair.${closedAs}.title`);
        const body = opened ? t("pair.opened.body") : t(`pair.${closedAs}.body`);
        return (
            <div className="flex flex-col items-center gap-4 py-8 text-center" data-testid={opened ? "pair-opened" : answer.data === "wrong_number" ? "pair-wrong-number" : "pair-closed"}>
                <span className="grid h-16 w-16 place-items-center rounded-full bg-[#1E1E1E]">
                    {opened ? <Check className="h-8 w-8 text-[#E5243B]" aria-hidden /> : <X className="h-8 w-8 text-[#E5243B]" aria-hidden />}
                </span>
                <h1 dir={dir} className="text-[24px] font-bold leading-snug text-[#1E1E1E]">{title}</h1>
                <p dir={dir} className="max-w-xs text-[15px] leading-relaxed text-[#8A847A]">{body}</p>
                <button
                    type="button"
                    onClick={backToApp}
                    className="mt-2 h-12 w-full rounded-2xl bg-[#1E1E1E] text-[15px] font-semibold text-white hover:bg-black active:scale-[0.99] transition"
                >
                    {t("pair.back")}
                </button>
            </div>
        );
    }

    if (detail.isError || !detail.data) {
        return (
            <div role="alert" className="flex flex-col items-center gap-4 py-12 text-center">
                <p dir={dir} className="text-[15px] text-[#1E1E1E]">{t("pair.failed")}</p>
                <button type="button" onClick={() => void detail.refetch()} className="h-11 rounded-2xl bg-[#1E1E1E] px-6 text-[14px] font-semibold text-white">
                    {t("computerSetup.scanner.retry")}
                </button>
            </div>
        );
    }

    const d = detail.data;
    const browser = d.browser ? t(`pair.name.${d.browser}`, d.browser) : "";
    const os = d.os ? t(`pair.name.${d.os}`, d.os) : "";
    const machine = browser && os ? t("pair.device", { browser, os }) : os || browser || t("pair.deviceUnknown");
    const place = describePlace(d.city, d.country, language);
    const device = place ? t("pair.devicePlace", { device: machine, place }) : machine;
    const minutes = Math.floor((now - Date.parse(d.created_at)) / 60_000);
    const when = minutes < 1 ? t("pair.justNow") : t("pair.minutesAgo", { count: minutes });
    const abroad = d.country !== null && d.country !== "IQ";
    const busy = answer.isPending;
    const sending = answer.isPending ? answer.variables.answer : null;

    return (
        <div className="flex flex-col gap-5" data-testid="pair-ask">
            <h1 dir={dir} className="text-left font-[family-name:var(--font-fermi-display),var(--font-geist-sans)] text-[30px] font-bold leading-[1.2] tracking-tight text-[#1E1E1E]">
                {t("pair.title")}
            </h1>

            <div className="flex items-center gap-3 rounded-2xl border border-[#E2DCCF] bg-white px-4 py-3.5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#1E1E1E]">
                    <Laptop className="h-5 w-5 text-[#E5243B]" aria-hidden />
                </span>
                <div dir={dir} className="min-w-0 flex-1 text-left">
                    <p className="text-[15px] font-semibold text-[#1E1E1E]" data-testid="pair-device">{device}</p>
                    <p className="text-[13px] text-[#8A847A]">{when}</p>
                </div>
            </div>

            <div className="grid gap-2.5">
                <p id="pair-number-title" dir={dir} className="text-left text-[16px] font-semibold text-[#1E1E1E]">
                    {t("pair.number.title")}
                </p>
                <div role="group" aria-labelledby="pair-number-title" className="grid grid-cols-3 gap-2.5">
                    {d.choices.map((choice) => (
                        <button
                            key={choice}
                            type="button"
                            onClick={() => setPicked(choice)}
                            disabled={busy}
                            aria-pressed={picked === choice}
                            data-testid="pair-choice"
                            className={cn(
                                "h-14 rounded-2xl border text-[24px] font-bold tabular-nums transition active:scale-[0.98] disabled:opacity-60",
                                picked === choice ? "border-[#1E1E1E] bg-[#1E1E1E] text-white" : "border-[#E2DCCF] bg-white text-[#1E1E1E] hover:bg-[#FAF8F3]",
                            )}
                        >
                            {choice}
                        </button>
                    ))}
                </div>
            </div>

            <p dir={dir} className="text-left text-[15px] leading-relaxed text-[#5F5A52]">
                {shopName ? t("pair.body", { shop: shopName }) : t("pair.bodyNoShop")}
            </p>

            <div dir={dir} className="flex items-start gap-2.5 rounded-2xl bg-[#FFF6D6] px-4 py-3 text-left text-[13.5px] leading-relaxed text-[#5A4A10]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <div className="grid gap-1">
                    {abroad && d.country && <p className="font-semibold" data-testid="pair-abroad"><bdi>{t("pair.abroad", { country: regionName(d.country, language) })}</bdi></p>}
                    <p><bdi>{t("pair.warn")}</bdi></p>
                </div>
            </div>

            {answer.isError && (
                <p role="alert" dir={dir} className="text-left text-[14px] text-[#E5243B]">{t("pair.failed")}</p>
            )}

            <div className="grid gap-2.5">
                <button
                    type="button"
                    onClick={() => {
                        if (picked !== null) answer.mutate({ answer: "yes", number: picked });
                    }}
                    disabled={busy || picked === null}
                    data-testid="pair-yes"
                    className="flex h-[54px] items-center justify-center gap-2 rounded-2xl bg-[#1E1E1E] text-[15.5px] font-semibold text-white hover:bg-black active:scale-[0.99] disabled:opacity-60 transition"
                >
                    {sending === "yes" ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5 text-[#E5243B]" aria-hidden />}
                    {t("pair.yes")}
                </button>
                <button
                    type="button"
                    onClick={() => answer.mutate({ answer: "no" })}
                    disabled={busy}
                    data-testid="pair-no"
                    className="h-12 rounded-2xl border border-[#E2DCCF] bg-white text-[15px] font-semibold text-[#1E1E1E] hover:bg-[#FAF8F3] disabled:opacity-60 transition"
                >
                    {t("pair.no")}
                </button>
            </div>
        </div>
    );
}
