"use client";

import { Languages } from "lucide-react";
import type { ConsoleLang } from "@/lib/console-lang";
import { cn } from "@/lib/utils";

const CHOICES: ReadonlyArray<{ lang: ConsoleLang; label: string; name: string }> = [
  { lang: "ar", label: "عربي", name: "Arabic" },
  { lang: "en", label: "EN", name: "English" },
];

/**
 * The Merchants page's language: Arabic (the default) or English, kept in this
 * browser. Each choice is written in its own language, so a person who reads
 * only one of them can still find it.
 */
export function MerchantsLangSwitch({ lang, onChange }: { lang: ConsoleLang; onChange: (lang: ConsoleLang) => void }) {
  return (
    <div
      role="group"
      aria-label={lang === "ar" ? "لغة الصفحة" : "Page language"}
      data-slide-pick=""
      className="flex items-center gap-1 p-1 rounded-xl bg-[var(--card-bg)] border border-[var(--card-border)] shadow-sm [--pick-bg:#1E1E1E] dark:[--pick-bg:white] [--pick-radius:8px]"
    >
      <Languages className="w-4 h-4 mx-1.5 text-foreground/60" aria-hidden />
      {CHOICES.map((choice) => (
        <button
          key={choice.lang}
          type="button"
          lang={choice.lang}
          aria-pressed={lang === choice.lang}
          title={choice.name}
          onClick={() => onChange(choice.lang)}
          className={cn(
            "px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors",
            lang === choice.lang
              ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]"
              : "text-foreground/70 hover:bg-foreground/5 hover:text-foreground",
          )}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}
