import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
    NOTIFICATION_SWITCHES,
    notificationSwitch,
    resolveSwitches,
    switchDefault,
} from "@/lib/notification-switches";
import { NOTIFICATION_KINDS } from "@/lib/notification-kinds";

const MIGRATION = readFileSync(
    path.resolve(__dirname, "../../../packages/supabase/migrations/20261207104500_push_round2_devices.sql"),
    "utf8",
);

describe("notification switches", () => {
    it("gives every bell kind a switch, delivery and other following changes", () => {
        for (const kind of NOTIFICATION_KINDS) {
            expect(NOTIFICATION_SWITCHES).toContain(notificationSwitch(kind));
        }
        expect(notificationSwitch("delivery")).toBe("changes");
        expect(notificationSwitch("other")).toBe("changes");
    });

    it("mirrors the SQL switch list and defaults", () => {
        expect(MIGRATION).toContain(
            "WHEN p_kind IN ('attention', 'new_orders', 'team', 'money') THEN p_kind ELSE 'changes' END",
        );
        expect(MIGRATION).toContain("SELECT NOT ((p_device = 'computer' AND p_switch = 'money')");
        expect(MIGRATION).toContain("OR (p_device = 'phone' AND p_switch = 'team'))");
        expect(switchDefault("money", "computer")).toBe(false);
        expect(switchDefault("team", "phone")).toBe(false);
        expect(switchDefault("money", "phone")).toBe(true);
        expect(switchDefault("attention", "computer")).toBe(true);
    });

    it("reads a stored row, keeping the phone default when the phone was never set", () => {
        const prefs = resolveSwitches([{ category: "team", push: false, phone: null }]);
        expect(prefs.team).toEqual({ computer: false, phone: false });
        expect(prefs.new_orders).toEqual({ computer: true, phone: true });
        const phoneOn = resolveSwitches([{ category: "team", push: true, phone: true }]);
        expect(phoneOn.team).toEqual({ computer: true, phone: true });
    });
});
