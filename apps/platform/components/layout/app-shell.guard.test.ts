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

describe("app shell", () => {
    it.each(SHELL_FILES)("%s imports no on-demand part", (file) => {
        expect(readFileSync(path.join(root, file), "utf8").match(ON_DEMAND)?.[0]).toBeUndefined();
    });
});
