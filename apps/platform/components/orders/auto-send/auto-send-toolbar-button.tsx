"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useAutoSendSettings } from "@/hooks/use-auto-send";
import { useAutoSendStatus } from "@/hooks/use-auto-send-status";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { LazyPart, warmPart } from "@/components/layout/lazy-part";
import { WhatsAppGlyph } from "./whatsapp-glyph";

const loadPanel = () => import("./auto-send-panel").then((m) => m.AutoSendPanel);

/**
 * The first button of the orders page «أدوات» group. It used to switch
 * auto-send on and off in one click; it now opens the bot panel under it
 * (Ali 12-07). Its look still says the state from across the room: green with
 * a live dot when on, an amber dot when on but nothing is going out, grey
 * when off.
 */
export function AutoSendToolbarButton() {
    const { t } = useLanguage();
    const { settings, isLoading } = useAutoSendSettings();
    const status = useAutoSendStatus();
    const [open, setOpen] = useState(false);

    const enabled = settings?.enabled ?? false;
    const stuck = enabled && !!status.data?.problem;
    const title = t(stuck ? "orders.bot.button.stuck" : enabled ? "orders.bot.button.on" : "orders.bot.button.off");

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <div className="relative" data-guide="auto-send">
                <PopoverTrigger asChild>
                    <button
                        type="button"
                        data-testid="auto-send-button"
                        onPointerEnter={() => warmPart(loadPanel)}
                        data-state-on={enabled ? "true" : "false"}
                        className={cn(
                            "p-2.5 rounded-xl transition-all duration-300",
                            enabled
                                ? "bg-green-100 text-green-600 shadow-sm dark:bg-[color-mix(in_srgb,var(--button-success)_22%,transparent)]"
                                : "text-muted-foreground hover:bg-amber-200/60 hover:text-foreground dark:hover:bg-white/5",
                            open && !enabled && "bg-stone-200/70 text-foreground dark:bg-white/10",
                        )}
                        title={title}
                        aria-label={title}
                    >
                        {isLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            <WhatsAppGlyph className="w-4 h-4" fill={enabled ? "#25D366" : "currentColor"} />
                        )}
                    </button>
                </PopoverTrigger>

                {/* The dot sits on the wrapper so the button's rounding never clips it. */}
                {enabled && !stuck && (
                    <span className="absolute top-0.5 right-0.5 flex h-2.5 w-2.5 pointer-events-none">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-(--button-success) border-2 border-(--card-bg)" />
                    </span>
                )}
                {stuck && (
                    <span
                        data-testid="auto-send-stuck-dot"
                        className="absolute top-0.5 right-0.5 inline-flex h-2.5 w-2.5 rounded-full border-2 border-(--card-bg) bg-amber-500 pointer-events-none"
                    />
                )}
            </div>
            <PopoverContent
                side="bottom"
                align="start"
                sideOffset={10}
                collisionPadding={12}
                // The app's focus ring is a bright yellow; opening or closing the
                // panel with the mouse should not paint it on the panel or the button.
                onOpenAutoFocus={(e) => e.preventDefault()}
                onCloseAutoFocus={(e) => e.preventDefault()}
                className="w-[400px] max-w-[calc(100vw-24px)] max-h-(--radix-popover-content-available-height) overflow-y-auto rounded-[20px] border-(--card-border) bg-(--card-bg) p-0 shadow-[0_18px_40px_-12px_rgba(28,27,25,0.28)]"
            >
                <LazyPart load={loadPanel} when={open} props={{ open, onNavigate: () => setOpen(false) }} onFail={() => setOpen(false)} />
            </PopoverContent>
        </Popover>
    );
}
