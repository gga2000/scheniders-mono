"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING_MOVE } from "@scheniders/ui/motion";
import { ArrowUp, RotateCcw, Square, X } from "lucide-react";
import { BimoLogo } from "@/components/helper/bimo-logo";
import { HelperCardView } from "@/components/helper/helper-card";
import { useLanguage } from "@/components/providers/language-provider";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { useAuth } from "@/hooks/use-auth";
import { useHelperAsk } from "@/hooks/use-helper";
import { moodOf } from "@/lib/helper/mood";
import { QUESTION_MAX, type HelperStatus } from "@/lib/helper/protocol";
import { useHelperStore, type HelperLine } from "@/store/use-helper-store";

const STARTERS = ["today", "now", "low", "month", "how"] as const;
const ICON_BUTTON =
    "flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-foreground/5 hover:text-foreground";

function Line({ line, onOpenPage }: { line: HelperLine; onOpenPage: () => void }) {
    const { t } = useLanguage();
    if (line.from === "me") {
        return (
            <div className="flex justify-end">
                <p dir="auto" className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-foreground px-3.5 py-2.5 text-sm leading-relaxed text-background">
                    {line.text}
                </p>
            </div>
        );
    }
    const text = line.text.trim();
    return (
        <div className="flex flex-col items-start gap-2">
            {/* Always plain text: nothing the model writes becomes a link or markup. */}
            {text && (
                // An Arabic answer often starts with a product's Latin name, which "auto" would read as English.
                <p dir={/\p{Script=Arabic}/u.test(text) ? "rtl" : "ltr"} className="w-full whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground">
                    {text}
                </p>
            )}
            {line.writing && !text && (
                <p className="flex items-center gap-2.5 text-sm text-muted">
                    <BimoLogo small mood="think" className="h-7 w-7" />
                    <span dir="auto">{t("helper.thinking")}</span>
                </p>
            )}
            {line.cards.map((card, i) => (
                <HelperCardView key={i} card={card} onOpenPage={onOpenPage} />
            ))}
            {line.error && (
                <div role="alert" className="flex w-full items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2">
                    <Image src="/brand/bimo/sorry.webp" alt="" width={182} height={216} unoptimized className="h-14 w-auto shrink-0" />
                    <p dir="auto" className="min-w-0 flex-1 text-sm text-foreground">{t(`helper.error.${line.error}`)}</p>
                </div>
            )}
        </div>
    );
}

/**
 * Bimo, Fermi's helper: a side panel to ask about the shop by typing or talking.
 * Answers come with cards drawn from the shop's own figures; a change is only
 * ever a card waiting for a tap. Same place and layer as the support chat.
 */
export function HelperPanel({ status }: { status: HelperStatus }) {
    const { isOpen, close, lines, cardStates, owner: linesOf, startFor } = useHelperStore();
    const { user, tenantId } = useAuth();
    const owner = user && tenantId ? `${user.id}:${tenantId}` : null;
    const { t } = useLanguage();
    const { ask, stop, busy } = useHelperAsk();
    const [draft, setDraft] = useState("");
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const endRef = useRef<HTMLDivElement>(null);
    const last = lines.at(-1);

    // One person's answers never show to another, nor one shop's in another.
    useEffect(() => {
        if (linesOf !== owner) startFor(owner);
    }, [linesOf, owner, startFor]);

    useEffect(() => {
        if (!isOpen) return;
        inputRef.current?.focus();
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") close();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isOpen, close]);

    useEffect(() => {
        if (isOpen) endRef.current?.scrollIntoView({ block: "end" });
    }, [isOpen, last]);

    const send = (question: string) => {
        const text = question.trim();
        if (!text || busy) return;
        setDraft("");
        void ask(text);
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    <motion.div
                        className="fixed inset-0 z-[110] bg-black/30"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={close}
                    />
                    <motion.aside
                        role="dialog"
                        aria-modal="true"
                        aria-label={t("helper.title")}
                        className="fixed inset-y-0 right-0 z-[120] flex w-full max-w-[440px] flex-col border-l border-[var(--card-border)] bg-[var(--background)] shadow-2xl"
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={SPRING_MOVE}
                    >
                        <div className="flex shrink-0 items-center gap-3 border-b border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-3">
                            <BimoLogo lively mood={moodOf(last, cardStates, draft.trim() !== "")} className="h-9 w-9" />
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold text-foreground">{t("helper.title")}</p>
                                <p dir="auto" className="text-left text-xs tabular-nums text-muted">{t("helper.left", { used: status.used, limit: status.limit })}</p>
                            </div>
                            {lines.length > 0 && !busy && (
                                <button type="button" onClick={() => startFor(owner)} title={t("helper.restart")} aria-label={t("helper.restart")} className={ICON_BUTTON}>
                                    <RotateCcw className="h-4 w-4" />
                                </button>
                            )}
                            <button type="button" onClick={close} aria-label={t("helper.close")} className={ICON_BUTTON}>
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div aria-live="polite" className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
                            {lines.length === 0 ? (
                                <div className="flex flex-col gap-5 pt-6">
                                    <div className="flex flex-col items-center gap-2 px-6 text-center">
                                        <Image src="/brand/bimo/hello.webp" alt="" width={347} height={360} unoptimized className="mb-1 h-32 w-auto animate-pop-in" />
                                        <p className="text-base font-bold text-foreground">{t("helper.hello")}</p>
                                        <p dir="auto" className="text-sm leading-relaxed text-muted">{t("helper.helloBody")}</p>
                                    </div>
                                    <div className="flex flex-col gap-2">
                                        {STARTERS.map((key) => (
                                            <button
                                                key={key}
                                                type="button"
                                                onClick={() => send(t(`helper.try.${key}`))}
                                                className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2.5 text-start text-sm font-medium text-foreground transition-colors hover:border-[var(--foreground-muted)]"
                                            >
                                                <span dir="auto" className="block">{t(`helper.try.${key}`)}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                lines.map((line) => <Line key={line.id} line={line} onOpenPage={close} />)
                            )}
                            <div ref={endRef} />
                        </div>

                        <div className="shrink-0 border-t border-[var(--card-border)] bg-[var(--card-bg)] p-3">
                            <div className="flex items-end gap-2">
                                <div className="relative min-w-0 flex-1">
                                    <textarea
                                        ref={inputRef}
                                        dir="auto"
                                        rows={2}
                                        value={draft}
                                        maxLength={QUESTION_MAX}
                                        onChange={(event) => setDraft(event.target.value)}
                                        onKeyDown={(event) => {
                                            // Enter that picks a word in an input method is not a send.
                                            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                                            event.preventDefault();
                                            send(draft);
                                        }}
                                        placeholder={t("helper.placeholder")}
                                        aria-label={t("helper.placeholder")}
                                        className="block w-full resize-none rounded-xl border border-[var(--card-border)] bg-[var(--background)] py-2.5 pl-3 pr-10 text-sm text-foreground outline-none placeholder:text-[var(--foreground-muted)] focus:border-[var(--foreground-muted)]"
                                    />
                                    <VoiceMicButton value={draft} onValueChange={setDraft} maxLength={QUESTION_MAX} disabled={busy} className="bottom-2 right-2" />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => (busy ? stop() : send(draft))}
                                    disabled={!busy && !draft.trim()}
                                    title={t(busy ? "helper.stop" : "helper.send")}
                                    aria-label={t(busy ? "helper.stop" : "helper.send")}
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-opacity hover:opacity-90 disabled:opacity-30"
                                >
                                    {busy ? <Square className="h-3.5 w-3.5 fill-current" /> : <ArrowUp className="h-5 w-5" />}
                                </button>
                            </div>
                            <p dir="auto" className="mt-2 text-center text-[11px] text-muted">{t("helper.check")}</p>
                        </div>
                    </motion.aside>
                </>
            )}
        </AnimatePresence>
    );
}
