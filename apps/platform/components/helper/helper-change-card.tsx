"use client";

import { AlertTriangle, ArrowRight, Check, Loader2, Package, Tag, Undo2, Wallet, type LucideIcon } from "lucide-react";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage } from "@/components/providers/language-provider";
import { useHelperRun } from "@/hooks/use-helper";
import type { HelperCard, HelperChange } from "@/lib/helper/protocol";
import { cn } from "@/lib/utils";
import { useHelperStore, type HelperCardState } from "@/store/use-helper-store";

const ICON: Record<HelperChange["kind"], LucideIcon> = { stock: Package, price: Tag, expense: Wallet };
/** A price under half or over double the old one gets a warning, like the Claude connector's (lib/mcp/tools/catalog-write.ts). */
const BIG_MOVE = 2;

const NEW_VALUE = cn(NUMBER_FACE, "text-[32px] font-extrabold leading-none text-foreground");
const number = (n: number) => n.toLocaleString("en-US");

const WAITING: HelperCardState = { step: "waiting" };

/** A change the helper prepared. Nothing happens until the person taps «سوّيها». */
export function HelperChangeCard({ card }: { card: Extract<HelperCard, { kind: "change" }> }) {
    const { change } = card;
    const { t } = useLanguage();
    const run = useHelperRun();
    const state = useHelperStore((s) => s.cardStates[card.token] ?? WAITING);
    const setCardState = useHelperStore((s) => s.setCardState);
    const setState = (next: HelperCardState) => setCardState(card.token, next);
    const Icon = ICON[change.kind];
    const big =
        change.kind === "price" && change.from !== null && change.from > 0 && (change.to * BIG_MOVE < change.from || change.to > change.from * BIG_MOVE);

    const notes: string[] = [];
    if (change.kind === "stock" && change.held > 0) notes.push(t("helper.change.held", { held: number(change.held), left: number(change.to - change.held) }));
    if (change.kind === "price" && change.website) {
        const { from, to } = change.website;
        notes.push(from === to ? t("helper.change.website", { price: number(from) }) : t("helper.change.websiteMoves", { from: number(from), to: number(to) }));
    }
    if (change.kind === "price" && change.ownSizes > 0) notes.push(t("helper.change.ownSizes", { count: change.ownSizes }));

    const tap = (token: string, undoing: boolean) => {
        if (run.isPending) return;
        run.mutate(
            { token, kind: change.kind },
            {
                onSuccess: (reply) => {
                    if (!reply.ok) setState({ step: "refused", error: reply.error });
                    else setState(undoing ? { step: "undone" } : { step: "done", undo: reply.undo ?? null });
                },
                onError: () => setState({ step: "refused", error: "failed" }),
            },
        );
    };

    return (
        <div className="w-full rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span dir="auto">{t(`helper.change.${change.kind}`)}</span>
            </div>
            <p dir="auto" className="mt-1.5 text-left break-words text-sm font-semibold text-foreground">
                {change.kind === "expense" ? change.description : change.name}
            </p>
            {change.kind === "expense" ? (
                <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                    <span className={NEW_VALUE}>{number(change.amount)}</span>
                    <span dir="auto" className="text-xs text-muted">{t(`finances.expense.cat.${change.category}`)}</span>
                    <span className="text-xs text-muted">{change.date}</span>
                </div>
            ) : (
                <div className="mt-2 flex items-center gap-2.5 tabular-nums">
                    <span className="text-base text-muted line-through">{change.from === null ? t("helper.change.none") : number(change.from)}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
                    <span className={NEW_VALUE}>{number(change.to)}</span>
                </div>
            )}
            {big && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span dir="auto">{t("helper.change.big")}</span>
                </p>
            )}
            {notes.map((note) => (
                <p key={note} dir="auto" className="mt-2 text-left text-xs text-muted">{note}</p>
            ))}

            <div className="mt-3 flex min-h-9 items-center gap-2" aria-live="polite">
                {state.step === "waiting" && (
                    <>
                        <button
                            type="button"
                            onClick={() => tap(card.token, false)}
                            disabled={run.isPending}
                            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#EFFF00] px-4 text-sm font-bold text-[#111111] disabled:opacity-60"
                        >
                            {run.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                            <span dir="auto">{t(run.isPending ? "helper.change.doing" : "helper.change.yes")}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setState({ step: "skipped" })}
                            disabled={run.isPending}
                            className="h-9 rounded-full border border-[var(--card-border)] px-5 text-sm font-semibold text-foreground transition-colors hover:bg-[var(--card-border)] disabled:opacity-60"
                        >
                            {t("helper.change.no")}
                        </button>
                    </>
                )}
                {state.step === "done" && (
                    <>
                        <span className="flex flex-1 items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                            <Check className="h-4 w-4" />
                            <span dir="auto">{t("helper.change.done")}</span>
                        </span>
                        {state.undo && (
                            <button
                                type="button"
                                onClick={() => state.undo && tap(state.undo, true)}
                                disabled={run.isPending}
                                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--card-border)] px-4 text-sm font-semibold text-foreground transition-colors hover:bg-[var(--card-border)] disabled:opacity-60"
                            >
                                {run.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
                                <span dir="auto">{t("helper.change.undo")}</span>
                            </button>
                        )}
                    </>
                )}
                {(state.step === "skipped" || state.step === "undone") && (
                    <span dir="auto" className="text-sm text-muted">{t(`helper.change.${state.step}`)}</span>
                )}
                {state.step === "refused" && (
                    <span role="alert" dir="auto" className="text-sm text-foreground">{t(`helper.run.${state.error}`)}</span>
                )}
            </div>
        </div>
    );
}
