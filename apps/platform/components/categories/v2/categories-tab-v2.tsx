"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FolderTree, Plus, Undo2 } from "lucide-react";
import Fuse from "fuse.js";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { categoryWriteErrorKey } from "@/lib/product-write-error";
import {
  useCategoriesQuery,
  useCategoryMembershipsQuery,
  useAddCategoryMutation,
  useUpdateCategoryMutation,
  useArchiveCategoryMutation,
  useRestoreCategoryMutation,
  useDeleteCategoryMutation,
  useDuplicateCategoryMutation,
  useReorderCategoriesMutation,
  useBulkUpdateCategoriesMutation,
  restoreStatusOf,
  type CategoryBulkPatch,
  type ReorderEntry,
} from "@/hooks/use-categories-query";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useCategoryStore } from "@/store/use-category-store";
import type { Category, CategoryScope } from "@scheniders/shared";
import { PageTransition } from "@/components/layout/page-transition";
import { WidgetLoadError } from "@/components/dashboard/widget-query-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@scheniders/ui/dialog";
import {
  CategoryFormModal,
  type CategoryFormData,
} from "@/components/categories/category-form-modal";
import { ProductsTabHeader, TAB_PRIMARY_BTN } from "@/components/products/products-tab-header";
import { CategoryGaps } from "./category-gaps";
import { CategoryFiltersBar } from "./category-filters-bar";
import { CategoryBulkActionsBar } from "./category-bulk-actions-bar";
import { CategoryTreeView } from "./views/category-tree-view";
import { CategoryGridView } from "./views/category-grid-view";

export function CategoriesTabV2() {
  const { t } = useLanguage();
  const { data: categories = [], isLoading, isLoadingError, refetch } = useCategoriesQuery({
    includeArchived: true,
  });
  const { products, pending: productsPending, error: productsError } = useProductsCrud();
  const { data: memberships = [], isSuccess: membershipsReady } = useCategoryMembershipsQuery();

  const addMutation = useAddCategoryMutation();
  const updateMutation = useUpdateCategoryMutation();
  const archiveMutation = useArchiveCategoryMutation();
  const restoreMutation = useRestoreCategoryMutation();
  const deleteMutation = useDeleteCategoryMutation();
  const duplicateMutation = useDuplicateCategoryMutation();
  const reorderMutation = useReorderCategoriesMutation();
  const bulkMutation = useBulkUpdateCategoriesMutation();

  const viewMode = useCategoryStore((s) => s.viewMode);
  const filters = useCategoryStore((s) => s.filters);
  const selectedIds = useCategoryStore((s) => s.selectedIds);
  const clearSelection = useCategoryStore((s) => s.clearSelection);
  const setSelected = useCategoryStore((s) => s.setSelected);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"add" | "edit">("add");
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [lastArchivedIds, setLastArchivedIds] = useState<string[]>([]);
  const [undoTimeLeft, setUndoTimeLeft] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null);
  const undoTickRef = useRef<ReturnType<typeof setInterval>>(undefined);
  const undoTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const UNDO_TIMEOUT_MS = 8000;

  const clearUndoTimers = useCallback(() => {
    if (undoTickRef.current) clearInterval(undoTickRef.current);
    if (undoTimeoutRef.current) clearTimeout(undoTimeoutRef.current);
    undoTickRef.current = undefined;
    undoTimeoutRef.current = undefined;
  }, []);

  const startUndoCountdown = useCallback(() => {
    clearUndoTimers();
    setUndoTimeLeft(UNDO_TIMEOUT_MS);
    undoTickRef.current = setInterval(() => {
      setUndoTimeLeft((t) => Math.max(0, t - 100));
    }, 100);
    undoTimeoutRef.current = setTimeout(() => {
      clearUndoTimers();
      setUndoTimeLeft(0);
      setLastArchivedIds([]);
    }, UNDO_TIMEOUT_MS);
  }, [clearUndoTimers]);

  useEffect(() => {
    return () => {
      clearUndoTimers();
    };
  }, [clearUndoTimers]);

  // A category holds the products that point at it plus its curated members
  // (product_categories), the same set the storefront shows on its page.
  const curatedCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of memberships) map[m.category_id] = (map[m.category_id] ?? 0) + 1;
    return map;
  }, [memberships]);

  const productCountMap = useMemo(() => {
    const members = new Map<string, Set<string>>();
    const add = (categoryId: string, productId: string) => {
      const set = members.get(categoryId) ?? new Set<string>();
      set.add(productId);
      members.set(categoryId, set);
    };
    for (const p of products) if (p.category_id) add(p.category_id, p.id);
    for (const m of memberships) add(m.category_id, m.product_id);
    const map: Record<string, number> = {};
    for (const [id, set] of members) map[id] = set.size;
    return map;
  }, [products, memberships]);

  // Coverage is about what customers can be shown: supplies (boxes, labels)
  // and archived products never need a category.
  const sellable = useMemo(() => products.filter((p) => !p.is_supply && !p.is_archived), [products]);
  const uncategorizedCount = useMemo(() => {
    const curated = new Set(memberships.map((m) => m.product_id));
    return sellable.filter((p) => !p.category_id && !curated.has(p.id)).length;
  }, [sellable, memberships]);

  // The two gaps the top line counts and filters by, so its number is the list's length.
  const liveCategories = useMemo(() => categories.filter((c) => c.status !== "archived"), [categories]);
  const parentIds = useMemo(() => new Set(liveCategories.map((c) => c.parent_id)), [liveCategories]);
  // A category kept for the shop itself is never in the store's menu on purpose.
  const isHiddenFromMenu = useCallback((c: Category) => !c.show_in_main_nav && c.scope !== "internal", []);
  // A category that only holds other categories is not empty.
  const isEmpty = useCallback((c: Category) => (productCountMap[c.id] ?? 0) === 0 && !parentIds.has(c.id), [productCountMap, parentIds]);
  // Counts wait for every list they read: a half-loaded one would call every category empty.
  const gapsReady = !isLoading && !productsPending && !productsError && membershipsReady;

  const fuse = useMemo(
    () =>
      new Fuse(categories, {
        keys: ["name", "slug", "description", "name_ar", "name_en"],
        threshold: 0.3,
        ignoreLocation: true,
      }),
    [categories],
  );

  const filtered = useMemo(() => {
    let list = categories;

    // Status
    list = list.filter((c) => filters.statuses.includes(c.status));

    if (filters.gap === "hidden") list = list.filter(isHiddenFromMenu);
    else if (filters.gap === "empty") list = list.filter(isEmpty);
    if (filters.navOnly) list = list.filter((c) => c.show_in_main_nav);
    // "both" categories answer to either audience, so they survive a website or
    // store filter — hiding them would misrepresent what the storefront shows.
    if (filters.scope === "website") list = list.filter((c) => c.scope !== "internal");
    else if (filters.scope === "internal") list = list.filter((c) => c.scope !== "website");
    else if (filters.scope === "both") list = list.filter((c) => c.scope === "both");
    if (filters.parent === "top-level") list = list.filter((c) => !c.parent_id);
    else if (filters.parent === "sub") list = list.filter((c) => !!c.parent_id);

    if (filters.searchQuery.trim().length > 0) {
      const matched = fuse.search(filters.searchQuery.trim()).map((r) => r.item);
      const allowed = new Set(matched.map((c) => c.id));
      list = list.filter((c) => allowed.has(c.id));
    }

    return list;
  }, [categories, filters, fuse, isHiddenFromMenu, isEmpty]);

  const openNew = useCallback(() => {
    setEditingCategory(null);
    setModalMode("add");
    setIsModalOpen(true);
  }, []);

  const openEdit = useCallback((c: Category) => {
    setEditingCategory(c);
    setModalMode("edit");
    setIsModalOpen(true);
  }, []);

  const handleSubmit = useCallback(
    async (data: CategoryFormData) => {
      if (modalMode === "add") {
        await addMutation.mutateAsync(data);
        toast.success(t("categories.toast.created"));
      } else if (editingCategory) {
        await updateMutation.mutateAsync({
          id: editingCategory.id,
          data: data as unknown as Partial<Category>,
        });
        toast.success(t("categories.toast.updated"));
      }
    },
    [addMutation, updateMutation, modalMode, editingCategory, t],
  );

  // Category writes need products.edit; RLS has the final say, and a refused
  // write now throws (it used to match no rows and still toast success).
  const { can } = usePermission();
  const canEditCategories = can(PERMISSIONS.EDIT_PRODUCTS);
  // RLS lets only products.manage delete a category.
  const canDeleteCategories = can(PERMISSIONS.MANAGE_PRODUCTS);
  const reportCategoryError = useCallback(
    (err: unknown) => toast.error(t(categoryWriteErrorKey(err))),
    [t],
  );
  /** One write for all ids; reports how many did not change. */
  const runBulk = useCallback(
    async (ids: string[], patch: CategoryBulkPatch): Promise<string[]> => {
      let done: string[];
      try {
        done = await bulkMutation.mutateAsync({ ids, patch });
      } catch (err) {
        reportCategoryError(err);
        return [];
      }
      if (done.length < ids.length) {
        toast.error(
          t("categories.error.someFailed", { failed: ids.length - done.length, total: ids.length }) +
            " " + t("products.errors.notPermitted"),
        );
      }
      return done;
    },
    [bulkMutation, reportCategoryError, t],
  );
  /** Restores each category to the status it had before archiving, one write per status. */
  const runRestore = useCallback(
    async (ids: string[]): Promise<string[]> => {
      const byId = new Map(categories.map((c) => [c.id, c]));
      const drafts = ids.filter((id) => {
        const c = byId.get(id);
        return c ? restoreStatusOf(c) === "draft" : false;
      });
      const draftSet = new Set(drafts);
      const published = ids.filter((id) => !draftSet.has(id));
      const done = await Promise.all([
        published.length > 0 ? runBulk(published, { status: "published", archived_at: null }) : Promise.resolve([]),
        drafts.length > 0 ? runBulk(drafts, { status: "draft", archived_at: null }) : Promise.resolve([]),
      ]);
      return done.flat();
    },
    [categories, runBulk],
  );
  /** After a bulk write, only the rows that failed stay selected, ready to retry. */
  const keepFailedSelected = useCallback(
    (ids: string[], done: string[]) => {
      const ok = new Set(done);
      const failed = ids.filter((id) => !ok.has(id));
      if (failed.length === 0) clearSelection();
      else setSelected(failed);
    },
    [clearSelection, setSelected],
  );

  const handleArchive = useCallback(
    async (c: Category) => {
      if (!canEditCategories) return;
      try {
        await archiveMutation.mutateAsync(c.id);
      } catch (err) {
        reportCategoryError(err);
        return;
      }
      setLastArchivedIds([c.id]);
      startUndoCountdown();
      toast.success(t("categories.toast.archived"));
    },
    [archiveMutation, startUndoCountdown, t, canEditCategories, reportCategoryError],
  );

  const handleRestore = useCallback(
    async (c: Category) => {
      if (!canEditCategories) return;
      try {
        await restoreMutation.mutateAsync(c);
      } catch (err) {
        reportCategoryError(err);
        return;
      }
      toast.success(t("categories.toast.restored"));
    },
    [restoreMutation, t, canEditCategories, reportCategoryError],
  );

  const handleDelete = useCallback(
    async (c: Category) => {
      if (!canDeleteCategories) return;
      // Deleting cascades into curated members and subcategories and unlinks
      // products, so the check waits for both lists instead of passing on an
      // empty one.
      if (!membershipsReady || productsPending || productsError) {
        toast.error(t("categories.error.stillChecking"));
        return;
      }
      if ((curatedCountMap[c.id] ?? 0) > 0) {
        toast.error(t("categories.error.hasCurated"));
        return;
      }
      if ((productCountMap[c.id] ?? 0) > 0) {
        toast.error(t("categories.error.hasProducts"));
        return;
      }
      if (categories.some((other) => other.parent_id === c.id)) {
        toast.error(t("categories.error.hasChildren"));
        return;
      }
      // The app's own dialog names the category; the browser confirm cannot.
      setPendingDelete(c);
    },
    [productCountMap, curatedCountMap, membershipsReady, productsPending, productsError, categories, canDeleteCategories, t, reportCategoryError],
  );

  const confirmDelete = useCallback(async () => {
    const c = pendingDelete;
    if (!c) return;
    setPendingDelete(null);
    try {
      await deleteMutation.mutateAsync(c.id);
    } catch (err) {
      reportCategoryError(err);
      return;
    }
    toast.success(t("categories.toast.deleted"));
  }, [pendingDelete, deleteMutation, reportCategoryError, t]);

  const handleDuplicate = useCallback(
    async (c: Category) => {
      if (!canEditCategories) return;
      try {
        await duplicateMutation.mutateAsync({ id: c.id, withProducts: false, copySuffix: t("categories.copySuffix") });
      } catch (err) {
        reportCategoryError(err);
        return;
      }
      toast.success(t("categories.toast.duplicated"));
    },
    [duplicateMutation, t, canEditCategories, reportCategoryError],
  );

  // Scope is a one-field write, so it commits on click instead of making the
  // merchant open the edit sheet to change who a category is for.
  const handleScopeChange = useCallback(
    async (c: Category, scope: CategoryScope) => {
      if (!canEditCategories) return;
      try {
        await updateMutation.mutateAsync({
          id: c.id,
          data: { scope },
        });
      } catch (err) {
        reportCategoryError(err);
      }
    },
    [updateMutation, canEditCategories, reportCategoryError],
  );

  const handleToggleVisibility = useCallback(
    async (c: Category) => {
      if (!canEditCategories) return;
      try {
        await updateMutation.mutateAsync({
          id: c.id,
          data: { is_visible: !c.is_visible } as Partial<Category>,
        });
      } catch (err) {
        reportCategoryError(err);
      }
    },
    [updateMutation, canEditCategories, reportCategoryError],
  );

  const handleReorder = useCallback(
    (entries: ReorderEntry[]) => {
      reorderMutation.mutate(entries, {
        onError: () =>
          toast.error(t("categories.error.reorder")),
      });
    },
    [reorderMutation, t],
  );

  const handleBulkArchive = useCallback(async () => {
    if (!canEditCategories) return;
    const ids = await runBulk([...selectedIds], { status: "archived", archived_at: new Date().toISOString() });
    keepFailedSelected(selectedIds, ids);
    if (ids.length === 0) return;
    setLastArchivedIds(ids);
    startUndoCountdown();
    toast.success(
      (t("categories.toast.bulkArchived")) + ` (${ids.length})`,
    );
  }, [selectedIds, keepFailedSelected, startUndoCountdown, t, canEditCategories, runBulk]);

  const handleBulkRestore = useCallback(async () => {
    if (!canEditCategories) return;
    const ids = await runRestore([...selectedIds]);
    keepFailedSelected(selectedIds, ids);
    if (ids.length === 0) return;
    toast.success(
      (t("categories.toast.bulkRestored")) + ` (${ids.length})`,
    );
  }, [selectedIds, keepFailedSelected, t, canEditCategories, runRestore]);

  const handleBulkToggleNav = useCallback(
    async (show: boolean) => {
      if (!canEditCategories) return;
      const ids = await runBulk([...selectedIds], { show_in_main_nav: show });
      keepFailedSelected(selectedIds, ids);
      if (ids.length === 0) return;
      toast.success(
        show
          ? t("categories.toast.bulkShowNav")
          : t("categories.toast.bulkHideNav"),
      );
    },
    [selectedIds, keepFailedSelected, t, canEditCategories, runBulk],
  );

  const handleUndoArchive = useCallback(async () => {
    if (lastArchivedIds.length === 0) return;
    clearUndoTimers();
    setUndoTimeLeft(0);
    const restored = await runRestore(lastArchivedIds);
    setLastArchivedIds([]);
    if (restored.length > 0) toast.success(t("categories.toast.undoArchive"));
  }, [lastArchivedIds, clearUndoTimers, t, runRestore]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inForm =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (inForm && e.key !== "Escape") return;

      if (canEditCategories && e.key === "n" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        openNew();
      } else if (e.key === "/") {
        e.preventDefault();
        const el = document.querySelector<HTMLInputElement>(
          "input[data-shortcut-target='category-search']",
        );
        el?.focus();
      } else if (e.key === "Escape" && selectedIds.length > 0) {
        clearSelection();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openNew, selectedIds.length, clearSelection, canEditCategories]);

  const emptyText = categories.length === 0 ? t("categories.empty.none") : t("categories.empty.noMatch");

  // A list that did not arrive is not an empty list: no zeros, no "no categories yet".
  if (isLoadingError) {
    return (
      <PageTransition>
        <WidgetLoadError
          className=""
          title={t("common.loadFailedTitle")}
          detail={t("common.loadFailedHint")}
          onRetry={() => void refetch()}
        />
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="space-y-4">
        <ProductsTabHeader icon={FolderTree} title={t("nav.categories")} hint={t("categories.hint")}>
          {canEditCategories && (
            <button type="button" onClick={openNew} className={TAB_PRIMARY_BTN}>
              <Plus className="h-4 w-4" aria-hidden />
              {t("categories.new")}
            </button>
          )}
        </ProductsTabHeader>

        {gapsReady && (
          <CategoryGaps
            uncategorized={uncategorizedCount}
            hidden={liveCategories.filter(isHiddenFromMenu).length}
            empty={liveCategories.filter(isEmpty).length}
          />
        )}

        <CategoryFiltersBar />

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-[var(--pastel-yellow)] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : viewMode === "grid" ? (
          canEditCategories ? (
            <CategoryGridView
              categories={filtered}
              emptyText={emptyText}
              productCountMap={productCountMap}
              onEdit={openEdit}
              onToggleVisibility={handleToggleVisibility}
              onScopeChange={handleScopeChange}
              selectable
            />
          ) : (
            <CategoryGridView categories={filtered} emptyText={emptyText} productCountMap={productCountMap} />
          )
        ) : canEditCategories ? (
          <CategoryTreeView
            categories={filtered}
            emptyText={emptyText}
            productCountMap={productCountMap}
            onEdit={openEdit}
            onDuplicate={handleDuplicate}
            onArchive={handleArchive}
            onDelete={canDeleteCategories ? handleDelete : undefined}
            onToggleVisibility={handleToggleVisibility}
            onScopeChange={handleScopeChange}
            onReorder={handleReorder}
            selectable
          />
        ) : (
          <CategoryTreeView categories={filtered} emptyText={emptyText} productCountMap={productCountMap} />
        )}

        {canEditCategories && (
          <CategoryBulkActionsBar
            selectedCount={selectedIds.length}
            totalCount={filtered.length}
            onArchive={handleBulkArchive}
            onRestore={handleBulkRestore}
            onToggleNav={handleBulkToggleNav}
            onClear={clearSelection}
            onUndo={lastArchivedIds.length > 0 ? handleUndoArchive : undefined}
          />
        )}

        <AnimatePresence>
          {lastArchivedIds.length > 0 && undoTimeLeft > 0 && (
            <motion.div
              key="bulk-undo-pill"
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50"
            >
              <button
                type="button"
                onClick={handleUndoArchive}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--ink)] text-white text-xs font-medium shadow-md"
              >
                <Undo2 className="w-3.5 h-3.5" />
                {t("categories.bulk.undoArchiveAction")}
                <span className="opacity-70">
                  ({Math.ceil(undoTimeLeft / 1000)}s)
                </span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <CategoryFormModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleSubmit}
          category={editingCategory}
          categories={categories}
          mode={modalMode}
        />
      </div>
      <Dialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("categories.confirm.deleteTitle", { name: pendingDelete?.name ?? "" })}</DialogTitle>
            <DialogDescription>{t("categories.confirm.delete")}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-[var(--card-border)]"
            >
              {t("products.cats.cancel")}
            </button>
            <button
              type="button"
              onClick={() => void confirmDelete()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-rose-500 text-white hover:bg-rose-600"
            >
              {t("products.cats.delete")}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}
