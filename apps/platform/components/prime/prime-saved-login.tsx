"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Copy, Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { StepUpDialog } from "@/components/auth/step-up-dialog";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { authedFetch } from "@/lib/authed-fetch";

const savedSchema = z.object({
    success: z.literal(true),
    saved: z.object({ loginId: z.string(), password: z.string().optional() }).nullable(),
    /** The owner, or whoever asked for the account, may open the password (C-04). */
    canReveal: z.boolean().optional(),
});
const stepUpRefusal = z.object({ success: z.literal(false), error: z.literal("step_up_required") });

async function readSaved() {
    const res = await authedFetch("/api/prime/saved-login");
    if (!res.ok) throw new Error(`Prime saved login failed: ${res.status}`);
    const body = savedSchema.parse(await res.json());
    return body.saved ? { ...body.saved, canReveal: body.canReveal === true } : null;
}

type Reveal = { kind: "password"; password: string } | { kind: "step_up" };

/**
 * Opens the saved password. The server first wants this session to prove
 * it is the owner (step_up_required, security review round 3, S-02); the
 * proof goes in a header, never in the URL.
 */
async function revealPassword(stepUpToken: string | undefined): Promise<Reveal> {
    const res = await authedFetch("/api/prime/saved-login?reveal=1", stepUpToken === undefined ? {} : { headers: { "X-Step-Up-Token": stepUpToken } });
    const body: unknown = await res.json().catch(() => null);
    if (res.status === 403 && stepUpRefusal.safeParse(body).success) return { kind: "step_up" };
    if (!res.ok) throw new Error(`Prime saved password failed: ${res.status}`);
    const password = savedSchema.parse(body).saved?.password;
    if (password === undefined) throw new Error("Prime saved password: no password in the answer");
    return { kind: "password", password };
}

/**
 * «حساب دخولك لتطبيق برايم»: the Prime app login and password the store picked
 * when it asked us for its Prime account, kept so the owner can look them up.
 * The password row shows only to whom the server lets open it (the owner, or
 * whoever asked for the account); it is fetched only when they press Show,
 * after "Confirm it's you" (components/auth/step-up-dialog.tsx) unless they
 * signed in with the password moments ago, and dropped from the page when
 * they press Hide or leave it. Nothing shows for a store that has none.
 */
export function PrimeSavedLogin() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { tenantId } = useAuth();
    const [copied, setCopied] = useState<"login" | "password" | null>(null);

    const saved = useQuery({
        queryKey: ["prime-link", "saved-login", tenantId ?? ""],
        enabled: !!tenantId,
        queryFn: () => readSaved(),
    });
    // gcTime 0: TanStack keeps a finished mutation, with the plaintext
    // password as its data, in the client's MutationCache for 5 minutes after
    // Hide or after this card goes away. With 0 it is dropped right then.
    const revealed = useMutation({ mutationFn: revealPassword, gcTime: 0 });
    const forgetPassword = revealed.reset;
    useEffect(() => () => forgetPassword(), [forgetPassword]);

    if (!saved.data) return null;
    const owner = saved.data.canReveal;
    const password = revealed.data?.kind === "password" ? revealed.data.password : undefined;
    const shown = password !== undefined || revealed.isPending;
    const askingForProof = revealed.data?.kind === "step_up";

    const copy = async (what: "login" | "password", text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(what);
            setTimeout(() => setCopied(null), 1500);
        } catch {
            setCopied(null);
        }
    };

    const ROW = "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 text-sm";
    const MINI = "inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--card-border)] px-2.5 text-xs font-medium text-foreground hover:bg-[var(--background)]";

    return (
        <section aria-labelledby="prime-saved-login" className="grid gap-2 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
            <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-muted" aria-hidden="true" />
                <h2 id="prime-saved-login" dir={dir} className="text-sm font-semibold text-foreground">{t("prime.link.saved.title")}</h2>
                <span dir={dir} className="ms-auto text-xs text-muted">{t("prime.link.saved.ownerOnly")}</span>
            </div>
            <div className={ROW}>
                <span dir={dir} className="text-muted">{t("prime.link.new.loginId")}</span>
                <span className="font-semibold tabular-nums text-foreground">{saved.data.loginId}</span>
                <button type="button" className={MINI} onClick={() => void copy("login", saved.data?.loginId ?? "")}>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(copied === "login" ? "prime.link.saved.copied" : "prime.link.saved.copy")}
                </button>
            </div>
            {owner && (
                <div className={ROW}>
                    <span dir={dir} className="text-muted">{t("prime.link.new.password")}</span>
                    <span className="font-semibold tabular-nums text-foreground">
                        {revealed.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : (password ?? "••••••••")}
                    </span>
                    <span className="flex gap-1.5">
                        {password && (
                            <button type="button" className={MINI} onClick={() => void copy("password", password)}>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                {t(copied === "password" ? "prime.link.saved.copied" : "prime.link.saved.copy")}
                            </button>
                        )}
                        <button type="button" className={MINI} disabled={revealed.isPending} onClick={() => (shown ? revealed.reset() : revealed.mutate(undefined))}>
                            {shown ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                            {t(shown ? "prime.link.saved.hide" : "prime.link.saved.show")}
                        </button>
                    </span>
                </div>
            )}
            {revealed.isError && (
                <span dir={dir} role="alert" className="text-xs text-red-600">{t("prime.link.saved.failed")}</span>
            )}
            {askingForProof && (
                <StepUpDialog purpose="primePassword" onClose={() => revealed.reset()} onProven={(token) => revealed.mutate(token)} />
            )}
        </section>
    );
}
