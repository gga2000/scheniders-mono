"use client";

import { useState, useSyncExternalStore } from "react";
import { BellOff, Download } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { inPlayApp, readAppLaunchState, subscribePlayApp } from "@/lib/android-app-client";
import { ANDROID_INSTALL_PATH, ANDROID_LATEST_VERSION, ANDROID_PLAY_URL } from "@/lib/android-app";

/** «مو هسه» hides a line this long. */
const LATER_MS = 3 * 24 * 60 * 60 * 1000;

type Line = "muted" | "update-site" | "update-play";

const laterKey = (line: Line) => `fermi:appLineLater:${line}`;

/** The one line this phone needs now, or null: in a browser, up to date, or put off. */
function lineNow(): Line | null {
    const state = readAppLaunchState();
    if (!state) return null;
    const play = inPlayApp();
    const wanted: Line[] = [];
    // A phone that can't ring at all comes before one that misses the newest alerts.
    if (state.notificationsOff) wanted.push("muted");
    if (state.version < ANDROID_LATEST_VERSION[play ? "play" : "site"]) wanted.push(play ? "update-play" : "update-site");
    return wanted.find((line) => Number(window.localStorage.getItem(laterKey(line)) ?? 0) <= Date.now()) ?? null;
}

const nothingOnServer = (): null => null;

/**
 * Inside the Fermi Android app only: says when Android blocks the app's
 * notifications, or when a newer app is out. The app has no updater of its own,
 * and on 24 Dec 2026 three of the four phones ran a version too old for the
 * order cards.
 */
export function AppPhoneLine() {
    const { t } = useLanguage();
    const line = useSyncExternalStore(subscribePlayApp, lineNow, nothingOnServer);
    const [, setPutOff] = useState<Line | null>(null);
    if (!line) return null;

    const muted = line === "muted";
    const later = () => {
        window.localStorage.setItem(laterKey(line), String(Date.now() + LATER_MS));
        setPutOff(line);
    };
    const Icon = muted ? BellOff : Download;

    return (
        <div
            data-testid="app-phone-line"
            className="flex items-center gap-3 border-b border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2"
        >
            <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{t(muted ? "androidApp.line.mutedTitle" : "androidApp.line.updateTitle")}</p>
                <p className="text-xs text-muted-foreground">{t(muted ? "androidApp.line.mutedBody" : "androidApp.line.updateBody")}</p>
            </div>
            <button type="button" onClick={later} className="h-11 shrink-0 px-2 text-xs font-semibold text-muted-foreground">
                {t("androidApp.line.later")}
            </button>
            {!muted && (
                <a
                    href={line === "update-play" ? ANDROID_PLAY_URL : ANDROID_INSTALL_PATH}
                    className="inline-flex h-11 shrink-0 items-center rounded-xl bg-foreground px-4 text-sm font-semibold text-[var(--card-bg)]"
                >
                    {t("androidApp.line.updateButton")}
                </a>
            )}
        </div>
    );
}
