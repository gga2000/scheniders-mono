// On a phone the customers open as a short list and one page each
// (components/mobile/customers). The computer's pages, with their exports,
// campaigns and charts, are one tap away there.

/** Opens the computer's customers page on a phone. */
export const FULL_CUSTOMERS_HREF = "/customers?full=1";

/** The computer's page of one customer, on a phone. */
export const fullCustomerHref = (phone: string) => `/customers/${encodeURIComponent(phone)}?full=1`;

export function opensFullCustomers(query: { get: (key: string) => string | null }): boolean {
    return query.get("full") === "1";
}
