"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Plus } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { MoreRow } from "./more-options";
import { CardTitle, editorCard } from "./editor-card";
import { menuItemClass } from "./product-editor-menu";
import { OPTION_GROUPS, useMoreOptions, type MoreOptionsInput } from "./use-more-options";

/**
 * The rare options, in the right column under price and stock (two columns,
 * 8 Dec): only the ones the product uses show, each saying what it holds;
 * «ضيف خيار» lists the rest. 56 products use none of most of these (6 Dec).
 */
export function ProductMoreOptions(props: MoreOptionsInput) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const { rows, readOnly } = props;
    const { shown, hidden } = useMoreOptions(props);

    return (
        <section id="section-more" className={cn(editorCard, "scroll-mt-36 pb-3")}>
            <CardTitle title={t("productEditor.more.title")} hint={t("productEditor.more.hint")} />
            {/* Nothing on: the title and «ضيف خيار» say it, a "nothing yet" line only repeated it. */}
            {shown.length === 0 ? null : (
                <div className="divide-y divide-[var(--card-border)] border-y border-[var(--card-border)]">
                    {shown.map((r) => (
                        <MoreRow key={r.id} id={r.id} label={r.label} value={r.value} open={rows.openRows.has(r.id)} onToggle={() => rows.toggle(r.id)} readOnly={readOnly}>
                            {r.body}
                        </MoreRow>
                    ))}
                </div>
            )}
            {!readOnly && hidden.length > 0 && (
                <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                        <button
                            type="button"
                            className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full px-1 text-[14px] font-medium text-foreground hover:underline"
                        >
                            <Plus className="h-4 w-4" />
                            {t("productEditor.more.add")}
                        </button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                        <DropdownMenu.Content
                            align="start"
                            sideOffset={6}
                            className="z-50 max-h-[min(60vh,420px)] w-64 overflow-y-auto rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1 shadow-lg"
                        >
                            {OPTION_GROUPS.map((group) => {
                                const items = hidden.filter((r) => r.group === group);
                                if (items.length === 0) return null;
                                return (
                                    <DropdownMenu.Group key={group} className="py-1 [&+&]:border-t [&+&]:border-[var(--card-border)]">
                                        <DropdownMenu.Label dir={textDir} className="px-3 pb-1 pt-1.5 text-left text-[13px] font-medium text-muted">
                                            {t(`products.ed.more.group.${group}`)}
                                        </DropdownMenu.Label>
                                        {items.map((r) => (
                                            // dir on the words, not the row: an RTL row started its text at the right.
                                            <DropdownMenu.Item key={r.id} className={menuItemClass} onSelect={() => rows.open(r.id)}>
                                                <span dir={textDir}>{r.label}</span>
                                            </DropdownMenu.Item>
                                        ))}
                                    </DropdownMenu.Group>
                                );
                            })}
                        </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                </DropdownMenu.Root>
            )}
        </section>
    );
}
