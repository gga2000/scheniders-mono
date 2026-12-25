"use client";

import { BookOpen, FileText, Grid3X3, Image as ImageIcon, Layout, ShieldCheck, Target } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SectionCategory } from "@/lib/sections-manifest";

type Category = SectionCategory | "unknown";

function CategoryIcon({
    category,
    className,
}: {
    category: Category;
    className?: string;
}): React.ReactElement {
    const cls = cn("h-4 w-4 shrink-0", className);
    switch (category) {
        case "hero":
            return <ImageIcon className={cls} aria-hidden="true" />;
        case "trust":
            return <ShieldCheck className={cls} aria-hidden="true" />;
        case "products":
            return <Grid3X3 className={cls} aria-hidden="true" />;
        case "story":
            return <BookOpen className={cls} aria-hidden="true" />;
        case "content":
            return <FileText className={cls} aria-hidden="true" />;
        case "conversion":
            return <Target className={cls} aria-hidden="true" />;
        case "page":
            return <Layout className={cls} aria-hidden="true" />;
        default:
            return <Layout className={cls} aria-hidden="true" />;
    }
}

/** Maps a section category to its tinted icon-tile class (see globals.css). */
function categoryTileClass(category: Category): string {
    switch (category) {
        case "hero":
            return "sb-tile--hero";
        case "trust":
            return "sb-tile--trust";
        case "products":
            return "sb-tile--products";
        case "story":
            return "sb-tile--story";
        case "content":
            return "sb-tile--content";
        case "conversion":
            return "sb-tile--conversion";
        case "page":
            return "sb-tile--page";
        default:
            return "sb-tile--unknown";
    }
}

/** A block's kind as a tinted icon, the same in the list and beside its numbers. */
export function SectionTile({ category }: { category: Category }): React.ReactElement {
    return (
        <span aria-hidden="true" className={cn("sb-tile flex h-8 w-8 shrink-0", categoryTileClass(category))}>
            <CategoryIcon category={category} />
        </span>
    );
}
