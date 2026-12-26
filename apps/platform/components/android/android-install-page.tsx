"use client";

import Image from "next/image";
import { BellRing, Download, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { useTextDir } from "@/hooks/use-language";
import { ANDROID_APK_PATH } from "@/lib/android-app";

/**
 * Where a merchant gets the Fermi Android app (opened from the Settings QR).
 * Three pictured steps, because Android's "allow installs from this source"
 * prompt is where people stop when an app does not come from the Play Store.
 */
export function AndroidInstallPage() {
    const { t } = useLanguage();
    const dir = useTextDir();

    return (
        <main dir={dir} className="mx-auto flex min-h-screen max-w-md flex-col px-5 pb-10 pt-8 text-foreground">
            <div className="flex items-center gap-3">
                <Image src="/icons/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 rounded-xl" />
                <span className="text-lg font-semibold">Fermi</span>
            </div>

            <h1 className="mt-6 text-3xl font-bold leading-tight tracking-tight">
                {t("androidApp.page.title", "New orders ring on your phone")}
            </h1>
            <p className="mt-3 text-base text-muted-foreground">
                {t("androidApp.page.lede", "The Fermi app rings with its own sound for every new order, then shows each step on the same card: confirmed, with the courier, delivered.")}
            </p>

            <a
                href={ANDROID_APK_PATH}
                download="fermi.apk"
                className="mt-6 flex h-14 items-center justify-center gap-2 rounded-2xl bg-foreground text-base font-semibold text-background transition-opacity hover:opacity-90"
            >
                <Download className="h-5 w-5" aria-hidden="true" />
                {t("androidApp.page.download", "Download the app")}
            </a>
            <p className="mt-2 text-center text-xs text-muted-foreground">
                {t("androidApp.page.requirement", "Android 7 or newer")}
            </p>

            <ol className="mt-8 space-y-4">
                <Step n={1} title={t("androidApp.page.step1Title", "Download")} text={t("androidApp.page.step1", "Press Download the app, then Open when it finishes.")}>
                    <div className="flex items-center gap-2 rounded-lg bg-background px-3 py-2 text-xs shadow-sm">
                        <Download className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        <span className="flex-1 truncate">fermi.apk</span>
                        <span className="font-semibold">{t("androidApp.page.dialogOpen", "Open")}</span>
                    </div>
                </Step>
                <Step n={2} title={t("androidApp.page.step2Title", "Allow")} text={t("androidApp.page.step2", "If your phone asks, press Settings, switch on \"Allow from this source\", then go back.")}>
                    <div className="rounded-xl bg-neutral-800 p-3 text-xs text-neutral-100">
                        <p className="font-semibold">{t("androidApp.page.dialogTitle", "Install this app?")}</p>
                        <p className="mt-1 text-neutral-300">{t("androidApp.page.dialogBody", "For your security, your phone doesn't allow installs from this source.")}</p>
                        <div className="mt-2 flex justify-end gap-4 font-semibold">
                            <span className="text-neutral-400">{t("androidApp.page.dialogCancel", "Cancel")}</span>
                            <span className="rounded-md ring-2 ring-white/80 px-1.5">{t("androidApp.page.dialogSettings", "Settings")}</span>
                        </div>
                    </div>
                </Step>
                <Step n={3} title={t("androidApp.page.step3Title", "Install and test")} text={t("androidApp.page.step3", "Press Install, open Fermi, press Test ring, then sign in once.")}>
                    <div className="flex items-center justify-center gap-2 rounded-lg bg-background px-3 py-2 text-xs font-semibold shadow-sm">
                        <BellRing className="h-4 w-4" aria-hidden="true" />
                        {t("androidApp.page.testRing", "Test ring")}
                    </div>
                </Step>
            </ol>

            <p className="mt-8 flex items-start gap-2 text-sm text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {t("androidApp.page.trust", "The app is made by Fermi. It opens the same account you use on the computer.")}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
                {t("androidApp.page.iphone", "iPhone: not yet. Keep using Fermi in Safari for now.")}
            </p>
        </main>
    );
}

function Step({ n, title, text, children }: { n: number; title: string; text: string; children: React.ReactNode }) {
    return (
        <li className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
            <div className="flex items-baseline gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-bold text-background">{n}</span>
                <span className="font-semibold">{title}</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            <div className="mt-3">{children}</div>
        </li>
    );
}
