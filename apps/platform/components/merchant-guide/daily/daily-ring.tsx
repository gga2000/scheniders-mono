"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/hooks/use-language";
import { useNotificationPush } from "@/hooks/use-notification-push";
import { MorningNotices } from "../intro/intro-parts";
import { DailyAsk } from "./daily-ask";

/** The Fermi app for the phone: the way to hear orders when this browser can't show pop-ups. */
const PHONE_APP_PATH = "/android";

/** Turns new-order alerts on from the card, or leads to the phone app where this browser can't. */
export function DailyRing({ onRung, onLater }: { onRung: () => void; onLater: () => void }) {
    const { t } = useLanguage();
    const router = useRouter();
    const push = useNotificationPush();
    const [asked, setAsked] = useState(false);
    const on = asked && push.enabled && !push.busy;
    useEffect(() => {
        if (on) onRung();
    }, [on, onRung]);

    const loading = push.availability === "loading";
    // Already on yet not counted (another shop's sign-up on this browser): pressing would only switch it off.
    const here = loading || (push.availability === "ready" && (!push.enabled || asked));
    const main = here
        ? {
              label: t("guide.day.ring.on"),
              busy: loading || push.busy || on,
              onClick: () => {
                  setAsked(true);
                  push.toggle();
              },
          }
        : {
              label: t("guide.day.ring.phone"),
              onClick: () => {
                  onLater();
                  router.push(PHONE_APP_PATH);
              },
          };
    return (
        <DailyAsk
            step="ring"
            main={main}
            onLater={onLater}
            art={
                <div className="absolute right-12 top-1/2 -translate-y-1/2 max-lg:hidden" aria-hidden="true">
                    <MorningNotices />
                </div>
            }
        />
    );
}
