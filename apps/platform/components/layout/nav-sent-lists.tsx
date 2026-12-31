"use client";

import { useLanguage } from "@/hooks/use-language";
import { useSentListsCount } from "@/hooks/use-sent-lists-count";
import { NavCount } from "./nav-count";

/** On the menu's wholesale lists: how many a shop sent from its own page and nobody answered yet. */
export function NavSentLists({ collapsed }: { collapsed: boolean }) {
    const { t } = useLanguage();
    const count = useSentListsCount();
    return <NavCount count={count} words={t("wholesale.sent.waiting", { count })} collapsed={collapsed} testId="nav-sent-lists" />;
}
