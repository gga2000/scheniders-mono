import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/*
 * These parts once shipped with every page, the login page included, although
 * most visits never open them. The always-mounted shell loads them through
 * LazyPart; one static import anywhere here puts them back on every page.
 */
const root = path.resolve(__dirname, "../..");
const SHELL_FILES = [
    "app/layout.tsx",
    "components/chat/chat-runtime.tsx",
    "components/chat/chat-trigger.tsx",
    "components/support/support-host.tsx",
    "components/support/support-trigger.tsx",
    "components/plans/upgrade-panel-host.tsx",
    "components/merchant-guide/merchant-guide-host.tsx",
    "components/merchant-guide/merchant-guide.tsx",
    "components/layout/dashboard-layout.tsx",
    "components/layout/notifications-dropdown.tsx",
];
const ON_DEMAND = /^import (?!type)[^;]*from "[^"]*\/(chat-sheet|support-sheet|upgrade-panel|merchant-guide|guide-intro|guide-debug-panel|notification-settings-dialog)";/m;

/** Parts of single pages that load the same way: what they import must not come back statically. */
const ON_DEMAND_PER_PAGE: [string, RegExp][] = [
    // On nearly every page through PlanGate: the locked card and the cap card take their button from upgrade-actions.
    ["components/plans/plan-locked-card.tsx", /from "\.\/upgrade-panel"/],
    ["components/plans/product-cap-card.tsx", /from "\.\/upgrade-panel"/],
    ["app/orders/page.tsx", /stock-today-dialog"/],
    ["components/mobile/orders/MobileOrdersPage.tsx", /stock-today-dialog"/],
    ["components/orders/page/orders-page-list.tsx", /first-run\/previews"/],
    ["components/orders/auto-send/auto-send-toolbar-button.tsx", /from "\.\/auto-send-panel"/],
    ["components/orders/shield/order-shield.tsx", /from "\.\/shield-review-dialog"/],
    ["app/customers/page.tsx", /first-run\/previews"/],
    ["app/products/page.tsx", /first-run\/previews"/],
    ["app/finances/page.tsx", /first-run\/previews"/],
    ["components/products/editor/product-store-parts.tsx", /from "\.\/rich-text-editor"/],
    ["components/store-builder-v2/editor-shell.tsx", /from "\.\/system-screen-router"/],
    // The store editor's pickers list the shop's details through it; business-types brings the starting words of whole trades.
    ["hooks/use-product-attributes-query.ts", /from "@\/lib\/business-types"/],
    ["lib/vault-utils.ts", /^import \* as \w+ from "xlsx"/m],
    ["hooks/use-data-importer.ts", /^import \* as \w+ from ['"]xlsx/m],
    ["components/admin/data-import/export-step.tsx", /^import \* as \w+ from ['"]xlsx/m],
];

describe("app shell", () => {
    it.each(SHELL_FILES)("%s imports no on-demand part", (file) => {
        expect(readFileSync(path.join(root, file), "utf8").match(ON_DEMAND)?.[0]).toBeUndefined();
    });

    it.each(ON_DEMAND_PER_PAGE)("%s keeps its heavy part on demand", (file, part) => {
        expect(readFileSync(path.join(root, file), "utf8")).not.toMatch(part);
    });
});
