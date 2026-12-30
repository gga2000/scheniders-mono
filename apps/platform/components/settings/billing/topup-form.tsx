"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { Check, Copy, FileText, ImageUp, Loader2 } from "lucide-react";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { balooArabic, balooDigits, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import {
    TOPUP_MAX_IQD,
    TOPUP_METHODS,
    TOPUP_MIN_IQD,
    TopupWaitingLimitError,
    receiptProblem,
    useWalletTopup,
    type TopupMethod,
    type TopupSuggestion,
} from "@/hooks/use-wallet-topup";
import { useQiTopup } from "@/hooks/use-qi-topup";
import { QiPay } from "./qi-pay";
import { ContactSupportButton } from "@/components/support/contact-support-button";

const AMOUNT_PRESETS = [25_000, 50_000, 100_000, 250_000];
const DIGITS = { fontFamily: "var(--font-fermi-digits), var(--font-geist-sans)" } as const;
const TILE = "rounded-[24px] border border-(--card-border) bg-(--card-bg) px-5 py-4";

/**
 * Pay in three taps (Fermi B3; look and order are Ali's vote, 24 Dec): copy
 * our number, send the money by Zain Cash or Qi, drop the receipt here. Our
 * team checks it and adds the money, which opens a locked shop once it covers
 * the plan; where it is meanwhile is PaymentTrack. The amount the shop needs
 * is filled in (`suggestion`: its next plan payment, and a month of its spend
 * when it has any). With Qi card payments switched on, Qi is paid on Qi's own
 * card page instead (QiPay) and the wallet fills by itself.
 */
export function TopupForm({
    suggestion = null,
    onSent,
    onCancel = null,
}: {
    suggestion?: TopupSuggestion | null;
    onSent?: () => void;
    /** Null where the form is the page's own business: on the lock screen. */
    onCancel?: (() => void) | null;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { paymentDetails, paymentDetailsLoading, submit } = useWalletTopup();
    const { enabled: qiEnabled } = useQiTopup();
    const formRef = useRef<HTMLDivElement>(null);
    // Opened from a refused receipt or a banner: bring the form into view.
    useEffect(() => {
        formRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    }, []);
    const [picked, setMethod] = useState<TopupMethod | null>(null);
    // Qi by card page when it is switched on; otherwise every method is by receipt,
    // and the form opens on one that has a number to pay to.
    const withNumber = TOPUP_METHODS.find((m) => paymentDetails?.[m]);
    const method: TopupMethod = picked ?? (qiEnabled ? "qi_card" : (withNumber ?? "zain_cash"));
    const qiOnline = method === "qi_card" && qiEnabled;
    const [amount, setAmount] = useState<number>(suggestion?.amount ?? 50_000);
    // The amount the plan needs is one the shop only reads; without one it picks.
    const [picking, setPicking] = useState(suggestion === null);
    const [file, setFile] = useState<File | null>(null);
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 1500);
        return () => clearTimeout(timer);
    }, [copied]);

    const number = paymentDetails?.[method] ?? null;
    const accountName = method === "qi_card" ? (paymentDetails?.qi_card_name ?? null) : null;
    // The suggestion comes first, so one tap picks it.
    const presets = suggestion && !AMOUNT_PRESETS.includes(suggestion.amount) ? [suggestion.amount, ...AMOUNT_PRESETS] : AMOUNT_PRESETS;
    const amountOk = Number.isInteger(amount) && amount >= TOPUP_MIN_IQD && amount <= TOPUP_MAX_IQD;
    const canSend = !!number && amountOk && !!file && !submit.isPending;

    const pickFile = (chosen: File | undefined) => {
        if (!chosen) return;
        const problem = receiptProblem(chosen);
        if (problem) {
            toast.error(t(problem === "size" ? "billing.topup.fileTooBig" : "billing.topup.fileType"));
            return;
        }
        setFile(chosen);
    };

    const copyNumber = async () => {
        if (!number) return;
        await navigator.clipboard.writeText(number);
        setCopied(true);
    };

    const send = () => {
        if (!canSend || !file) return;
        submit.mutate(
            { amount, method, file },
            {
                onSuccess: () => onSent?.(),
                onError: (err) =>
                    err instanceof TopupWaitingLimitError
                        ? toast.error(t("billing.topup.tooManyWaiting"))
                        : toast.error(t("billing.topup.failed"), err.message),
            },
        );
    };

    return (
        <div ref={formRef} className={cn(balooArabic.variable, balooDigits.variable, "@container grid grid-cols-1 gap-3")} data-testid="topup-form">
            <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
                {TOPUP_METHODS.map((m) => (
                    <button
                        key={m}
                        type="button"
                        aria-pressed={method === m}
                        onClick={() => setMethod(m)}
                        className={cn(
                            "h-10 rounded-full text-sm font-bold",
                            method === m ? "bg-(--card-bg) text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                        )}
                    >
                        {t(`billing.method.${m}`)}
                    </button>
                ))}
            </div>

            {qiOnline ? (
                <QiPay suggestedAmount={suggestion?.amount ?? null} onCancel={onCancel} />
            ) : (
                <>
                    <div className="rounded-[24px] p-5 text-white" style={{ background: HILL_TONES.red.hill }}>
                        <p dir={dir} className={cn(FERMI_DISPLAY, "text-left text-lg font-bold")}>{t("pay.number")}</p>
                        {paymentDetailsLoading ? (
                            <Loader2 className="mt-3 h-6 w-6 animate-spin text-white/60" />
                        ) : number ? (
                            <>
                                <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                                    <span className="text-[clamp(1.5rem,8cqw,2.5rem)] font-extrabold leading-tight tabular-nums" style={DIGITS} data-testid="topup-number">
                                        {number}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={copyNumber}
                                        className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold"
                                        style={{ color: HILL_TONES.red.hill }}
                                    >
                                        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                                        {t(copied ? "billing.topup.copied" : "billing.topup.copy")}
                                    </button>
                                </div>
                                {accountName && (
                                    <p dir={dir} className="mt-1 text-left text-sm text-white/70" data-testid="topup-account-name">
                                        {t("billing.topup.accountName", { name: accountName })}
                                    </p>
                                )}
                            </>
                        ) : (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                                <p dir={dir} className="text-left text-sm text-white/80">{t("billing.topup.noNumber")}</p>
                                <ContactSupportButton errorCode="billing.topup.noNumber" errorMessage={t("billing.topup.noNumber")} />
                            </div>
                        )}
                    </div>

                    <div className={TILE}>
                        <div className="flex items-end justify-between gap-3">
                            <div className="min-w-0">
                                <p dir={dir} className="text-left text-sm text-muted-foreground">{t("pay.amount")}</p>
                                <p className="text-[28px] font-extrabold leading-tight tabular-nums text-foreground" style={DIGITS} data-testid="topup-amount">
                                    <bdi>{formatIQD(amountOk ? amount : 0)}</bdi>
                                </p>
                            </div>
                            {!picking && (
                                <button type="button" onClick={() => setPicking(true)} className="h-10 rounded-full px-4 text-sm font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground">
                                    {t("pay.change")}
                                </button>
                            )}
                        </div>
                        {amountOk && amount === suggestion?.amount && (
                            <p dir={dir} className="mt-0.5 text-left text-xs text-muted-foreground" data-testid="topup-suggested">
                                {t(suggestion.covers === "month" ? "billing.topup.suggestedMonth" : "billing.topup.suggested", { amount: formatIQD(suggestion.amount) })}
                            </p>
                        )}
                        {picking && (
                            <div className="mt-3 grid gap-2">
                                <div className="flex flex-wrap gap-2">
                                    {presets.map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            aria-pressed={amount === preset}
                                            onClick={() => setAmount(preset)}
                                            className={cn(
                                                "h-10 rounded-full px-4 text-sm font-semibold tabular-nums",
                                                amount === preset ? "bg-foreground text-background" : "border border-(--card-border) hover:bg-muted/40",
                                            )}
                                        >
                                            {formatIQD(preset)}
                                        </button>
                                    ))}
                                </div>
                                <input
                                    type="number"
                                    inputMode="numeric"
                                    aria-label={t("billing.topup.amount")}
                                    min={TOPUP_MIN_IQD}
                                    max={TOPUP_MAX_IQD}
                                    step={1000}
                                    value={Number.isNaN(amount) ? "" : amount}
                                    onChange={(e) => setAmount(e.target.valueAsNumber)}
                                    className="h-11 w-full rounded-2xl border border-(--card-border) bg-background px-4 text-base tabular-nums"
                                />
                                {!amountOk && <p dir={dir} className="text-left text-xs text-red-600">{t("billing.topup.amountRange")}</p>}
                            </div>
                        )}
                    </div>

                    <ReceiptDrop file={file} onPick={pickFile} />

                    <div className="flex gap-2">
                        {onCancel && (
                            <button type="button" onClick={onCancel} className="h-14 rounded-full px-6 text-sm font-semibold text-muted-foreground hover:bg-muted/50 hover:text-foreground">
                                {t("billing.topup.cancel")}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={send}
                            disabled={!canSend}
                            data-testid="topup-send"
                            className={cn(FERMI_DISPLAY, "flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-[#E5243B] text-xl font-extrabold text-white hover:brightness-110 disabled:bg-muted disabled:text-muted-foreground disabled:hover:brightness-100")}
                        >
                            {submit.isPending && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
                            {t("pay.send")}
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}

/** Where the receipt goes in: clicked, dropped, or pasted from a screenshot anywhere on the page. */
function ReceiptDrop({ file, onPick }: { file: File | null; onPick: (file: File | undefined) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const input = useRef<HTMLInputElement>(null);
    const [over, setOver] = useState(false);
    const [picture, setPicture] = useState<string | null>(null);

    useEffect(() => {
        if (!file?.type.startsWith("image/")) return;
        const url = URL.createObjectURL(file);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- the address of the picked picture lives outside React and must be given back
        setPicture(url);
        return () => {
            URL.revokeObjectURL(url);
            setPicture(null);
        };
    }, [file]);

    useEffect(() => {
        const paste = (e: ClipboardEvent) => {
            const pasted = e.clipboardData?.files[0];
            if (pasted) onPick(pasted);
        };
        window.addEventListener("paste", paste);
        return () => window.removeEventListener("paste", paste);
    }, [onPick]);

    const drop = (e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        onPick(e.dataTransfer.files[0]);
    };

    return (
        <>
            <input
                ref={input}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                data-testid="topup-file"
                onChange={(e) => {
                    onPick(e.target.files?.[0]);
                    // The same file can be picked again after a refusal.
                    e.target.value = "";
                }}
            />
            <button
                type="button"
                onClick={() => input.current?.click()}
                onDragOver={(e) => {
                    e.preventDefault();
                    setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={drop}
                className={cn(
                    "flex min-h-28 w-full items-center gap-4 rounded-[24px] border-2 border-dashed px-5 py-4 text-left",
                    over ? "border-[#E5243B] bg-[#E5243B]/5" : file ? "border-solid border-(--card-border) bg-(--card-bg)" : "border-(--card-border) hover:bg-muted/30",
                )}
            >
                <span className="grid h-20 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-muted/60 text-muted-foreground">
                    {picture ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a picture still on the merchant's own computer
                        <img src={picture} alt="" className="h-full w-full object-cover" />
                    ) : file ? <FileText className="h-7 w-7" aria-hidden="true" /> : <ImageUp className="h-7 w-7" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                    <span dir={dir} className="block text-left text-base font-bold text-foreground">{t("pay.receipt")}</span>
                    <span dir={file ? "ltr" : dir} className={cn("block text-left text-sm text-muted-foreground", file && "truncate")}>{file ? file.name : t("pay.choose")}</span>
                </span>
                {file && <span className="shrink-0 text-sm font-semibold text-muted-foreground">{t("pay.replace")}</span>}
            </button>
        </>
    );
}
