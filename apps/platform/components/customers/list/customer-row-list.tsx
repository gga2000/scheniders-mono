"use client";

import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { CustomerRowCard } from "@/components/customers/row-card/customer-row-card";

interface CustomerRowListProps {
    customers: PaginatedCustomer[];
    onCustomerClick: (phone: string) => void;
    onNewOrder: (phone: string) => void;
    selectedPhones: Set<string>;
    onToggleSelect: (phone: string) => void;
}

/**
 * The «كروت» view: one wide Orders-style card per customer, stacked like the
 * Orders page. Once something is selected a click selects instead of opening,
 * as in the grid.
 */
export function CustomerRowList({ customers, onCustomerClick, onNewOrder, selectedPhones, onToggleSelect }: CustomerRowListProps) {
    const selecting = selectedPhones.size > 0;
    return (
        <div data-customer-row-list="" className="flex flex-col gap-3">
            {customers.map((customer) => (
                <CustomerRowCard
                    key={customer.phone}
                    customer={customer}
                    onOpen={() => (selecting ? onToggleSelect(customer.phone) : onCustomerClick(customer.phone))}
                    onNewOrder={() => onNewOrder(customer.phone)}
                    isSelected={selectedPhones.has(customer.phone)}
                    onToggleSelect={() => onToggleSelect(customer.phone)}
                />
            ))}
        </div>
    );
}
