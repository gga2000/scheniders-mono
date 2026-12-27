import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReturnsCamera } from "./returns-camera";

const camera = vi.hoisted(() => ({ onScan: (() => {}) as (raw: string) => void, status: "active", errorType: null as string | null, retry: vi.fn() }));
vi.mock("@/hooks/use-continuous-scanner", () => ({
    useContinuousScanner: ({ onScan }: { onScan: (raw: string) => void }) => {
        camera.onScan = onScan;
        return { videoRef: { current: null }, status: camera.status, errorType: camera.errorType, retry: camera.retry, torchSupported: false, torchOn: false, toggleTorch: vi.fn() };
    },
}));

const sees = (raw: string) => act(() => camera.onScan(raw));

describe("ReturnsCamera", () => {
    beforeEach(() => { vi.useFakeTimers(); camera.status = "active"; camera.errorType = null; });
    afterEach(() => { cleanup(); vi.useRealTimers(); });

    it("reads one parcel once, however long its label stays before the camera", () => {
        const onScan = vi.fn();
        render(<ReturnsCamera fast={false} onFast={vi.fn()} onScan={onScan} onClose={vi.fn()} seen={null} says={null} />);
        for (let i = 0; i < 10; i++) { sees("ORDER:4261|PHONE:0770"); vi.advanceTimersByTime(1_000); }
        expect(onScan.mock.calls).toEqual([["4261"]]);
        sees("ORDER:4262|PHONE:0770");
        expect(onScan).toHaveBeenLastCalledWith("4262");
        vi.advanceTimersByTime(5_000);
        sees("ORDER:4262|PHONE:0770");
        expect(onScan).toHaveBeenCalledTimes(3);
    });

    it("does not open the parcel just closed again while its label is still there", () => {
        const onScan = vi.fn();
        render(<ReturnsCamera fast={false} onFast={vi.fn()} onScan={onScan} onClose={vi.fn()} seen="4261" says={null} />);
        for (let i = 0; i < 3; i++) { sees("ORDER:4261|PHONE:0770"); vi.advanceTimersByTime(1_000); }
        expect(onScan).not.toHaveBeenCalled();
        vi.advanceTimersByTime(5_000);
        sees("ORDER:4261|PHONE:0770");
        expect(onScan).toHaveBeenCalledWith("4261");
    });

    it("says what to do, then what it read, and closes", () => {
        const onClose = vi.fn();
        const { rerender } = render(<ReturnsCamera fast={false} onFast={vi.fn()} onScan={vi.fn()} onClose={onClose} seen={null} says={null} />);
        expect(screen.getByRole("status").textContent).toBe("phone.returns.point");
        rerender(<ReturnsCamera fast={false} onFast={vi.fn()} onScan={vi.fn()} onClose={onClose} seen={null} says="انقرى طلب 4261" />);
        expect(screen.getByRole("status").textContent).toBe("انقرى طلب 4261");
        fireEvent.click(screen.getAllByRole("button")[0]);
        expect(onClose).toHaveBeenCalled();
    });

    it("offers another try when the camera is refused", () => {
        camera.status = "error";
        camera.errorType = "permission-denied";
        render(<ReturnsCamera fast={false} onFast={vi.fn()} onScan={vi.fn()} onClose={vi.fn()} seen={null} says={null} />);
        fireEvent.click(screen.getByRole("alert").querySelector("button")!);
        expect(camera.retry).toHaveBeenCalled();
    });
});
