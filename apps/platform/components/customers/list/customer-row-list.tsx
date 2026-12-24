"use client";

import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { useWindowRows } from "@/hooks/use-window-rows";
import { CustomerRowCard } from "@/components/customers/row-card/customer-row-card";

interface CustomerRowListProps {
    customers: PaginatedCustomer[];
    onCustomerClick: (phone: string) => void;
    onNewOrder: (phone: string) => void;
    selectedPhones: Set<string>;
    onToggleSelect: (phone: string) => void;
}

const CARD_HEIGHT = 150;
/** `gap-3` between the cards. */
const CARD_GAP = 12;
/** The first page of customers (50) is always whole; «Load more» goes past it. */
const KEEP_ALL = 50;

/**
 * The «كروت» view: one wide Orders-style card per customer, stacked like the
 * Orders page. Once something is selected a click selects instead of opening,
 * as in the grid.
 */
export function CustomerRowList({ customers, onCustomerClick, onNewOrder, selectedPhones, onToggleSelect }: CustomerRowListProps) {
    const selecting = selectedPhones.size > 0;
    const { listRef, rowRef, ...rows } = useWindowRows({ count: customers.length, estimate: CARD_HEIGHT, gap: CARD_GAP, keepAll: KEEP_ALL });
    return (
        <div ref={listRef} data-customer-row-list="" className="flex flex-col gap-3">
            {rows.before > 0 && <div aria-hidden="true" className="shrink-0" style={{ height: rows.before }} />}
            {customers.slice(rows.start, rows.end).map((customer, i) => (
                <div key={customer.phone} ref={rowRef} data-index={rows.start + i}>
                    <CustomerRowCard
                        customer={customer}
                        onOpen={() => (selecting ? onToggleSelect(customer.phone) : onCustomerClick(customer.phone))}
                        onNewOrder={() => onNewOrder(customer.phone)}
                        isSelected={selectedPhones.has(customer.phone)}
                        onToggleSelect={() => onToggleSelect(customer.phone)}
                    />
                </div>
            ))}
            {rows.after > 0 && <div aria-hidden="true" className="shrink-0" style={{ height: rows.after }} />}
        </div>
    );
}
