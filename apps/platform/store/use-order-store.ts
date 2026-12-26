import { create } from "zustand";
import type { DangerBand } from "@/lib/shield/danger";
import { persist, createJSONStorage, type StateStorage } from "zustand/middleware";
import { Order } from "@/types/order";
import type { PrimeRowFilter } from "@/lib/prime/track";
import type { PrimeQueueId } from "@/lib/prime/queues";
import type { SavedOrderDraft } from "@/lib/orders/order-drafts";
import type { RunStatus } from "@/lib/orders/order-run";

// ---------------------------------------------------------------------------
// Debounced Storage Adapter
// Batches localStorage writes to avoid blocking the main thread on rapid
// state changes (search keystrokes, filter toggles, modal opens).
// Reads are instant; writes are coalesced with a 1s trailing debounce, and
// written at once when the page is left: a chip switched off just before a
// reload was back on after it.
// ---------------------------------------------------------------------------
function debouncedLocalStorage(): StateStorage {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting: { name: string; value: string } | null = null;
  const write = () => {
    clearTimeout(timer);
    if (waiting) localStorage.setItem(waiting.name, waiting.value);
    waiting = null;
  };
  if (typeof window !== "undefined") window.addEventListener("pagehide", write);
  return {
    getItem: (name) => localStorage.getItem(name),
    setItem: (name, value) => {
      waiting = { name, value };
      clearTimeout(timer);
      timer = setTimeout(write, 1000);
    },
    removeItem: (name) => localStorage.removeItem(name),
  };
}

// ---------------------------------------------------------------------------
// Slice Types
// ---------------------------------------------------------------------------

interface ViewPreferencesSlice {
  viewMode: "list" | "cards" | "table" | "kanban";
  compactView: 0 | 1 | 2;
  compactGrid: boolean;
  actionDock: boolean;
  /** The Prime track band under each Prime parcel's card (the "Prime track on cards" switch). */
  primeTrackOnCards: boolean;
  /** Shield danger section (high / medium / low bar) shown above the cards. */
  showDangerPanel: boolean;
  /** The danger level picked on the Shield slider or section (only its orders are listed, riskiest first). Not persisted. */
  dangerBand: DangerBand | null;
  /** Cards whose band the truck button flipped away from the switch; cleared when the switch moves. Not persisted. */
  primeTrackOverrides: Readonly<Record<string, boolean>>;
  showSearchBar: boolean;
  analyticsLevel: 0 | 1 | 2;
  toolbarCollapsed: boolean;
  soundEnabled: boolean;
  tableDensity: "compact" | "comfortable" | "spacious";

  setViewMode: (mode: "list" | "cards" | "table" | "kanban") => void;
  setCompactView: (val: 0 | 1 | 2) => void;
  setCompactGrid: (val: boolean) => void;
  setActionDock: (val: boolean) => void;
  setPrimeTrackOnCards: (val: boolean) => void;
  setShowDangerPanel: (val: boolean) => void;
  setDangerBand: (band: DangerBand | null) => void;
  setPrimeTrackOverride: (orderId: string, shown: boolean) => void;
  setShowSearchBar: (val: boolean) => void;
  setAnalyticsLevel: (val: 0 | 1 | 2) => void;
  setToolbarCollapsed: (val: boolean) => void;
  toggleToolbarCollapse: () => void;
  setSoundEnabled: (val: boolean) => void;
  setTableDensity: (val: "compact" | "comfortable" | "spacious") => void;
}

interface FilterUISlice {
  showFilters: boolean;
  showPresets: boolean;
  newPresetName: string;
  groupBy: "none" | "status" | "city" | "verified";
  filterDuplicatesOnly: boolean;
  /** Show only orders whose scheduled day has arrived and that still need work. */
  filterDueToday: boolean;
  /** Show only orders in transit 7+ days (lib/orders/stuck-in-transit.ts). */
  filterStuckTransit: boolean;
  /** Show only confirmed orders scheduled for a day after today (lib/orders/scheduled-later.ts). */
  filterScheduledLater: boolean;
  /** Show only returns (RTN-) and replacements (RPL-) (lib/orders/after-sale-count.ts). Not persisted. */
  filterAfterSale: boolean;
  /** «طلب كبير»: orders of BIG_ORDER_PIECES+ pieces only (lib/orders/big-order.ts). */
  filterBigOrders: boolean;
  /** Show only delivered/completed orders of the last 30 days whose payment is not checked (lib/orders/payment-check.ts). */
  filterPaymentUnchecked: boolean;
  /** Show only orders that came in while the shop was billing-locked (lib/billing/lock-orders.ts). */
  filterLockTime: boolean;
  /** Show only orders waiting for the customer whose automatic WhatsApp did not go out (lib/orders/whatsapp-unsent.ts). */
  filterWhatsAppUnsent: boolean;
  /** In transit: show only Prime parcels in this bucket, or stuck 3+ days (lib/prime/track.ts). */
  filterPrimeBucket: PrimeRowFilter | null;
  /** In transit: show only orders that arrived today instead of every in-transit order. Not persisted. */
  inTransitTodayOnly: boolean;
  /** The «معالجة» / «راجع» chip: the list shows that Prime queue across every date (lib/prime/queues.ts). Persisted. */
  primeQueue: PrimeQueueId | null;
  /** The list shows the orders waiting from before today (lib/orders/waiting-before.ts). Not persisted: the page opens on today. */
  waitingBefore: boolean;
  /** An order a card asked the returns desk to take in; the orders page opens the desk with it. */
  returnIntakeRequest: { orderId: string; at: number } | null;
  /**
   * A list another page asked the orders page to show (the bell's «افتحها» on
   * new orders waiting): that status over every date. Works whether the
   * orders page is open already or mounts next. Not persisted.
   */
  ordersDrillRequest: { status: string; at: number; keepDates?: boolean } | null;
  /** The phone Home's «ابدأ»: the orders page opens the orders waiting in this status one after another. Not persisted. */
  orderRunRequest: RunStatus | null;
  sortConfig: { key: string; direction: "asc" | "desc" } | null;
  sortConfigs: Array<{ key: string; direction: "asc" | "desc" }>;
  columnFilters: Record<string, string>;
  openFilterColumn: string | null;
  activePresetId: string | null;
  datePreset: string | null;
  localSearchQuery: string;
  activeDateRange: { startDate: string | null; endDate: string | null };

  setShowFilters: (val: boolean) => void;
  setShowPresets: (val: boolean) => void;
  setNewPresetName: (name: string) => void;
  setGroupBy: (val: "none" | "status" | "city" | "verified") => void;
  setFilterDuplicatesOnly: (val: boolean) => void;
  setFilterDueToday: (val: boolean) => void;
  setFilterStuckTransit: (val: boolean) => void;
  setFilterScheduledLater: (val: boolean) => void;
  setFilterAfterSale: (val: boolean) => void;
  setFilterBigOrders: (val: boolean) => void;
  setFilterPaymentUnchecked: (val: boolean) => void;
  setFilterLockTime: (val: boolean) => void;
  setFilterWhatsAppUnsent: (val: boolean) => void;
  setFilterPrimeBucket: (val: PrimeRowFilter | null) => void;
  setInTransitTodayOnly: (val: boolean) => void;
  /** Opens a Prime queue, or with null goes back to the filtered list: the orders waiting from before today close either way. */
  setPrimeQueue: (val: PrimeQueueId | null) => void;
  /** Shows them alone: whatever narrows the list goes off, or fewer would show than the line counts. */
  openWaitingBefore: () => void;
  requestReturnIntake: (orderId: string | null) => void;
  /** `keepDates`: only the status changes, as when its chip is pressed. */
  requestOrdersDrill: (status: string | null, options?: { keepDates?: boolean }) => void;
  requestOrderRun: (status: RunStatus | null) => void;
  toggleSort: (key: string, shiftKey?: boolean) => void;
  setColumnFilters: (filters: Record<string, string>) => void;
  setOpenFilterColumn: (val: string | null) => void;
  setActivePresetId: (id: string | null) => void;
  setDatePreset: (preset: string | null) => void;
  setLocalSearchQuery: (q: string) => void;
  setActiveDateRange: (range: { startDate: string | null; endDate: string | null }) => void;
}

/** A customer already known when a new order starts. */
export interface NewOrderCustomer {
  phone: string;
  customer_name?: string;
  city?: string;
  address_details?: string;
}

interface ModalsSlice {
  isModalOpen: boolean;
  selectedOrder: Order | null;
  isCreateModalOpen: boolean;
  /** A saved draft the New order dialog opens with (the drafts list, the "saved as draft" toast); cleared when it closes. */
  draftToOpen: SavedOrderDraft | null;
  /** Who `/orders?new=1` is for, until that parameter is gone. Here and not in the URL, which is written to logs. */
  newOrderFor: NewOrderCustomer | null;
  /** Who the open New order dialog was started for; cleared when it closes. */
  createPrefill: NewOrderCustomer | null;
  showDuplicateModal: boolean;
  duplicateOrder: Order | null;
  cancelDialogOpen: boolean;
  orderToCancel: Order | null;
  rejectDialogOpen: boolean;
  orderToReject: Order | null;
  templatePanelOpen: boolean;
  orderForTemplate: Order | null;
  isImportModalOpen: boolean;
  isExportModalOpen: boolean;
  splitOrderDialog: { open: boolean; order: Order | null };
  screenshotOrder: Order | null;
  showDatePicker: boolean;
  datePickerPos: { top: number; left: number };
  colorPickerOpenId: string | null;

  openOrderDetails: (order: Order) => void;
  closeOrderDetails: () => void;
  setSelectedOrder: (order: Order | null) => void;
  setIsModalOpen: (val: boolean) => void;
  setIsCreateModalOpen: (val: boolean) => void;
  openSavedOrderDraft: (draft: SavedOrderDraft) => void;
  requestNewOrderFor: (customer: NewOrderCustomer | null) => void;
  /** Opens the New order dialog, filled for the customer asked for, if any. */
  openRequestedNewOrder: () => void;
  openDuplicateModal: (order: Order) => void;
  closeDuplicateModal: () => void;
  setShowDuplicateModal: (val: boolean) => void;
  setDuplicateOrder: (order: Order | null) => void;
  openCancelDialog: (order: Order) => void;
  closeCancelDialog: () => void;
  setCancelDialogOpen: (val: boolean) => void;
  setOrderToCancel: (order: Order | null) => void;
  openRejectDialog: (order: Order) => void;
  closeRejectDialog: () => void;
  setRejectDialogOpen: (val: boolean) => void;
  setOrderToReject: (order: Order | null) => void;
  openTemplatePanel: (order: Order) => void;
  closeTemplatePanel: () => void;
  setTemplatePanelOpen: (val: boolean) => void;
  setOrderForTemplate: (order: Order | null) => void;
  setIsImportModalOpen: (val: boolean) => void;
  setIsExportModalOpen: (val: boolean) => void;
  openSplitDialog: (order: Order) => void;
  closeSplitDialog: () => void;
  setSplitOrderDialog: (val: { open: boolean; order: Order | null }) => void;
  setScreenshotOrder: (order: Order | null) => void;
  setShowDatePicker: (val: boolean) => void;
  setDatePickerPos: (pos: { top: number; left: number }) => void;
  setColorPickerOpenId: (id: string | null) => void;
}

interface SelectionSlice {
  selectedOrders: Set<string>;
  showArchived: boolean;
  loadingId: string | null;

  toggleOrderSelection: (orderId: string) => void;
  selectAll: (orderIds: string[]) => void;
  clearSelection: () => void;
  setSelectedOrders: (val: Set<string>) => void;
  setShowArchived: (val: boolean) => void;
  setLoadingId: (id: string | null) => void;
}

interface TransientSlice {
  isFilterPanelAnimating: boolean;
  isHeaderAnimating: boolean;
  notificationsEnabled: boolean;
  editingCell: { orderId: string; field: string } | null;

  setIsFilterPanelAnimating: (val: boolean) => void;
  setIsHeaderAnimating: (val: boolean) => void;
  setNotificationsEnabled: (val: boolean) => void;
  setEditingCell: (val: { orderId: string; field: string } | null) => void;

  /**
   * Clear everything that should not outlive a visit to the orders page.
   *
   * ARCH-6: this store is module-level, so an open modal, a bulk selection or a
   * half-finished inline edit survived navigating away and reappeared on return
   * — with `selectedOrder` still holding the snapshot captured last time, which
   * by then is stale. View preferences and filters are deliberately NOT cleared:
   * those are meant to persist, and are what `partialize` writes to storage.
   *
   * The New order dialog's flag is not cleared either: the pages call this when
   * they unmount, and a page also unmounts when the window crosses 768 px and
   * the phone and wide layouts swap, which must not close a half-typed order.
   * OrdersCreateDialog, which lives in the orders layout, closes it on leaving.
   */
  resetTransientState: () => void;
}

// ---------------------------------------------------------------------------
// Combined Store Type
// ---------------------------------------------------------------------------

export type OrderStore = ViewPreferencesSlice &
  FilterUISlice &
  ModalsSlice &
  SelectionSlice &
  TransientSlice;

// ---------------------------------------------------------------------------
// Store Implementation
// ---------------------------------------------------------------------------

export const useOrderStore = create<OrderStore>()(
  persist(
    (set, _get) => ({
      // =====================================================================
      // View Preferences Slice
      // =====================================================================
      viewMode: "list",
      compactView: 0,
      compactGrid: false,
      actionDock: true,
      primeTrackOnCards: true,
      showDangerPanel: false,
      dangerBand: null,
      primeTrackOverrides: {},
      showSearchBar: true,
      analyticsLevel: 0,
      toolbarCollapsed: false,
      soundEnabled: true,

      setViewMode: (mode) => set({ viewMode: mode }),
      setCompactView: (val) => set({ compactView: val }),
      setCompactGrid: (val) => set({ compactGrid: val }),
      setActionDock: (val) => set({ actionDock: val }),
      setPrimeTrackOnCards: (val) => set({ primeTrackOnCards: val, primeTrackOverrides: {} }),
      setShowDangerPanel: (val) => set({ showDangerPanel: val }),
      setDangerBand: (band) => set({ dangerBand: band }),
      setPrimeTrackOverride: (orderId, shown) =>
        set((s) => ({ primeTrackOverrides: { ...s.primeTrackOverrides, [orderId]: shown } })),
      setShowSearchBar: (val) => set({ showSearchBar: val }),
      setAnalyticsLevel: (val) => set({ analyticsLevel: val }),
      setToolbarCollapsed: (val) => set({ toolbarCollapsed: val }),
      toggleToolbarCollapse: () =>
        set((s) => ({ toolbarCollapsed: !s.toolbarCollapsed })),
      setSoundEnabled: (val) => set({ soundEnabled: val }),
      tableDensity: "comfortable",
      setTableDensity: (val) => set({ tableDensity: val }),

      // =====================================================================
      // Filter UI Slice
      // =====================================================================
      showFilters: false,
      showPresets: false,
      newPresetName: "",
      groupBy: "none",
      filterDuplicatesOnly: false,
      filterDueToday: false,
      filterStuckTransit: false,
      filterScheduledLater: false,
      filterAfterSale: false,
      filterBigOrders: false,
      filterPaymentUnchecked: false,
      filterLockTime: false,
      filterWhatsAppUnsent: false,
      filterPrimeBucket: null,
      inTransitTodayOnly: false,
      primeQueue: null,
      waitingBefore: false,
      returnIntakeRequest: null,
      ordersDrillRequest: null,
      orderRunRequest: null,
      sortConfig: null,
      sortConfigs: [],
      columnFilters: {},
      openFilterColumn: null,
      activePresetId: null,
      datePreset: null,
      localSearchQuery: "",
      activeDateRange: { startDate: null, endDate: null },

      setShowFilters: (val) => set({ showFilters: val }),
      setShowPresets: (val) => set({ showPresets: val }),
      setNewPresetName: (name) => set({ newPresetName: name }),
      setGroupBy: (val) => set({ groupBy: val }),
      setFilterDuplicatesOnly: (val) => set({ filterDuplicatesOnly: val }),
      setFilterDueToday: (val) => set({ filterDueToday: val }),
      setFilterStuckTransit: (val) => set({ filterStuckTransit: val }),
      setFilterScheduledLater: (val) => set({ filterScheduledLater: val }),
      setFilterAfterSale: (val) => set({ filterAfterSale: val }),
      setFilterBigOrders: (val) => set({ filterBigOrders: val }),
      setFilterPaymentUnchecked: (val) => set({ filterPaymentUnchecked: val }),
      setFilterLockTime: (val) => set({ filterLockTime: val }),
      setFilterWhatsAppUnsent: (val) => set({ filterWhatsAppUnsent: val }),
      setFilterPrimeBucket: (val) => set({ filterPrimeBucket: val }),
      setInTransitTodayOnly: (val) => set({ inTransitTodayOnly: val }),
      setPrimeQueue: (val) => set({ primeQueue: val, waitingBefore: false }),
      openWaitingBefore: () => set({
        waitingBefore: true,
        primeQueue: null,
        filterDuplicatesOnly: false,
        filterDueToday: false,
        filterStuckTransit: false,
        filterScheduledLater: false,
        filterAfterSale: false,
        filterBigOrders: false,
        filterPaymentUnchecked: false,
        filterLockTime: false,
        filterWhatsAppUnsent: false,
        filterPrimeBucket: null,
        columnFilters: {},
      }),
      requestReturnIntake: (orderId) => set({ returnIntakeRequest: orderId ? { orderId, at: Date.now() } : null }),
      requestOrdersDrill: (status, options) => set({ ordersDrillRequest: status ? { status, at: Date.now(), ...options } : null }),
      requestOrderRun: (status) => set({ orderRunRequest: status }),
      toggleSort: (key, shiftKey) =>
        set((s) => {
          if (shiftKey) {
            // Multi-sort: add or toggle this key in the sortConfigs array (max 3)
            const existing = s.sortConfigs.findIndex(sc => sc.key === key);
            const next = [...s.sortConfigs];
            if (existing >= 0) {
              if (next[existing].direction === "asc") {
                next[existing] = { key, direction: "desc" };
              } else {
                next.splice(existing, 1);
              }
            } else if (next.length < 3) {
              next.push({ key, direction: "asc" });
            }
            return { sortConfigs: next, sortConfig: next.length === 1 ? next[0] : next.length === 0 ? null : s.sortConfig };
          }
          // Single sort (original behavior)
          if (s.sortConfig?.key === key) {
            if (s.sortConfig.direction === "asc")
              return { sortConfig: { key, direction: "desc" }, sortConfigs: [{ key, direction: "desc" }] };
            return { sortConfig: null, sortConfigs: [] };
          }
          return { sortConfig: { key, direction: "asc" }, sortConfigs: [{ key, direction: "asc" }] };
        }),
      setColumnFilters: (filters) => set({ columnFilters: filters }),
      setOpenFilterColumn: (val) => set({ openFilterColumn: val }),
      setActivePresetId: (id) => set({ activePresetId: id }),
      setDatePreset: (preset) => set({ datePreset: preset }),
      setLocalSearchQuery: (q) => set({ localSearchQuery: q }),
      setActiveDateRange: (range) => set({ activeDateRange: range }),

      // =====================================================================
      // Modals Slice
      // =====================================================================
      isModalOpen: false,
      selectedOrder: null,
      isCreateModalOpen: false,
      draftToOpen: null,
      newOrderFor: null,
      createPrefill: null,
      showDuplicateModal: false,
      duplicateOrder: null,
      cancelDialogOpen: false,
      orderToCancel: null,
      rejectDialogOpen: false,
      orderToReject: null,
      templatePanelOpen: false,
      orderForTemplate: null,
      isImportModalOpen: false,
      isExportModalOpen: false,
      splitOrderDialog: { open: false, order: null },
      screenshotOrder: null,
      showDatePicker: false,
      datePickerPos: { top: 0, left: 0 },
      colorPickerOpenId: null,

      openOrderDetails: (order) =>
        set({ isModalOpen: true, selectedOrder: order }),
      closeOrderDetails: () =>
        set({ isModalOpen: false, selectedOrder: null }),
      setSelectedOrder: (order) => set({ selectedOrder: order }),
      setIsModalOpen: (val) => set({ isModalOpen: val }),
      setIsCreateModalOpen: (val) => set(val ? { isCreateModalOpen: true } : { isCreateModalOpen: false, draftToOpen: null, createPrefill: null }),
      openSavedOrderDraft: (draft) => set({ isCreateModalOpen: true, draftToOpen: draft }),
      requestNewOrderFor: (customer) => set({ newOrderFor: customer }),
      openRequestedNewOrder: () => set((s) => ({ isCreateModalOpen: true, createPrefill: s.newOrderFor })),
      openDuplicateModal: (order) =>
        set({ showDuplicateModal: true, duplicateOrder: order }),
      closeDuplicateModal: () =>
        set({ showDuplicateModal: false, duplicateOrder: null }),
      setShowDuplicateModal: (val) => set({ showDuplicateModal: val }),
      setDuplicateOrder: (order) => set({ duplicateOrder: order }),
      openCancelDialog: (order) =>
        set({ cancelDialogOpen: true, orderToCancel: order }),
      closeCancelDialog: () =>
        set({ cancelDialogOpen: false, orderToCancel: null }),
      setCancelDialogOpen: (val) => set({ cancelDialogOpen: val }),
      setOrderToCancel: (order) => set({ orderToCancel: order }),
      openRejectDialog: (order) =>
        set({ rejectDialogOpen: true, orderToReject: order }),
      closeRejectDialog: () =>
        set({ rejectDialogOpen: false, orderToReject: null }),
      setRejectDialogOpen: (val) => set({ rejectDialogOpen: val }),
      setOrderToReject: (order) => set({ orderToReject: order }),
      openTemplatePanel: (order) =>
        set({ templatePanelOpen: true, orderForTemplate: order }),
      closeTemplatePanel: () =>
        set({ templatePanelOpen: false, orderForTemplate: null }),
      setTemplatePanelOpen: (val) => set({ templatePanelOpen: val }),
      setOrderForTemplate: (order) => set({ orderForTemplate: order }),
      setIsImportModalOpen: (val) => set({ isImportModalOpen: val }),
      setIsExportModalOpen: (val) => set({ isExportModalOpen: val }),
      openSplitDialog: (order) =>
        set({ splitOrderDialog: { open: true, order } }),
      closeSplitDialog: () =>
        set({ splitOrderDialog: { open: false, order: null } }),
      setSplitOrderDialog: (val) => set({ splitOrderDialog: val }),
      setScreenshotOrder: (order) => set({ screenshotOrder: order }),
      setShowDatePicker: (val) => set({ showDatePicker: val }),
      setDatePickerPos: (pos) => set({ datePickerPos: pos }),
      setColorPickerOpenId: (id) => set({ colorPickerOpenId: id }),

      // =====================================================================
      // Selection Slice
      // =====================================================================
      selectedOrders: new Set<string>(),
      showArchived: false,
      loadingId: null,

      toggleOrderSelection: (orderId) =>
        set((s) => {
          const next = new Set(s.selectedOrders);
          if (next.has(orderId)) next.delete(orderId);
          else next.add(orderId);
          return { selectedOrders: next };
        }),
      selectAll: (orderIds) => set({ selectedOrders: new Set(orderIds) }),
      clearSelection: () => set({ selectedOrders: new Set<string>() }),
      setSelectedOrders: (val) => set({ selectedOrders: val }),
      setShowArchived: (val) => set({ showArchived: val }),
      setLoadingId: (id) => set({ loadingId: id }),

      // =====================================================================
      // Transient Slice
      // =====================================================================
      isFilterPanelAnimating: false,
      isHeaderAnimating: false,
      notificationsEnabled: true,

      editingCell: null,
      setEditingCell: (val) => set({ editingCell: val }),
      setIsFilterPanelAnimating: (val) => set({ isFilterPanelAnimating: val }),
      setIsHeaderAnimating: (val) => set({ isHeaderAnimating: val }),
      setNotificationsEnabled: (val) => set({ notificationsEnabled: val }),

      resetTransientState: () => set({
        // Modals and the order snapshots they hold
        isModalOpen: false,
        selectedOrder: null,
        showDuplicateModal: false,
        duplicateOrder: null,
        cancelDialogOpen: false,
        orderToCancel: null,
        rejectDialogOpen: false,
        orderToReject: null,
        templatePanelOpen: false,
        orderForTemplate: null,
        isImportModalOpen: false,
        isExportModalOpen: false,
        splitOrderDialog: { open: false, order: null },
        screenshotOrder: null,
        showDatePicker: false,
        colorPickerOpenId: null,
        orderRunRequest: null,
        // Bulk selection and in-flight row state
        selectedOrders: new Set<string>(),
        loadingId: null,
        editingCell: null,
        waitingBefore: false,
        // Animation latches
        isFilterPanelAnimating: false,
        isHeaderAnimating: false,
      }),
    }),
    {
      name: "orders-ui-store",
      storage: createJSONStorage(debouncedLocalStorage),
      // Only persist view preferences — everything else is transient
      partialize: (state) => ({
        viewMode: state.viewMode,
        compactView: state.compactView,
        compactGrid: state.compactGrid,
        actionDock: state.actionDock,
        primeTrackOnCards: state.primeTrackOnCards,
        showDangerPanel: state.showDangerPanel,
        showSearchBar: state.showSearchBar,
        analyticsLevel: state.analyticsLevel,
        toolbarCollapsed: state.toolbarCollapsed,
        soundEnabled: state.soundEnabled,
        tableDensity: state.tableDensity,
        activeDateRange: state.activeDateRange,
        notificationsEnabled: state.notificationsEnabled,
        // A reload keeps the «معالجة» / «راجع» list open, like the status filter beside it.
        primeQueue: state.primeQueue,
      }),
    }
  )
);
