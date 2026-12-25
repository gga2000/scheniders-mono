// @vitest-environment jsdom
import { createRef } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { LabelsFile } from "@/hooks/use-dispatch-run";
import type { Order } from "@/lib/supabase";
import { LabelPrinter } from "./label-printer";
import type { PrinterEnd } from "./printer-scene";

const order = (id: string, city: string, over: Partial<Order> = {}): Order =>
    ({ id, order_id: `42612251${id}`, customer_name: `زبون ${id}`, phone: "07700000002", city, address_details: "الكرادة", items: [], price: 1000, status: "confirmed", ...over }) as Order;
const run = [order("01", "بغداد"), order("02", "البصرة"), order("03", "نينوى")];

beforeEach(() => {
    vi.useFakeTimers();
    // An animation that ends when its time is up; one without an end never does.
    Element.prototype.animate = (_, options) => {
        const { duration = 0, delay = 0, iterations = 1 } = typeof options === "object" ? options : {};
        const animation: { onfinish: (() => void) | null; cancel: () => void } = { onfinish: null, cancel: () => clearTimeout(timer) };
        const timer = iterations === Infinity ? undefined : setTimeout(() => animation.onfinish?.(), Number(duration) + delay);
        return animation as unknown as Animation;
    };
});
afterEach(() => {
    cleanup();
    Reflect.deleteProperty(Element.prototype, "animate");
    vi.useRealTimers();
});

/** In steps: what a timer changes is on the page only after each `act`. */
const pass = async (ms: number) => {
    for (let left = ms; left >= 0; left -= 50) await act(() => vi.advanceTimersByTimeAsync(Math.min(left, 50)));
};

function print(orders: Order[] | null, packed = false) {
    const ref = createRef<PrinterEnd>();
    const draw = (file: LabelsFile | null) => <LabelPrinter ref={ref} printing file={file} packed={packed} progress={null} from={{ current: null }} />;
    const { rerender } = render(draw(orders && { orders, here: false }), { wrapper: LanguageProvider });
    const ended = vi.fn();
    return {
        ended,
        end: () => void ref.current?.end().then(ended),
        fileIsHere: () => rerender(draw(orders && { orders, here: true })),
        /** The big number: labels that are down. */
        down: () => screen.getByText("ملصقات الشحن").closest("p")?.nextElementSibling?.textContent,
    };
}

describe("the labels rolling out over the ship window", () => {
    it("counts each label once it is down, and holds the last one until the real file is here", async () => {
        const printer = print(run);
        expect(printer.down()).toBe("0");
        await pass(20_000);
        expect(printer.down()).toBe("2");
        expect(screen.getByText("نينوى")).toBeTruthy();
        expect(screen.queryByText("جاهزة للتغليف")).toBeNull();

        printer.fileIsHere();
        await pass(1000);
        expect(printer.down()).toBe("3");
        expect(screen.getByText("جاهزة للتغليف")).toBeTruthy();
    });

    it("does not call parcels ready to pack that were packed before their labels", async () => {
        const printer = print([order("01", "بغداد")], true);
        printer.fileIsHere();
        await pass(2000);
        expect(screen.getByText("جاهزة للصق")).toBeTruthy();
    });

    it("lets the window go only once the last label is down and that could be read", async () => {
        const printer = print(run);
        await pass(20_000);
        printer.fileIsHere();
        printer.end();
        await pass(700);
        expect(printer.ended).not.toHaveBeenCalled();
        await pass(1000);
        expect(printer.ended).toHaveBeenCalledTimes(1);
    });

    it("never keeps the window long, whatever happens to the drawing", async () => {
        const printer = print(Array.from({ length: 40 }, (_, at) => order(String(at + 10), "بغداد")));
        Element.prototype.animate = () => ({ onfinish: null, cancel: () => undefined }) as unknown as Animation;
        printer.end();
        await pass(3500);
        expect(printer.ended).toHaveBeenCalledTimes(1);
    });

    it("has nothing to wait for when no order was left to print", async () => {
        const printer = print(null);
        printer.end();
        await pass(0);
        expect(printer.ended).toHaveBeenCalledTimes(1);
    });

    it("prints one label for each box of an order, and says which box it is", async () => {
        const printer = print([order("01", "بغداد", { parcel_count: 3 })]);
        printer.fileIsHere();
        await pass(5000);
        expect(printer.down()).toBe("3");
        expect(screen.getByText("3 من 3")).toBeTruthy();
    });
});
