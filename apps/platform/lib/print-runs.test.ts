import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());

import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";
import { labelRunName, recordPrintRun, runKind, runTitle } from "./print-runs";

const ar: Record<string, string> = {
    "printing.runKindPrime": "ملف برايم",
    "printing.runKindWaseet": "ملف الوسيط",
};
const t = (key: string) => ar[key] ?? key;
const NOW = new Date("2026-11-16T12:00:00+03:00");

describe("print run titles", () => {
    it("shows a Prime hand-off in the merchant's language, keeping its date", () => {
        expect(runTitle({ name: "Prime Export 16/11/2026" }, t, "ar", NOW)).toBe("ملف برايم 16 تشرين الثاني");
    });

    it("shows an Al-Waseet hand-off in the merchant's language", () => {
        expect(runTitle({ name: "Al-Waseet Export 16/11/2026" }, t, "ar", NOW)).toBe("ملف الوسيط 16 تشرين الثاني");
    });

    it("writes a label run's date as every other date reads, keeping its time", () => {
        expect(runTitle({ name: "16/11/2026 04:30" }, t, "ar", NOW)).toBe("16 تشرين الثاني 04:30");
        expect(runTitle({ name: "3/1/2025" }, t, "en", NOW)).toBe("Jan 3, 2025");
        expect(runTitle({ name: "Run for Basra" }, t, "ar", NOW)).toBe("Run for Basra");
    });

    it("keeps reading the kind from the stored English name", () => {
        expect(runKind({ name: "Prime Export 16/11/2026" })).toBe("prime");
        expect(runKind({ name: "Al-Waseet Export 16/11/2026" })).toBe("waseet");
        expect(runKind({ name: "16/11/2026 04:30" })).toBe("labels");
    });
});

describe("recording a run", () => {
    beforeEach(() => resetRecording());

    it("names a label run by its day and minute, so its title reads back as a date", () => {
        const name = labelRunName(new Date(2026, 11, 25, 14, 5));
        expect(name).toBe("25/12/2026 14:05");
        expect(runTitle({ name }, t, "ar", NOW)).toBe("25 كانون الأول 14:05");
    });

    it("saves labels as the desk's own run, and a courier file under its template", async () => {
        respond(() => ({ data: "batch-1", error: null }));
        expect(await recordPrintRun(["o1"], "25/12/2026 14:05")).toEqual({ success: true, batchId: "batch-1" });
        await recordPrintRun(["o1", "o2"], "Prime Export 25/12/2026", "prime");
        expect(queriesOn("record_print_run").map((q) => q.rpcArgs)).toEqual([
            { p_order_ids: ["o1"], p_print_type: "label", p_label_size: "80x120", p_batch_name: "25/12/2026 14:05", p_invoice_template: "dispatch" },
            { p_order_ids: ["o1", "o2"], p_print_type: "label", p_label_size: "80x120", p_batch_name: "Prime Export 25/12/2026", p_invoice_template: "prime" },
        ]);
    });

    it("says why a run was not saved", async () => {
        respond(() => ({ data: null, error: { message: "timeout" } }));
        expect(await recordPrintRun(["o1"], "x")).toEqual({ success: false, error: "timeout" });
        respond(() => ({ data: null, error: null }));
        expect(await recordPrintRun(["o1"], "x")).toEqual({ success: false, error: "Print run was not recorded" });
    });
});
