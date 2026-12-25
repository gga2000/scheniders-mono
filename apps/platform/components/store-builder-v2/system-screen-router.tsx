"use client";

// =====================================================================
// SystemScreenRouter (extracted from editor-shell, 4.1)
// =====================================================================
// Renders the full-screen settings screen (each brings its own ScreenHeader) that
// replaces the canvas when a tree "setting" is selected (brand kit,
// versions, experiments, shipping…). Pure routing — every screen keeps
// its own state; the shell owns which screen is open.
// =====================================================================

import type { PageId, TrackerChannels } from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { cn } from "@/lib/utils";
import { ScreenSaveStateProvider } from "./screen-save-state";
import type { BrandKit } from "@scheniders/shared";
import type { SettingsSectionId } from "./page-tree";
import { BrandKitEditor } from "./brand-kit-editor";
import { VersionHistoryScreen } from "./version-history-screen";
import { ScheduledChangesScreen } from "./scheduled-changes-screen";
import { SegmentsScreen } from "./segments-screen";
import { ExperimentsScreen } from "./experiments-screen";
import { RedirectsScreen } from "./redirects-screen";
import { ShippingScreen } from "./shipping-screen";
import { DiscountsScreen } from "./discounts-screen";
import { CartRecoveryScreen } from "./cart-recovery-screen";
import { BundlesScreen } from "./bundles-screen";
import { PixelsScreen } from "./pixels-screen";
import { LoyaltyScreen } from "./loyalty-screen";
import { OrderStatusScreen } from "./order-status-screen";
import { FreeGiftScreen } from "./free-gift-screen";
import { DeliveryTimesScreen } from "./delivery-times-screen";
import { KidsSizesScreen } from "./kids-sizes-screen";
import { BookingScreen } from "./booking-screen";
import { FindingScreen } from "./finding-screen";
import { SingleProductScreen } from "./single-product-screen";
import { TemplateUpdatesScreen } from "./template-updates-screen";
import { CustomPagesScreen } from "./custom-pages-screen";
import { NavBuilderScreen } from "./nav-builder-screen";
import { I18nScreen } from "./i18n-screen";
import { SettingPlanGate } from "./setting-plan-gate";
import { CUSTOMER_VIEW_PART, SettingCustomerView, type StorePreviewSource } from "./setting-customer-view";

/** Beside the customer's phone (from 1280px on) a screen takes what its widest
 *  form needs, a `max-w-3xl` between `p-5`; the phone's column has the rest. */
const COLUMN_BESIDE_PHONE = "xl:flex-[0_1_808px]";

export interface SystemScreenRouterProps {
    screen: SettingsSectionId;
    builder: UseStoreBuilderV2Return;
    tenantId: string;
    onClose: () => void;
    onBrandKitChange: (kit: BrandKit) => void;
    /** Custom-pages screen "edit sections" jump (also used by the tree). */
    onSelectCustomPage: (id: string) => void;
    /** I18n screen deep-jumps back into the canvas. */
    onI18nSelectPage: (page: PageId) => void;
    onI18nSelectSection: (page: PageId, sectionId: string) => void;
    /** The numbers the storefront's order tracker reaches the store on. */
    trackingChannels: Pick<TrackerChannels, "call" | "whatsapp">;
    /** The shop's preview, for "what the customer sees" beside a screen. */
    preview?: StorePreviewSource;
}

export function SystemScreenRouter({
    screen,
    builder,
    tenantId,
    onClose,
    onBrandKitChange,
    onSelectCustomPage,
    onI18nSelectPage,
    onI18nSelectSection,
    trackingChannels,
    preview,
}: SystemScreenRouterProps): React.ReactElement {
    const saveState = {
        failed: builder.save_state === "error",
        retry: () => {
            void builder.save_draft();
        },
    };
    const customerPart = CUSTOMER_VIEW_PART[screen];
    return (
        <ScreenSaveStateProvider value={saveState}>
            <SettingPlanGate setting={screen} config={builder.config} onClose={onClose}>
            {/* h-full: under a frozen plan's line the parent is a plain block. */}
            <div className="flex h-full min-h-0 w-full flex-1">
            <div className={cn("min-h-0 min-w-0 flex-1", customerPart && preview && COLUMN_BESIDE_PHONE)}>
            {screen === "brand_kit" ? (
                <BrandKitEditor
                    value={builder.config.brand_kit}
                    onChange={onBrandKitChange}
                    tenantId={tenantId}
                    onClose={onClose}
                />
            ) : screen === "versions" ? (
                <VersionHistoryScreen builder={builder} onClose={onClose} />
            ) : screen === "scheduled" ? (
                <ScheduledChangesScreen builder={builder} onClose={onClose} />
            ) : screen === "segments" ? (
                <SegmentsScreen builder={builder} onClose={onClose} />
            ) : screen === "experiments" ? (
                <ExperimentsScreen builder={builder} onClose={onClose} />
            ) : screen === "i18n" ? (
                <I18nScreen
                    config={builder.config}
                    onSelectPage={onI18nSelectPage}
                    onSelectSection={onI18nSelectSection}
                    onClose={onClose}
                />
            ) : screen === "shipping" ? (
                <ShippingScreen builder={builder} onClose={onClose} />
            ) : screen === "discounts" ? (
                <DiscountsScreen builder={builder} tenantId={tenantId} onClose={onClose} />
            ) : screen === "cart_recovery" ? (
                <CartRecoveryScreen builder={builder} onClose={onClose} />
            ) : screen === "bundles" ? (
                <BundlesScreen builder={builder} onClose={onClose} />
            ) : screen === "pixels" ? (
                <PixelsScreen builder={builder} tenantId={tenantId} onClose={onClose} />
            ) : screen === "loyalty" ? (
                <LoyaltyScreen builder={builder} onClose={onClose} />
            ) : screen === "order_status" ? (
                <OrderStatusScreen builder={builder} channels={trackingChannels} onClose={onClose} />
            ) : screen === "free_gift" ? (
                <FreeGiftScreen builder={builder} onClose={onClose} />
            ) : screen === "delivery_times" ? (
                <DeliveryTimesScreen builder={builder} onClose={onClose} />
            ) : screen === "kids_sizes" ? (
                <KidsSizesScreen builder={builder} onClose={onClose} />
            ) : screen === "booking" ? (
                <BookingScreen builder={builder} onClose={onClose} />
            ) : screen === "finding" ? (
                <FindingScreen builder={builder} onClose={onClose} />
            ) : screen === "single_product" ? (
                <SingleProductScreen builder={builder} onClose={onClose} />
            ) : screen === "template_updates" ? (
                <TemplateUpdatesScreen builder={builder} onClose={onClose} />
            ) : screen === "custom_pages" ? (
                <CustomPagesScreen
                    builder={builder}
                    onClose={onClose}
                    onEditSections={onSelectCustomPage}
                />
            ) : screen === "nav" ? (
                <NavBuilderScreen builder={builder} onClose={onClose} />
            ) : (
                // "redirects" — the only remaining member. "health" never
                // reaches here: handleSelectSetting routes it to the
                // inspector tab and the ?screen= whitelist excludes it.
                <RedirectsScreen builder={builder} onClose={onClose} />
            )}
            </div>
            {customerPart && preview ? (
                <SettingCustomerView key={customerPart} part={customerPart} builder={builder} source={preview} />
            ) : null}
            </div>
            </SettingPlanGate>
        </ScreenSaveStateProvider>
    );
}
