"use client";

import { useMerchantsLang, type ConsoleLang } from "@/lib/console-lang";
import { cn } from "@/lib/utils";

const CHOICES: ReadonlyArray<{ lang: ConsoleLang; label: string; name: string }> = [
  { lang: "ar", label: "عربي", name: "Arabic" },
  { lang: "en", label: "EN", name: "English" },
];

/**
 * عربي / EN in the top bar, so it is in reach on the pages that are written in
 * English only too. The same kept choice as the switch on the bilingual pages:
 * pressing one moves the other.
 */
export function FrameLangSwitch() {
  const [lang, setLang] = useMerchantsLang();
  return (
    <div role="group" aria-label={lang === "ar" ? "لغة القائمة والصفحات" : "Language of the menu and pages"} className="mr-1 flex items-center rounded-xl bg-black/5 p-0.5 dark:bg-white/5">
      {CHOICES.map((choice) => (
        <button
          key={choice.lang}
          type="button"
          lang={choice.lang}
          title={choice.name}
          aria-pressed={lang === choice.lang}
          onClick={() => setLang(choice.lang)}
          className={cn(
            "h-8 min-w-9 rounded-[10px] px-2 text-[13px] font-semibold transition-colors",
            lang === choice.lang ? "bg-[var(--card-bg)] text-foreground shadow-sm" : "text-foreground/70 hover:text-foreground",
          )}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}
