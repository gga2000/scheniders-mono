// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@tanstack/react-query", async (orig) => ({
    ...(await orig<typeof import("@tanstack/react-query")>()),
    useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: null }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [] }) }));
vi.mock("@/hooks/use-customer-credit", () => ({ useCreditCard: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: null }) }));
vi.mock("@/hooks/use-adds-delivery", () => ({ useAddsDelivery: () => ({ known: true, adds: true, canChange: true, setAdds: vi.fn() }) }));
vi.mock("@/hooks/use-live-offers", () => ({ useLiveOffers: () => ({ live: undefined, isError: false }) }));
vi.mock("@/hooks/use-order-drafts", () => ({
    useOrderDrafts: () => ({ data: [] }),
    useOrderDraftActions: () => ({ save: async () => undefined, remove: async () => undefined }),
}));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ allowed: true })) }));
vi.mock("../order-customer-risk-panel", () => ({ OrderCustomerRiskPanel: () => null }));
vi.mock("../prime-district-field", () => ({ PrimeDistrictField: () => null }));
vi.mock("./prime-phone-hint", () => ({ PrimePhoneHint: () => null }));
vi.mock("@/components/voice/voice-mic-button", () => ({ VoiceMicButton: () => null }));

import { useCreateOrderModel } from "./use-create-order-model";
import { CreateOrderWindowCustomer } from "./create-order-window-customer";

function Window({ onRetryBlacklist }: { onRetryBlacklist?: () => void }) {
    const m = useCreateOrderModel({ open: true, onClose: () => {}, onCreate: async () => ({ success: true }), onRetryBlacklist });
    return <CreateOrderWindowCustomer m={m} />;
}

afterEach(cleanup);

describe("New order window, customer card", () => {
    it("stars the address, which the create button requires", () => {
        render(<Window />);
        const label = document.querySelector('label[for="create-order-address"]');
        expect(label?.textContent).toBe("orders.create.fullAddress*");
    });

    it("says when the blocked list could not be loaded, and nothing otherwise", () => {
        const retry = vi.fn();
        const { rerender } = render(<Window onRetryBlacklist={retry} />);
        expect(screen.getByText("orders.blacklist.loadFailed")).toBeTruthy();
        fireEvent.click(screen.getByText("orders.ui.tryAgain"));
        expect(retry).toHaveBeenCalledTimes(1);
        rerender(<Window />);
        expect(screen.queryByText("orders.blacklist.loadFailed")).toBeNull();
    });
});
