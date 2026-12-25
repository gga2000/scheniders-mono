"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useTheme } from "next-themes";
import { spreadTheme } from "@scheniders/ui/spread-theme";
import { SunMoon } from "@scheniders/ui/sun-moon";
import { useLanguage } from "@/hooks/use-language";

export function ThemeToggle() {
    const [mounted, setMounted] = useState(false);
    const { setTheme, resolvedTheme } = useTheme();
    const { t } = useLanguage();

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted || !resolvedTheme) {
        return (
            <div className="w-10 h-10 rounded-full bg-[var(--card-bg)] border border-[var(--card-border)] flex items-center justify-center text-muted" />
        );
    }

    const next = resolvedTheme === "dark" ? "light" : "dark";
    const label = t(next === "light" ? "theme.toLight" : "theme.toDark");

    return (
        <button
            onClick={(e) => spreadTheme(e.currentTarget, next, () => flushSync(() => setTheme(next)))}
            className="relative w-10 h-10 rounded-full bg-[var(--card-bg)] border border-[var(--card-border)] flex items-center justify-center text-muted hover:text-foreground hover:border-[var(--foreground-muted)] transition-all overflow-hidden"
            title={label}
            aria-label={label}
        >
            <SunMoon className="w-5 h-5" />
        </button>
    );
}
