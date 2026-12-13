/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { PlanAllowance } from "@/hooks/use-plan-allowance";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import type { CreateOrderModel } from "./use-create-order-model";

// Start reads 10 chat photos a month (plans phase 2, round 5): the photo
// button counts down from the 8th and, once they are used, opens the upgrade
// moment instead of the file picker.

const month = vi.hoisted(() => ({ reads: null as PlanAllowance | null }));
vi.mock("@/hooks/use-plan-allowance", async (orig) => ({
    ...(await orig<typeof import("@/hooks/use-plan-allowance")>()),
    usePlanAllowance: () => month.reads,
}));

// Uploading many orders at once is Team's (orders.bulk, round 7).
const plan = vi.hoisted(() => ({ bulk: true }));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: plan.bulk, needs: "growth", plan: plan.bulk ? "growth" : "starter" }),
}));

const { CreateOrderWindowFill } = await import("./create-order-window-fill");

const recorder = { supported: false, recording: false, seconds: 0, start: vi.fn(), stop: vi.fn(), cancel: vi.fn() };
const t = (key: string, params?: Record<string, string | number>) => (params ? `${key}:${JSON.stringify(params)}` : key);
const show = (uploadedImage: string | null = null) => {
    const m = {
        t,
        isAnalyzingImage: false,
        uploadedImage,
        handleImageUpload: vi.fn(),
        handleRemoveImage: vi.fn(),
        isAnalyzingVoice: false,
        voiceFilled: false,
        voiceRecorder: recorder,
        setShowBulkUpload: vi.fn(),
    } as unknown as CreateOrderModel;
    return render(<CreateOrderWindowFill m={m} />);
};

beforeEach(() => {
    month.reads = null;
    plan.bulk = true;
    useUpgradeStore.getState().hide();
});
afterEach(() => cleanup());

describe("CreateOrderWindowFill photo reads", () => {
    it("Team and the trial have no count: the plain photo button", () => {
        show();
        expect(screen.getByText("orders.create.win.image").closest("label")?.getAttribute("title")).toBe("orders.create.uploadChatHint");
        expect(screen.queryByTestId("photo-reads-left")).toBeNull();
        expect(screen.queryByTestId("photo-reads-used")).toBeNull();
    });

    it("Start under 80% of the month shows no count yet", () => {
        month.reads = { used: 7, limit: 10 };
        show();
        expect(screen.queryByTestId("photo-reads-left")).toBeNull();
    });

    it("from the 8th read the button counts what is left", () => {
        month.reads = { used: 8, limit: 10 };
        show();
        expect(screen.getByTestId("photo-reads-left").textContent).toBe("2");
        expect(screen.getByText("orders.create.win.image").closest("label")?.getAttribute("title")).toBe(
            'gate.orders.screenshots.left:{"count":2,"limit":10}',
        );
    });

    it("used up: the button opens the upgrade moment, not the file picker", () => {
        month.reads = { used: 10, limit: 10 };
        show();
        const locked = screen.getByTestId("photo-reads-used");
        expect(locked.tagName).toBe("BUTTON");
        expect(locked.getAttribute("title")).toBe('gate.orders.screenshots.usedUp:{"limit":10}');
        fireEvent.click(locked);
        expect(useUpgradeStore.getState().feature).toBe("orders.screenshots");
    });

    it("a photo already read stays shown even when it was the last one", () => {
        month.reads = { used: 10, limit: 10 };
        show("blob:chat-photo");
        expect(screen.queryByTestId("photo-reads-used")).toBeNull();
        expect(screen.getByText("orders.create.win.imageDone")).toBeTruthy();
    });
});

describe("CreateOrderWindowFill bulk upload", () => {
    it("Team opens the bulk upload, with no lock", () => {
        const { container } = show();
        fireEvent.click(screen.getByTestId("bulk-upload-open"));
        expect(container.querySelector("[data-testid='plan-tab-lock-orders.bulk']")).toBeNull();
        expect(useUpgradeStore.getState().feature).toBeNull();
    });

    it("Start: the button carries the lock and opens Team's panel instead", () => {
        plan.bulk = false;
        show();
        expect(screen.getByTestId("plan-tab-lock-orders.bulk")).toBeTruthy();
        fireEvent.click(screen.getByTestId("bulk-upload-open"));
        expect(useUpgradeStore.getState().feature).toBe("orders.bulk");
    });
});
