"use client";

import { useEffect, useRef } from "react";
import type { BrandColors } from "@scheniders/shared";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { drawNameLogo, nameLogoFile } from "@/lib/merchant-guide/draw-name-logo";
import { logoLetter, NAME_LOGOS, type NameLogoId } from "@/lib/merchant-guide/name-logo";
import { cn } from "@/lib/utils";

/** The name is settled once the merchant stops typing for this long. */
const SETTLED_MS = 500;
/** The tiles are about 76 pixels wide: drawn for a sharp screen, not shrunk from the full-size logo. */
const TILE_PIXELS = 160;

/**
 * Four logos drawn from the shop's name, live while it is typed. One tap
 * takes one. A picked logo follows the name: when the name changes it is
 * drawn and handed over again, so the logo never says an older name.
 */
export function GuideNameLogos({
    name,
    colors,
    picked,
    onPick,
}: {
    name: string;
    colors: Partial<BrandColors> | undefined;
    /** The logo taken from here, and the name it says. */
    picked: { id: NameLogoId; name: string } | null;
    onPick: (id: NameLogoId, name: string, file: File) => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const root = useRef<HTMLDivElement>(null);
    const take = async (id: NameLogoId): Promise<void> => {
        if (!root.current) return;
        const file = await nameLogoFile(id, name, { colors, family: getComputedStyle(root.current).fontFamily });
        if (file) onPick(id, name, file);
    };
    const redo = useRef<() => void>(() => undefined);
    useEffect(() => {
        redo.current = () => {
            if (picked && picked.name !== name && logoLetter(name)) void take(picked.id);
        };
    });
    useEffect(() => {
        const settled = setTimeout(() => redo.current(), SETTLED_MS);
        return () => clearTimeout(settled);
    }, [name]);

    useEffect(() => {
        const el = root.current;
        if (!el) return;
        let live = true;
        const family = getComputedStyle(el).fontFamily;
        const draw = (): void => {
            if (!live) return;
            for (const id of NAME_LOGOS) {
                const canvas = el.querySelector<HTMLCanvasElement>(`canvas[data-logo="${id}"]`);
                if (canvas) drawNameLogo(canvas, id, name, { colors, family }, TILE_PIXELS);
            }
        };
        draw();
        // The first visit draws before the display face is in; a canvas does not redraw itself.
        void document.fonts?.load(`800 100px ${family}`, name).then(draw);
        return () => {
            live = false;
        };
    }, [name, colors]);

    if (!logoLetter(name)) return null;
    return (
        <div ref={root} className={cn(balooArabic.variable, FERMI_DISPLAY, "grid gap-1.5")} data-testid="merchant-guide-name-logos">
            <p dir={dir} className="text-left font-sans text-xs font-semibold text-neutral-400">
                {t("guide.shop.nameLogos")}
            </p>
            <div className="grid grid-cols-4 gap-2" role="group" aria-label={t("guide.shop.nameLogos")}>
                {NAME_LOGOS.map((id, i) => (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={picked?.id === id}
                        aria-label={`${t("guide.shop.nameLogos")} ${i + 1}`}
                        onClick={() => void take(id)}
                        data-testid={`merchant-guide-name-logo-${id}`}
                        className={cn(
                            "overflow-hidden rounded-xl outline-2 outline-offset-2 outline-transparent hover:outline-white/40 focus-visible:outline-white",
                            picked?.id === id && "outline-[var(--nav-accent)] hover:outline-[var(--nav-accent)]",
                        )}
                    >
                        <canvas data-logo={id} className="block aspect-square w-full" aria-hidden="true" />
                    </button>
                ))}
            </div>
        </div>
    );
}
