"use client";

import { motion, AnimatePresence } from "framer-motion";
import { CustomerCard } from "@/components/customers/customer-card";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";

interface CustomerGridProps {
    customers: PaginatedCustomer[];
    onCustomerClick: (phone: string) => void;
    selectedPhones?: Set<string>;
    onToggleSelect?: (phone: string) => void;
}

// Cards that join or leave the page fade; the first ones are simply there.
const itemVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1 },
    exit: { opacity: 0 },
};

export function CustomerGrid({ customers, onCustomerClick, selectedPhones, onToggleSelect }: CustomerGridProps) {
    // Once something is selected, a tap selects instead of opening, so the
    // selection can be built on a phone without hunting for the checkbox.
    const selecting = !!onToggleSelect && (selectedPhones?.size ?? 0) > 0;
    return (
        <div
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
            <AnimatePresence mode="popLayout" initial={false}>
                {customers.map((customer) => (
                    <motion.div
                        key={customer.phone}
                        variants={itemVariants}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        layout
                    >
                        <CustomerCard
                            customer={customer}
                            onClick={() => (selecting ? onToggleSelect?.(customer.phone) : onCustomerClick(customer.phone))}
                            isSelected={selectedPhones?.has(customer.phone)}
                            onToggleSelect={onToggleSelect ? () => onToggleSelect(customer.phone) : undefined}
                        />
                    </motion.div>
                ))}
            </AnimatePresence>
        </div>
    );
}
