import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { DiscountRule } from "@/lib/orders/discount-rule";
import type { Order } from "@/types/order";
import { OrderWindowDiscount } from "./order-window-discount";
import { OrderWindowPayment } from "./order-window-payment";
import { OrderWindowSource } from "./order-window-source";

afterEach(cleanup);

function show(ui: ReactElement) {
    localStorage.setItem("schneiders_language", "ar");
    return render(<LanguageProvider>{ui}</LanguageProvider>);
}

function discount(rule: DiscountRule, amount: number, subtotal = 60750, delivery = 0) {
    const onRule = vi.fn();
    show(<OrderWindowDiscount subtotal={subtotal} delivery={delivery} discount={amount} rule={rule} onRule={onRule} />);
    return onRule;
}

describe("OrderWindowDiscount", () => {
    it("gives a round amount in one press", () => {
        const onRule = discount({ kind: "amount", amount: 0 }, 0);
        expect(screen.getByRole("button", { name: "بلا خصم" }).getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(screen.getByRole("button", { name: "2,000" }));
        expect(onRule).toHaveBeenCalledWith({ kind: "amount", amount: 2000 });
    });

    it("offers to round the total, naming the total it gives", () => {
        const onRule = discount({ kind: "amount", amount: 0 }, 0);
        fireEvent.click(screen.getByRole("button", { name: /قرّبه لـ 60,000/ }));
        expect(onRule).toHaveBeenCalledWith({ kind: "round" });
    });

    it("counts delivery into the total it rounds", () => {
        discount({ kind: "amount", amount: 0 }, 0, 36750, 5000);
        expect(screen.getByRole("button", { name: /قرّبه لـ 41,000/ })).toBeTruthy();
    });

    it("does not offer rounding when the total is already round", () => {
        discount({ kind: "amount", amount: 0 }, 0, 60000);
        expect(screen.queryByRole("button", { name: /قرّبه/ })).toBeNull();
    });

    it("cannot give more than the products cost", () => {
        discount({ kind: "amount", amount: 0 }, 0, 3000);
        expect((screen.getByRole("button", { name: "5,000" }) as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByRole("button", { name: "2,000" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("says what the discount is, and that a rounded one follows the products", () => {
        discount({ kind: "round" }, 750);
        const result = document.querySelector("[data-discount-result]")?.textContent ?? "";
        expect(result).toContain("750");
        expect(result).toContain("1.2% من مجموع المنتجات");
        expect(result).toContain("يتغيّر وحده إذا غيّرت المنتجات");
    });

    it("does not say a fixed amount follows the products", () => {
        discount({ kind: "amount", amount: 1000 }, 1000);
        expect(document.querySelector("[data-discount-result]")?.textContent).not.toContain("يتغيّر وحده");
    });

    it("opens the box on an amount the chips do not have", () => {
        discount({ kind: "amount", amount: 3500 }, 3500);
        expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe("3500");
        expect(screen.getByRole("button", { name: "مبلغ ثاني" }).getAttribute("aria-pressed")).toBe("true");
    });

    it("takes a percent typed in the box", () => {
        const onRule = discount({ kind: "amount", amount: 0 }, 0);
        fireEvent.click(screen.getByRole("button", { name: "مبلغ ثاني" }));
        fireEvent.click(screen.getByRole("button", { name: "خصم %" }));
        fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "10" } });
        expect(onRule).toHaveBeenLastCalledWith({ kind: "percent", percent: 10 });
    });

    it("reads a percent back as typed, and says it was rounded and follows the products", () => {
        discount({ kind: "percent", percent: 10 }, 6000);
        const result = screen.getByText(/من مجموع المنتجات/).textContent ?? "";
        expect(result).toContain("10% من مجموع المنتجات، مقرّب لأقرب 250");
        expect(result).toContain("يتغيّر وحده إذا غيّرت المنتجات");
    });

    it("turns a final price into the amount that gives it, delivery included", () => {
        const onRule = discount({ kind: "amount", amount: 0 }, 0, 60750, 5000);
        fireEvent.click(screen.getByRole("button", { name: "مبلغ ثاني" }));
        fireEvent.click(screen.getByRole("button", { name: "السعر النهائي" }));
        fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "60000" } });
        expect(onRule).toHaveBeenLastCalledWith({ kind: "amount", amount: 5750 });
    });

    it("clears the discount when the box is emptied", () => {
        const onRule = discount({ kind: "amount", amount: 3500 }, 3500);
        fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "" } });
        expect(onRule).toHaveBeenLastCalledWith({ kind: "amount", amount: 0 });
    });
});

describe("OrderWindowPayment", () => {
    function payment(status: Order["payment_status"], codAmount = 60000) {
        const onStatus = vi.fn();
        show(<OrderWindowPayment status={status} codAmount={codAmount} isGift={false} onStatus={onStatus} onGift={vi.fn()} />);
        const [cod, prepaid] = screen.getAllByRole("radio");
        return { onStatus, cod, prepaid };
    }

    it("shows what the courier collects on delivery", () => {
        const { cod } = payment("cod");
        expect(cod.getAttribute("aria-checked")).toBe("true");
        expect(within(cod).getByText(/المندوب يستلم/).textContent).toContain("60,000");
    });

    it("reads an old pending or partial order as paid on delivery, and leaves it as stored", () => {
        for (const status of ["pending", "partial"] as const) {
            const { onStatus, cod, prepaid } = payment(status);
            expect(cod.getAttribute("aria-checked")).toBe("true");
            expect(prepaid.getAttribute("aria-checked")).toBe("false");
            fireEvent.click(cod);
            expect(onStatus).not.toHaveBeenCalled();
            cleanup();
        }
    });

    it("switches to paid in advance, and back", () => {
        const first = payment("pending");
        fireEvent.click(first.prepaid);
        expect(first.onStatus).toHaveBeenCalledWith("prepaid");
        cleanup();

        const second = payment("prepaid");
        expect(second.prepaid.getAttribute("aria-checked")).toBe("true");
        fireEvent.click(second.cod);
        expect(second.onStatus).toHaveBeenCalledWith("cod");
    });

    it("reads a fully paid order as paid in advance", () => {
        expect(payment("paid").prepaid.getAttribute("aria-checked")).toBe("true");
    });
});

describe("OrderWindowSource", () => {
    const order = (over: Partial<Order>) => ({ id: "o1", order_id: "4261207014", status: "confirmed", items: [], ...over }) as Order;

    it("reads the ad as a path: network, placement, how it arrived, then campaign and ad", () => {
        show(<OrderWindowSource order={order({ source: "storefront", ad_channel: "instagram", attribution: { channel: "instagram", medium: "Instagram_Reels", campaign: "Fusion", content: "Multi ads" } })} />);
        const block = screen.getByTestId("order-source");
        const lines = [...block.querySelectorAll(":scope > div > bdi")].map((line) => [...line.querySelectorAll(":scope > span")].map((step) => step.textContent));
        expect(lines).toEqual([["Instagram", "Reels", "المتجر"], ["Fusion", "Multi ads"]]);
        // Arrows between the steps, none before the first.
        expect(block.querySelectorAll("svg.lucide-arrow-left")).toHaveLength(3);
        // Each name is isolated, so a mixed Arabic and English name cannot reorder the line.
        expect(screen.getByText("Fusion").tagName).toBe("BDI");
    });

    it("falls back to the channel column on a row from before ad details were kept", () => {
        show(<OrderWindowSource order={order({ source: "lightfunnels", ad_channel: "tiktok" })} />);
        expect(screen.getByTestId("order-source").textContent).toBe("TikTok");
    });

    it("names the source when there was no ad", () => {
        show(<OrderWindowSource order={order({ source: "whatsapp" })} />);
        const block = screen.getByTestId("order-source");
        expect(block.textContent).toContain("واتساب");
        expect(block.textContent).not.toContain("إعلان");
        expect(block.getAttribute("data-order-source")).toBe("whatsapp");
    });

    it("says when Claude entered the order", () => {
        show(<OrderWindowSource order={order({ source: "whatsapp", created_via: "claude" })} />);
        expect(screen.getByTestId("order-source").textContent).toContain("دخّله Claude");
    });
});
