"use client";

import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import {
    useMetaAdAccounts,
    useMetaAdsConnect,
    useMetaAdsSharing,
    useMetaSharedAccounts,
    type MetaAdsConnection,
    type MetaAdsLinkKind,
} from "@/hooks/use-meta-ads";
import { CARD } from "@/components/ads/page/ads-ui";
import { AdsTrust } from "@/components/ads/page/ads-account-card";
import { SetupWelcome } from "./setup-welcome";
import { SetupConnect } from "./setup-connect";
import { SetupAccount } from "./setup-account";
import { SetupTracking } from "./setup-tracking";

export type SetupStep = "welcome" | "connect" | "account" | "tracking";
const STEPS = ["connect", "account", "tracking"] as const;

interface AdsSetupProps {
    /** Where to open: the welcome for a shop with no link, or straight to a step when changing one. */
    entry: SetupStep;
    existing: MetaAdsConnection | null;
    canManage: boolean;
    /** The merchant left the welcome: the page keeps the setup open until it ends, even once the link is saved. */
    onStarted: () => void;
    onDone: () => void;
    /** Null on a first setup: «بعدين» goes back to the welcome instead. */
    onClose: (() => void) | null;
}

const DEFAULT_RATE = 1500;

/**
 * The first-time Meta setup (Ali's concept 2A, 2026-11-29): a welcome, then
 * three calm steps. Connect (share the ad account with Fermi's Meta business
 * while that is switched on, 1B, or paste a read-only token), pick the ad
 * account and the dollar rate, then the tracking link while the first 90 days
 * come in from Meta. The same steps reopen from the page to change the
 * account or the way it is linked.
 */
export function AdsSetup({ entry, existing, canManage, onStarted, onDone, onClose }: AdsSetupProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [step, setStep] = useState<SetupStep>(entry);
    // Null keeps the saved token (picking another account it can read).
    const [token, setToken] = useState<string | null>(null);
    const [rate, setRate] = useState(existing?.usd_to_iqd ?? DEFAULT_RATE);
    const [accountId, setAccountId] = useState<string | null>(existing?.ad_account_id ?? null);
    const [link, setLink] = useState<MetaAdsLinkKind>(existing?.link_kind ?? "token");
    // The last «I shared it» found nothing that goes to this store.
    const [sharedNone, setSharedNone] = useState(false);
    const sharing = useMetaAdsSharing().data ?? null;
    const accounts = useMetaAdAccounts();
    const shared = useMetaSharedAccounts();
    const connect = useMetaAdsConnect();
    const listed = useRef(false);
    const list = link === "partner" ? shared : accounts;

    // Changing the account of a saved link: list what the saved link can read straight away.
    useEffect(() => {
        if (entry !== "account" || listed.current) return;
        listed.current = true;
        if (existing?.link_kind === "partner") shared.mutate();
        else accounts.mutate(null);
    }, [entry, existing?.link_kind, accounts, shared]);

    const lookForShared = () => {
        setSharedNone(false);
        shared.mutate(undefined, {
            onSuccess: (found) => {
                if (found.length === 0) {
                    setSharedNone(true);
                    return;
                }
                setLink("partner");
                setStep("account");
            },
        });
    };

    const go = (next: SetupStep) => {
        if (step === "welcome") onStarted();
        setStep(next);
    };

    if (step === "welcome") {
        return <SetupWelcome canManage={canManage} onStart={() => go("connect")} />;
    }

    const at = STEPS.indexOf(step);
    return (
        <div className="mx-auto max-w-[1120px] space-y-6" data-testid="ads-setup" data-step={step}>
            <div className="flex items-center justify-between gap-4">
                <ol className="flex flex-wrap items-center gap-2">
                    {STEPS.map((s, i) => (
                        <li key={s} className="flex items-center gap-2">
                            {i > 0 && <span className="h-px w-8 bg-[var(--card-border)]" aria-hidden="true" />}
                            <span
                                className={cn(
                                    "flex size-7 items-center justify-center rounded-full text-[12.5px] font-semibold",
                                    i < at
                                        ? "bg-emerald-600 text-white"
                                        : i === at
                                          ? "bg-stone-900 text-stone-50 dark:bg-primary dark:text-primary-foreground"
                                          : "border border-[var(--card-border)] text-muted",
                                )}
                                aria-current={i === at ? "step" : undefined}
                            >
                                {i < at ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
                            </span>
                            <span className={cn("text-[13.5px]", i === at ? "font-semibold text-foreground" : "text-muted")} dir={dir}>
                                {t(`adsPage.setup.step.${s}`)}
                            </span>
                        </li>
                    ))}
                </ol>
                {step !== "tracking" && (
                    <button
                        type="button"
                        onClick={() => (onClose ? onClose() : setStep("welcome"))}
                        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted underline decoration-foreground/20 underline-offset-4 hover:text-foreground"
                    >
                        {onClose && <X className="size-3.5" aria-hidden="true" />}
                        {onClose ? t("adsPage.setup.close") : t("adsPage.setup.later")}
                    </button>
                )}
            </div>

            {step === "tracking" ? (
                <SetupTracking
                    status={connect.status}
                    error={connect.error?.message ?? null}
                    again={existing?.ad_account_id === accountId}
                    onRetry={() => setStep("account")}
                    onDone={onDone}
                />
            ) : (
                <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
                    <div className={cn(CARD, "p-7")}>
                        {step === "connect" && (
                            <SetupConnect
                                checking={accounts.isPending}
                                error={accounts.isError ? accounts.error.message : null}
                                onBack={onClose ? null : () => setStep("welcome")}
                                onSubmit={(pasted) => {
                                    setToken(pasted);
                                    accounts.mutate(pasted, {
                                        onSuccess: () => {
                                            setLink("token");
                                            setStep("account");
                                        },
                                    });
                                }}
                                share={
                                    sharing
                                        ? {
                                              businessId: sharing.businessId,
                                              looking: shared.isPending,
                                              error: shared.isError ? shared.error.message : null,
                                              none: sharedNone,
                                              onShared: lookForShared,
                                          }
                                        : null
                                }
                            />
                        )}
                        {step === "account" && (
                            <SetupAccount
                                source={link}
                                accounts={list.data ?? null}
                                loading={list.isPending}
                                error={list.isError ? list.error.message : null}
                                currentId={existing?.ad_account_id ?? null}
                                selected={accountId}
                                onSelect={setAccountId}
                                rate={rate}
                                onRate={setRate}
                                onBack={() => setStep("connect")}
                                onSubmit={(id) => {
                                    connect.reset();
                                    connect.mutate({ adAccountId: id, link, accessToken: link === "token" ? token : null, usdToIqd: rate });
                                    setStep("tracking");
                                }}
                            />
                        )}
                    </div>
                    <aside className={cn(CARD, "h-fit p-6")}>
                        <AdsTrust />
                    </aside>
                </div>
            )}
        </div>
    );
}
