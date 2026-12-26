"use client";

import { Monitor, ScanLine } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";

// The camera code loads only when the merchant asks to scan.
const PairCodeScanner = dynamic(() => import("@/components/computer-setup/pair-code-scanner").then((m) => ({ default: m.PairCodeScanner })), { ssr: false });

/**
 * What a phone shows in place of a tool built for the computer (lib/phone-app.ts):
 * what the page is, the scan that signs the computer in, and a way through for
 * the merchant who wants the page here anyway.
 */
export function ComputerOnlyScreen({ nameKey, onOpenAnyway }: { nameKey: string; onOpenAnyway: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [scanning, setScanning] = useState(false);
    return (
        <div data-testid="computer-only-screen" dir={dir} className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-5 px-6 py-10 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-3xl bg-[var(--nav-accent)] text-[var(--nav-accent-fg)]">
                <Monitor className="h-9 w-9" strokeWidth={1.8} />
            </span>
            <div className="space-y-2">
                <h1 className="text-2xl font-bold leading-tight text-foreground">{t("phone.computer.title")}</h1>
                <p className="text-[15px] leading-relaxed text-[var(--foreground-muted)]">{t("phone.computer.body", { page: t(nameKey) })}</p>
            </div>
            <div className="w-full space-y-2.5">
                <button
                    type="button"
                    onClick={() => setScanning(true)}
                    className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-foreground px-5 text-base font-bold text-background active:scale-[0.98]"
                >
                    <ScanLine className="h-5 w-5" />
                    {t("phone.computer.scan")}
                </button>
                <p className="text-[13px] leading-relaxed text-[var(--foreground-muted)]">{t("phone.computer.scanHint")}</p>
                <QuietLink
                    href="/dashboard"
                    className="flex min-h-[52px] w-full items-center justify-center rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 text-base font-semibold text-foreground active:scale-[0.98]"
                >
                    {t("phone.computer.back")}
                </QuietLink>
            </div>
            <button type="button" onClick={onOpenAnyway} className="min-h-[44px] px-3 text-sm font-medium text-[var(--foreground-muted)] underline underline-offset-4">
                {t("phone.computer.openAnyway")}
            </button>
            {scanning && <PairCodeScanner onClose={() => setScanning(false)} />}
        </div>
    );
}
