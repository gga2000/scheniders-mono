"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING_MOVE } from "@scheniders/ui/motion";
import { ArrowUp, Footprints, RotateCcw, Square, Volume2, VolumeX, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { balooArabic, balooDigits, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { BimoFace } from "@/components/helper/bimo-face";
import { HelperCardView } from "@/components/helper/helper-card";
import { useLanguage } from "@/components/providers/language-provider";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { useAuth } from "@/hooks/use-auth";
import { useBimoSpeaks } from "@/hooks/use-bimo-speaks";
import { useBimoWalks } from "@/hooks/use-bimo-walks";
import { useHelperAsk } from "@/hooks/use-helper";
import { moodOf } from "@/lib/helper/mood";
import { QUESTION_MAX, type HelperStatus } from "@/lib/helper/protocol";
import { cn } from "@/lib/utils";
import { useHelperStore, type HelperLine } from "@/store/use-helper-store";

const STARTERS = ["today", "now", "low", "how", "month"] as const;
const ICON_BUTTON =
    "flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-[var(--card-border)] hover:text-foreground";
/**
 * Bimo lives on flat black, whatever theme the app is in: the panel is a `dark`
 * island with these colours. Here and not in classes, because globals.css and
 * orders-dark.css repaint a dialog with a `bg-` class in the dark app, and
 * buttons in it that name `bg-foreground`.
 */
const BLACK = {
    "--background": "#111111",
    "--card-bg": "#212121",
    "--card-border": "#2F2F2F",
    background: "var(--background)",
    colorScheme: "dark",
} as CSSProperties;

/** `greets`: he only waves or thanks back, so nothing says that he looks at the shop. */
function Line({ line, greets, onOpenPage }: { line: HelperLine; greets: boolean; onOpenPage: () => void }) {
    const { t } = useLanguage();
    if (line.from === "me") {
        return (
            <div className="flex animate-window-in justify-end">
                <p dir="auto" className="max-w-[85%] whitespace-pre-wrap break-words rounded-[20px] rounded-tr-[5px] bg-[#EFFF00] px-4 py-2.5 text-[15px] font-semibold leading-relaxed text-[#111111]">
                    {line.text}
                </p>
            </div>
        );
    }
    const text = line.text.trim();
    return (
        <div className="flex flex-col items-start gap-3">
            {/* Always plain text: nothing the model writes becomes a link or markup. */}
            {text && (
                // An Arabic answer often starts with a product's Latin name, which "auto" would read as English.
                <p dir={/\p{Script=Arabic}/u.test(text) ? "rtl" : "ltr"} className="w-full whitespace-pre-wrap break-words text-base leading-[1.75] text-foreground">
                    {text}
                </p>
            )}
            {line.writing && !text && !greets && (
                <p key={line.doing} dir="auto" className={cn(FERMI_DISPLAY, "w-full animate-window-in text-xl font-bold text-muted")}>
                    {t(line.doing ? `helper.doing.${line.doing}` : "helper.thinking")}
                </p>
            )}
            {line.cards.map((card, i) => (
                <HelperCardView key={i} card={card} onOpenPage={onOpenPage} />
            ))}
            {line.error && (
                <p role="alert" dir="auto" className="w-full animate-window-in text-base leading-[1.75] text-foreground">{t(`helper.error.${line.error}`)}</p>
            )}
        </div>
    );
}

/** Before the first question: who he is and what to ask. While the mic is open, that he hears. */
function Hello({ listening, onAsk }: { listening: boolean; onAsk: (question: string) => void }) {
    const { t } = useLanguage();
    return (
        <div className="flex grow flex-col gap-5 text-center">
            <div className="grid">
                {(["hello", "listening"] as const).map((words) => {
                    const shown = (words === "listening") === listening;
                    return (
                        <div key={words} aria-hidden={!shown} className={cn("[grid-area:1/1] transition-[opacity,translate] duration-(--motion-slow) ease-out", !shown && "translate-y-2 opacity-0")}>
                            <p dir="auto" className={cn(FERMI_DISPLAY, "text-[36px] font-extrabold leading-tight text-foreground")}>{t(`helper.${words}`)}</p>
                            <p dir="auto" className="mx-auto mt-1 max-w-[36ch] text-pretty text-[15px] leading-relaxed text-muted">{t(`helper.${words}Body`)}</p>
                        </div>
                    );
                })}
            </div>
            <div className={cn("mt-auto flex flex-wrap gap-2 transition-[opacity,scale,visibility] duration-(--motion-base)", listening && "invisible scale-[0.98] opacity-0")}>
                {STARTERS.map((key) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => onAsk(t(`helper.try.${key}`))}
                        className="grow rounded-2xl bg-[var(--card-bg)] px-3 py-2.5 text-[15px] font-medium text-foreground transition-colors hover:bg-[var(--card-border)]"
                    >
                        <span dir="auto">{t(`helper.try.${key}`)}</span>
                    </button>
                ))}
            </div>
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
    const { canWalk, stays, toggle } = useBimoWalks();
    const { speaks, toggle: toggleVoice } = useBimoSpeaks();
    const isOnOrders = usePathname() === "/orders";
    const [draft, setDraft] = useState("");
    const [listening, setListening] = useState(false);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const endRef = useRef<HTMLDivElement>(null);
    const last = lines.at(-1);
    const mood = moodOf(lines, listening, cardStates);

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

    const changeVoice = () => {
        toggleVoice();
        // His first word, so that the button is heard to work.
        if (!speaks) void import("@/components/helper/page/bimo-voice").then(({ sing }) => sing("hello"));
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
                        style={BLACK}
                        className={cn(balooArabic.variable, balooDigits.variable, "dark fixed inset-y-0 right-0 z-[120] flex w-full max-w-[440px] flex-col text-foreground shadow-2xl")}
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={SPRING_MOVE}
                    >
                        {/* Over his room, not above it: once there is much to read he fits between the name and the buttons. A poke goes through to him. */}
                        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-16 items-center px-5 *:[button]:pointer-events-auto">
                            <div className="min-w-0 flex-1">
                                <p dir="auto" className={cn(FERMI_DISPLAY, "text-left text-[22px] font-extrabold leading-7 text-foreground")}>{t("helper.title")}</p>
                                <p dir="auto" className="text-left text-xs tabular-nums text-muted">{t("helper.left", { used: status.used, limit: status.limit })}</p>
                            </div>
                            {isOnOrders && canWalk && (
                                <button type="button" onClick={toggle} aria-pressed={!stays} title={t(stays ? "helper.walk" : "helper.stay")} aria-label={t("helper.walk")} className={cn(ICON_BUTTON, !stays && "bg-[var(--card-bg)]! text-[#EFFF00]! shadow-none!")}>
                                    <Footprints className="h-4 w-4" />
                                </button>
                            )}
                            {isOnOrders && canWalk && !stays && (
                                <button type="button" onClick={changeVoice} aria-pressed={speaks} title={t(speaks ? "helper.quiet" : "helper.speak")} aria-label={t("helper.speak")} className={cn(ICON_BUTTON, speaks && "bg-[var(--card-bg)]! text-[#EFFF00]! shadow-none!")}>
                                    {speaks ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                                </button>
                            )}
                            {lines.length > 0 && !busy && (
                                <button type="button" onClick={() => startFor(owner)} title={t("helper.restart")} aria-label={t("helper.restart")} className={ICON_BUTTON}>
                                    <RotateCcw className="h-4 w-4" />
                                </button>
                            )}
                            <button type="button" onClick={close} aria-label={t("helper.close")} className={ICON_BUTTON}>
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <BimoFace mood={mood} words={draft} decided={Object.keys(cardStates).length} />

                        <div aria-live="polite" className="relative flex min-h-0 flex-auto flex-col gap-5 overflow-y-auto px-5 py-3 [mask-image:linear-gradient(transparent,#000_12px,#000_calc(100%-12px),transparent)]">
                            {lines.length === 0 ? (
                                <Hello listening={listening} onAsk={send} />
                            ) : (
                                lines.map((line) => <Line key={line.id} line={line} greets={mood === "wave" || mood === "love"} onOpenPage={close} />)
                            )}
                            <div ref={endRef} />
                        </div>

                        <div className="relative shrink-0 px-4 pb-3 pt-1">
                            <div className="flex items-end gap-2.5">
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
                                        className="block w-full resize-none rounded-2xl border border-transparent bg-[var(--card-bg)] py-2.5 pl-4 pr-11 text-[15px] leading-6 text-foreground transition-colors placeholder:text-[var(--foreground-muted)] focus:rounded-2xl! focus:border-[#5A5A5A] focus:outline-none!"
                                    />
                                    <VoiceMicButton value={draft} onValueChange={setDraft} onListening={setListening} maxLength={QUESTION_MAX} disabled={busy} className="bottom-2 right-2 rounded-full" />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => (busy ? stop() : send(draft))}
                                    disabled={!busy && !draft.trim()}
                                    title={t(busy ? "helper.stop" : "helper.send")}
                                    aria-label={t(busy ? "helper.stop" : "helper.send")}
                                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EFFF00] text-[#111111] disabled:bg-[var(--card-bg)] disabled:text-[var(--foreground-muted)]"
                                >
                                    {busy ? <Square className="h-4 w-4 fill-current" /> : <ArrowUp className="h-6 w-6" strokeWidth={2.5} />}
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
