"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Archive, ArchiveRestore, Copy, MoreHorizontal } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

interface ProductEditorMenuProps {
    onDuplicate?: () => void;
    /** Shown while the product is not archived. */
    onArchive?: () => void;
    /** Shown while it is archived. */
    onRestore?: () => void;
}

export const menuItemClass =
    "flex items-center gap-3 px-3 py-2.5 text-sm text-foreground outline-none cursor-pointer select-none rounded-lg transition-colors data-[highlighted]:bg-[var(--background)]";

/** The editor's rare actions, out of the header: copy the product, archive or bring it back. */
export function ProductEditorMenu({ onDuplicate, onArchive, onRestore }: ProductEditorMenuProps) {
    const { t } = useLanguage();
    if (!onDuplicate && !onArchive && !onRestore) return null;
    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
                <button
                    type="button"
                    aria-label={t("products.ed.menu")}
                    className="w-10 h-10 flex items-center justify-center rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:border-[var(--foreground-muted)] transition-colors"
                >
                    <MoreHorizontal className="w-4 h-4" />
                </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="end"
                    sideOffset={6}
                    className="z-50 w-52 p-1 bg-[var(--card-bg)] rounded-xl shadow-lg border border-[var(--card-border)]"
                >
                    {onDuplicate && (
                        <DropdownMenu.Item className={menuItemClass} onSelect={onDuplicate}>
                            <Copy className="w-4 h-4" />
                            {t("products.ed.duplicate")}
                        </DropdownMenu.Item>
                    )}
                    {onArchive && (
                        <DropdownMenu.Item className={cn(menuItemClass, "text-rose-700 dark:text-rose-300")} onSelect={onArchive}>
                            <Archive className="w-4 h-4" />
                            {t("products.actions.archive")}
                        </DropdownMenu.Item>
                    )}
                    {onRestore && (
                        <DropdownMenu.Item className={menuItemClass} onSelect={onRestore}>
                            <ArchiveRestore className="w-4 h-4" />
                            {t("products.actions.restore")}
                        </DropdownMenu.Item>
                    )}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}
