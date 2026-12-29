"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
    MoreVertical,
    Edit,
    Archive,
    ArchiveRestore,
    Eye,
    ShoppingBag,
    Trash2,
    Copy,
    AlertTriangle,
    Tag,
    PackagePlus,
    ChartNoAxesColumn,
} from "lucide-react";
import { Product } from "@/lib/supabase";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/tooltip";

interface QuickActionsMenuProps {
    product: Product;
    onEdit: () => void;
    onArchive: () => void;
    onRestore?: () => void;
    onViewDetails: () => void;
    onDuplicate?: () => void;
    onDelete?: () => void;
    /** Opens the card's own price popover. */
    onChangePrice?: () => void;
    /** Opens the card's own stock popover. */
    onAdjustStock?: () => void;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    /** The trigger sits on a product photo: give it a solid chip. */
    onPhoto?: boolean;
}

const itemClasses =
    "flex items-center gap-3 px-3 py-2.5 text-sm outline-none cursor-pointer select-none rounded-lg transition-colors data-[highlighted]:bg-[var(--background)]";

export function QuickActionsMenu({
    product,
    onEdit,
    onArchive,
    onRestore,
    onViewDetails,
    onDuplicate,
    onDelete,
    onChangePrice,
    onAdjustStock,
    open,
    onOpenChange,
    onPhoto = false,
}: QuickActionsMenuProps) {
    const { t } = useLanguage();
    const router = useRouter();
    // Editing is for products.edit; everyone else sees the product, not the buttons.
    const canEdit = usePermission().can(PERMISSIONS.EDIT_PRODUCTS);
    const [confirmingArchive, setConfirmingArchive] = useState(false);
    // Price and stock popovers open only once the menu has closed: opened
    // while the menu is up, the menu's focus trap takes focus back and the
    // field never gets it.
    const afterClose = useRef<(() => void) | null>(null);

    const handleOpenChange = (next: boolean) => {
        if (!next) {
            setConfirmingArchive(false);
        }
        onOpenChange?.(next);
    };

    return (
        <DropdownMenu.Root
            open={open}
            onOpenChange={handleOpenChange}
        >
            {/* Tooltip outside the trigger: the trigger's Slot must reach the button itself
                (it passes the open handler and ref; the tooltip wrapper would drop them). */}
            <Tooltip content={t("products.actions.menuTooltip")} side="top" align="center">
                <DropdownMenu.Trigger asChild>
                    <button
                        onClick={(e) => e.stopPropagation()}
                        className={cn(
                            "group/menu flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--foreground)]",
                            !onPhoto && "p-2 opacity-60 dark:opacity-80 hover:bg-[var(--background)] hover:opacity-100 focus-visible:opacity-100"
                        )}
                        aria-label={t("products.actions.menuTooltip")}
                    >
                        {onPhoto ? (
                            <span className="rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)]/90 p-1.5 backdrop-blur-sm transition-colors group-hover/menu:bg-[var(--card-bg)]">
                                <MoreVertical className="h-4 w-4 text-foreground" />
                            </span>
                        ) : (
                            <MoreVertical className="w-4 h-4 text-muted" />
                        )}
                    </button>
                </DropdownMenu.Trigger>
            </Tooltip>

            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="end"
                    sideOffset={4}
                    className="z-50 w-52 bg-[var(--card-bg)] rounded-xl shadow-lg border border-[var(--card-border)] overflow-hidden p-1 animate-in fade-in-0 zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2"
                    onClick={(e) => e.stopPropagation()}
                    onCloseAutoFocus={(e) => {
                        const open = afterClose.current;
                        afterClose.current = null;
                        if (open) {
                            // Focus goes to the popover's field, not back to ⋮.
                            e.preventDefault();
                            open();
                        }
                    }}
                >
                    {/* Both open the product's page; a member who cannot edit sees it read-only. */}
                    {!canEdit && (
                        <DropdownMenu.Item
                            className={cn(itemClasses, "text-foreground")}
                            onSelect={onViewDetails}
                        >
                            <Eye className="w-4 h-4" />
                            {t("products.actions.viewDetails")}
                        </DropdownMenu.Item>
                    )}

                    {/* Edit */}
                    {canEdit && (
                        <DropdownMenu.Item
                            className={cn(itemClasses, "text-foreground")}
                            onSelect={onEdit}
                        >
                            <Edit className="w-4 h-4" />
                            {t("products.actions.editProduct")}
                        </DropdownMenu.Item>
                    )}

                    {canEdit && onChangePrice && !product.is_archived && (
                        <DropdownMenu.Item
                            className={cn(itemClasses, "text-foreground")}
                            onSelect={() => {
                                afterClose.current = onChangePrice;
                            }}
                        >
                            <Tag className="w-4 h-4" />
                            {t("products.actions.changePrice")}
                        </DropdownMenu.Item>
                    )}
                    {canEdit && onAdjustStock && !product.is_archived && (
                        <DropdownMenu.Item
                            className={cn(itemClasses, "text-foreground")}
                            onSelect={() => {
                                afterClose.current = onAdjustStock;
                            }}
                        >
                            <PackagePlus className="w-4 h-4" />
                            {t("products.actions.adjustStock")}
                        </DropdownMenu.Item>
                    )}

                    {/* View Orders */}
                    <DropdownMenu.Item
                        className={cn(itemClasses, "text-foreground")}
                        onSelect={() => router.push(`/orders?product=${encodeURIComponent(product.name)}`)}
                    >
                        <ShoppingBag className="w-4 h-4" />
                        {t("products.actions.viewOrders")}
                    </DropdownMenu.Item>
                    {!product.is_supply && (
                        <DropdownMenu.Item className={cn(itemClasses, "text-foreground")} onSelect={() => router.push(`/products/${product.id}/report`)}>
                            <ChartNoAxesColumn className="w-4 h-4" />
                            {t("productReport.title")}
                        </DropdownMenu.Item>
                    )}

                    <DropdownMenu.Separator className="h-px bg-[var(--card-border)] my-1" />

                    {/* Duplicate */}
                    {canEdit && onDuplicate && !product.is_archived && (
                        <DropdownMenu.Item
                            className={cn(itemClasses, "text-foreground")}
                            onSelect={onDuplicate}
                        >
                            <Copy className="w-4 h-4" />
                            {t("products.actions.duplicate")}
                        </DropdownMenu.Item>
                    )}

                    <DropdownMenu.Separator className="h-px bg-[var(--card-border)] my-1" />

                    {/* Archive / Restore with inline confirmation */}
                    {!canEdit ? null : product.is_archived && onRestore ? (
                        <DropdownMenu.Item
                            className={cn(itemClasses, "text-green-600 dark:text-green-300")}
                            onSelect={onRestore}
                        >
                            <ArchiveRestore className="w-4 h-4" />
                            {t("products.actions.restore")}
                        </DropdownMenu.Item>
                    ) : confirmingArchive ? (
                        <DropdownMenu.Item
                            className={cn(
                                itemClasses,
                                "text-amber-600 bg-amber-50 dark:bg-amber-950/30 data-[highlighted]:bg-amber-100 dark:data-[highlighted]:bg-amber-950/50 dark:text-amber-300"
                            )}
                            onSelect={(e) => {
                                e.preventDefault();
                                onArchive();
                                setConfirmingArchive(false);
                            }}
                        >
                            <AlertTriangle className="w-4 h-4" />
                            {t("products.actions.confirmArchive")}
                        </DropdownMenu.Item>
                    ) : (
                        <DropdownMenu.Item
                            className={cn(itemClasses, "text-amber-600 dark:text-amber-300")}
                            onSelect={(e) => {
                                e.preventDefault();
                                setConfirmingArchive(true);
                            }}
                        >
                            <Archive className="w-4 h-4" />
                            {t("products.actions.archive")}
                        </DropdownMenu.Item>
                    )}

                    {/* Delete opens the impact dialog, which offers Archive instead. */}
                    {onDelete && (
                        <DropdownMenu.Item
                            className={cn(itemClasses, "text-rose-600 dark:text-rose-300")}
                            onSelect={() => onDelete()}
                        >
                            <Trash2 className="w-4 h-4" />
                            {t("products.actions.deletePermanently")}
                        </DropdownMenu.Item>
                    )}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}
