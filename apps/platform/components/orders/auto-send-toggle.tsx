"use client";

import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import { useAutoSend } from "@/hooks/use-auto-send";
import { useLanguage } from "@/hooks/use-language";
import { AutoSendToolbarButton } from "@/components/orders/auto-send/auto-send-toolbar-button";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";

interface AutoSendToggleProps {
    /** "toolbar" = the orders page «أدوات» button that opens the bot panel. "mobile" = inline bar segment that switches it on and off */
    variant?: "toolbar" | "mobile";
}

export function AutoSendToggle({ variant = "mobile" }: AutoSendToggleProps) {
    const { enabled, isLoading: loading, isToggling: toggling, toggle: handleToggle } = useAutoSend();

    const { t } = useLanguage();
    const title = t(enabled ? "orders.autoSend.on" : "orders.autoSend.off");

    // ─── Toolbar variant: opens the bot panel (Ali 12-07, concept A) ───
    if (variant === "toolbar") return <AutoSendToolbarButton />;

    // ─── Mobile variant (inline bar segment) ───
    if (loading) {
        return (
            <div className="h-full px-3 flex items-center justify-center text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
            </div>
        );
    }

    return (
        <button
            onClick={handleToggle}
            disabled={toggling}
            className={cn(
                "h-full px-3 max-[430px]:px-2.5 flex items-center justify-center gap-1.5 transition-all shrink-0 border-l border-[var(--card-border)]",
                enabled
                    ? "bg-gradient-to-l from-green-500/15 to-green-500/5 text-green-600 hover:from-green-500/25"
                    : "text-muted-foreground hover:bg-muted/50",
                toggling && "opacity-60"
            )}
            title={title}
            aria-label={title}
        >
            <WhatsAppGlyph className={cn("w-4 h-4 transition-all", enabled && "drop-shadow-sm")} fill={enabled ? "#25D366" : "currentColor"} />

            <span className={cn(
                "text-[11px] font-bold tracking-wide uppercase max-[430px]:hidden",
                enabled ? "text-green-600" : "text-muted-foreground"
            )}>
                {t("autoSend.short")}
            </span>

            {enabled && (
                <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                </span>
            )}
        </button>
    );
}
