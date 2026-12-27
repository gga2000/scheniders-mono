"use client";

import { LazyPart } from "@/components/layout/lazy-part";
import { useAuth } from "@/hooks/use-auth";
import { isEmailUnproven } from "@/lib/email-unproven";
import { useConfirmEmailStore } from "@/store/use-confirm-email-store";

const loadDialog = () => import("./confirm-email-dialog").then((m) => m.ConfirmEmailDialog);
const loadWatch = () => import("./confirm-email-watch").then((m) => m.ConfirmEmailWatch);

const NO_PROPS = {};

/**
 * The one "confirm your email" window on every page, downloaded when it first
 * opens. Until the email is confirmed it also watches for the link being
 * pressed on another device, so what waits for it opens by itself.
 */
export function ConfirmEmailHost() {
    const { user } = useAuth();
    const open = useConfirmEmailStore((s) => s.open);
    const hide = useConfirmEmailStore((s) => s.hide);
    const waiting = isEmailUnproven(user);
    return (
        <>
            <LazyPart load={loadWatch} when={waiting} props={{ on: waiting, soon: open }} silent />
            <LazyPart load={loadDialog} when={open && user !== null} props={NO_PROPS} onFail={hide} />
        </>
    );
}
