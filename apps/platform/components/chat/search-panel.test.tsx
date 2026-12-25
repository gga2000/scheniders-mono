// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const search = vi.hoisted(() => ({ state: {} as Record<string, unknown>, refetch: vi.fn() }));
vi.mock("@/hooks/chat/use-message-search", () => ({ useMessageSearch: () => ({ ...search.state, refetch: search.refetch }) }));
vi.mock("@/hooks/chat/use-tenant-members", () => ({ useTenantMembers: () => ({ data: [] }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("@/components/providers/language-provider", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));

import { SearchPanel } from "./search-panel";

function searchFor(text: string) {
    render(<SearchPanel onClose={() => undefined} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: text } });
}

describe("SearchPanel", () => {
    afterEach(cleanup);
    beforeEach(() => search.refetch.mockReset());

    it("says the search did not answer, with a retry, instead of «no results»", () => {
        search.state = { data: undefined, isFetching: false, isError: true };
        searchFor("envoy");
        expect(screen.getByRole("alert")).toBeTruthy();
        expect(screen.queryByText("chat.searchNoResults")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "orders.ui.tryAgain" }));
        expect(search.refetch).toHaveBeenCalledTimes(1);
    });

    it("says «no results» only when the search answered", () => {
        search.state = { data: [], isFetching: false, isError: false };
        searchFor("envoy");
        expect(screen.getByText("chat.searchNoResults")).toBeTruthy();
        expect(screen.queryByRole("alert")).toBeNull();
    });
});
