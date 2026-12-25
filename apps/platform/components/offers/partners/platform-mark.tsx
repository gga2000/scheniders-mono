"use client";

import { AtSign, Camera, Facebook, Ghost, Music2, Send, Youtube, type LucideIcon } from "lucide-react";
import type { Platform } from "@/lib/offers/offer-codes";
import { cn } from "@/lib/utils";
import { WINE_SOFT } from "../offers-subpage";

export const PLATFORM_ICONS: Record<Platform, LucideIcon> = { instagram: Camera, tiktok: Music2, snapchat: Ghost, youtube: Youtube, facebook: Facebook, telegram: Send, other: AtSign };

/** A partner's first letter with where they post at its corner. */
export function PartnerFace({ name, platform, lit = true }: { name: string; platform: Platform | null; lit?: boolean }) {
    const Icon = PLATFORM_ICONS[platform ?? "other"];
    return (
        <span className={cn("relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-lg font-black", lit ? WINE_SOFT : "bg-[var(--background-soft)] text-muted")} aria-hidden="true">
            {[...name.trim()][0] ?? "?"}
            <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground">
                <Icon className="h-3 w-3" />
            </span>
        </span>
    );
}
