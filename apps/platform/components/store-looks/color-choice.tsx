"use client";

import { useLanguage } from "@/hooks/use-language";

const Dots = ({ colors }: { colors: readonly string[] }) => (
    <span className="looks-dots" aria-hidden="true">
        {colors.slice(0, 5).map((color) => (
            <i key={color} style={{ background: color }} />
        ))}
    </span>
);

/** The new look in its own colours, or in the shop's. */
export function ColorChoice({ look, mine, keepMine, onPick }: {
    look: readonly string[];
    mine: readonly string[];
    keepMine: boolean;
    onPick: (keepMine: boolean) => void;
}) {
    const { t } = useLanguage();
    return (
        <div role="group" aria-label={t("looks.colors")} data-slide-pick="" className="looks-choice">
            <button type="button" aria-pressed={!keepMine} onClick={() => onPick(false)}>
                <Dots colors={look} />
                {t("looks.colors.look")}
            </button>
            <button type="button" aria-pressed={keepMine} onClick={() => onPick(true)}>
                <Dots colors={mine} />
                {t("looks.colors.mine")}
            </button>
        </div>
    );
}
