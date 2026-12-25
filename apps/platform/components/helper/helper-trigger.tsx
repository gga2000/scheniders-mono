"use client";

import { BimoMark } from "@/components/helper/bimo-mark";
import { useLanguage } from "@/components/providers/language-provider";
import { useHelperStatus } from "@/hooks/use-helper";
import { useHelperStore } from "@/store/use-helper-store";

/** Opens Bimo, Fermi's helper, and is where he lives: marked, so that he finds it from the page he walks on. Renders nothing in a shop that does not have him. */
export function HelperTrigger() {
    const at = useHelperStore((s) => (s.isOpen ? "panel" : s.isOut ? "page" : "home"));
    const open = useHelperStore((s) => s.open);
    const { data } = useHelperStatus();
    const { t } = useLanguage();
    if (!data?.on) return null;
    return (
        <button type="button" data-bimo-home onClick={open} title={t("helper.open")} aria-label={t("helper.open")} className="group flex h-10 w-10 items-center justify-center rounded-full">
            <BimoMark at={at} className="h-[38px] w-[38px]" />
        </button>
    );
}
