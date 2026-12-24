"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { Bot } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WaSender } from "@/lib/orders/whatsapp-steps";
import type { WaPeople } from "./whatsapp-steps-text";

/** The sender's face in the WhatsApp strip: the bot, their photo, or their initial. */
export function WaAvatar({ sender, people, size }: { sender: WaSender; people: WaPeople; size: "sm" | "md" }) {
    const box = size === "sm" ? "h-4 w-4 text-[9px]" : "h-[22px] w-[22px] text-[11px]";
    if (sender.kind === "bot") {
        return (
            <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300", box)}>
                <Bot className={size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3"} aria-hidden="true" />
            </span>
        );
    }
    const person = people.of(sender);
    if (person?.avatar) {
        return <ThumbImg size={22} src={person.avatar} alt="" loading="lazy" decoding="async" className={cn("shrink-0 rounded-full border border-[var(--card-border)] bg-white object-cover", box)} />;
    }
    return (
        <span className={cn("flex shrink-0 items-center justify-center rounded-full border border-[var(--card-border)] bg-stone-100 font-extrabold text-stone-600 dark:bg-white/10 dark:text-stone-200", box)}>
            {(person?.name ?? "?").trim().charAt(0).toUpperCase() || "?"}
        </span>
    );
}
