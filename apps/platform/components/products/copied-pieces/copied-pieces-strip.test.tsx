// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { CopiedPiece } from "@/hooks/use-piece-check";
import type { Product } from "@/lib/supabase";
import { CopiedPiecesStrip } from "./copied-pieces-strip";

const useCopiedPieces = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-piece-check", () => ({ useCopiedPieces }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, vars?: Record<string, unknown>) => (vars ? `${k} ${Object.values(vars).join(" | ")}` : k) }),
    useTextDir: () => "ltr",
}));

const product = (id: string, check_by: string | null) => ({ id, name: `product ${id}`, check_by }) as Product;
const piece = (serial: string): CopiedPiece => ({
    serial, product_id: "a", order_id: "o1", order_number: "4261224001", sold_at: "2026-12-01T10:00:00Z", times: 40, phones: 31, last_at: "2026-12-24T10:00:00Z",
});

afterEach(cleanup);

describe("CopiedPiecesStrip", () => {
    it("shows nothing, and asks nothing, for a shop without the check", () => {
        useCopiedPieces.mockReturnValue([]);
        const { container } = render(<CopiedPiecesStrip products={[product("a", null)]} />);
        expect(container.innerHTML).toBe("");
        expect(useCopiedPieces).toHaveBeenLastCalledWith(false);
    });

    it("names the product of one copied code, and opens its order", async () => {
        useCopiedPieces.mockReturnValue([piece("K7M2QX94TB")]);
        render(<CopiedPiecesStrip products={[product("a", "sticker")]} />);
        expect(useCopiedPieces).toHaveBeenLastCalledWith(true);
        expect(screen.getByText("pieceCheck.copied.stripOne product a | pieceCheck.times 40 | pieceCheck.phones 31")).toBeTruthy();
        fireEvent.click(screen.getByTestId("copied-pieces-open"));
        expect(await screen.findByText("K7M2QX94TB")).toBeTruthy();
        expect(screen.getByRole("link", { name: "4261224001" }).getAttribute("href")).toBe("/orders?order=o1");
    });
});
