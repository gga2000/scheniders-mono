"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, SwatchBook } from "lucide-react";
import type { LocaleCode } from "@scheniders/shared";
import { useBusinessTypes } from "@/hooks/use-tenant";
import { STRINGS, t, tFormat } from "@/lib/editor-i18n";
import { looksFor, WALL_LOOKS } from "@/lib/look-shops/wall-looks";

/** How many pictures of the wall stand in the card. */
const SHOWN = 4;

/** The way to the wall of looks (/store/looks): a few of its pictures, the
 *  ones drawn for this shop's trade first. */
export function LooksCard({ lookId, locale }: {
    /** The look the shop has: it is no news. */
    lookId: string | null;
    locale: LocaleCode;
}) {
    const looks = looksFor(useBusinessTypes()).filter((look) => look.id !== lookId).slice(0, SHOWN);
    return (
        <Link
            href="/store/looks"
            className="group block overflow-hidden rounded-2xl border border-border bg-(--card-bg) p-6 pb-0 shadow-(--card-shadow) transition-colors hover:border-(--border-hover)"
        >
            <span className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100">
                    <SwatchBook className="h-4 w-4 text-rose-700" aria-hidden="true" />
                </span>
                <span className="text-base font-semibold text-foreground">{t(STRINGS.command_center.looks_heading, locale)}</span>
                <ArrowRight className="rtl:-scale-x-100 ms-auto h-4 w-4 text-muted-foreground transition-colors group-hover:text-foreground" aria-hidden="true" />
            </span>
            <span className="mt-2 block text-sm text-muted-foreground">
                {tFormat(STRINGS.command_center.looks_body, locale, { n: WALL_LOOKS.length })}
            </span>
            <span className="mt-4 grid grid-cols-4 gap-2.5" aria-hidden="true">
                {looks.map((look) => (
                    <span key={look.id} className="block aspect-[56/78] overflow-hidden rounded-t-xl shadow-md" style={{ background: look.ground }}>
                        <Image src={look.picture} alt="" width={560} height={942} unoptimized className="block h-auto w-full" />
                    </span>
                ))}
            </span>
        </Link>
    );
}
