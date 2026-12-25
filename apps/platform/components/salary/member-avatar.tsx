"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { cn } from "@/lib/utils";

const SIZES = { md: { px: 44, box: "w-11 h-11 rounded-xl text-sm" }, sm: { px: 32, box: "w-8 h-8 rounded-lg text-xs" } } as const;

/** A member's photo, or their initials. */
export function MemberAvatar({ name, avatarUrl, size = "md" }: { name: string; avatarUrl: string | null; size?: keyof typeof SIZES }) {
    // First letter of the first two words; brackets and digits ("Hassan (packing)") are skipped.
    const initials = name.split(/\s+/).map(p => p.match(/\p{L}/u)?.[0] ?? "").join("").toUpperCase().slice(0, 2) || "?";
    const { px, box } = SIZES[size];

    if (avatarUrl) {
        return <ThumbImg size={px} src={avatarUrl} alt={name} className={cn(box, "object-cover shrink-0 ring-1 ring-[var(--card-border)]")} />;
    }
    return (
        <div role="img" aria-label={name} className={cn(box, "bg-[var(--background)] border border-[var(--card-border)] flex items-center justify-center text-foreground font-semibold shrink-0")}>
            <span aria-hidden="true">{initials}</span>
        </div>
    );
}
