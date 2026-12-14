"use client";

import { Flag } from "lucide-react";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import { useMyCallsDue } from "@/hooks/use-my-calls-due";
import { useAdminStore } from "@/store/use-admin-store";
import { useConsoleLang, type ConsoleLang } from "@/lib/console-lang";
import { shopsWordAr } from "@/lib/support-owners";

/** The flag's tooltip and screen-reader name. */
export function myCallsDueLabel(on: boolean, count: number | undefined, failed: boolean, lang: ConsoleLang = "en"): string {
  if (lang === "ar") {
    if (on) return "طلّع كل المتاجر";
    if (failed) return "اتصالاتي المستحقة: ما كدرنا نحمّلها";
    if (count === undefined) return "اتصالاتي المستحقة: دا نحمّل…";
    return `اتصالاتي المستحقة: ${shopsWordAr(count)}`;
  }
  if (on) return "Show all shops";
  if (failed) return "My calls due: could not load";
  if (count === undefined) return "My calls due: loading";
  return `My calls due: ${count} ${count === 1 ? "shop" : "shops"}`;
}

/**
 * "My calls due" in the Merchants toolbar's Filter group: the badge counts my
 * shops with a support call due today or late; a click lists only those
 * shops (amber while on), a second click lists every shop again.
 */
export function MyCallsDueButton() {
  const on = useAdminStore((s) => s.callsDueFilter);
  const setOn = useAdminStore((s) => s.setCallsDueFilter);
  const { data: count, isError } = useMyCallsDue();
  const lang = useConsoleLang();

  return (
    <ToolbarIconButton
      icon={Flag}
      label={myCallsDueLabel(on, count, isError, lang)}
      tone={on ? "amber" : "plain"}
      pressed={on}
      badge={count}
      // Nothing to show yet: turning it on would only empty the list. Once on, it can always be turned off.
      disabled={!on && !count}
      onClick={() => setOn(!on)}
    />
  );
}
