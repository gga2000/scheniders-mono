"use client";

import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CustomerCard } from "@/components/customers/customer-card";
import { useWindowRows } from "@/hooks/use-window-rows";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";

interface CustomerGridProps {
    customers: PaginatedCustomer[];
    onCustomerClick: (phone: string) => void;
    selectedPhones?: Set<string>;
    onToggleSelect?: (phone: string) => void;
}

const containerVariants = {
    hidden: {},
    visible: { transition: { staggerChildren: 0.03 } },
};

const itemVariants = {
    hidden: { opacity: 0, y: 16 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] } },
    exit: { opacity: 0, scale: 0.95, transition: { duration: 0.2 } },
};

const GRID = "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4";
/** `gap-4` between the cards. */
const GRID_GAP = 16;
const CARD_HEIGHT = 260;
/** The first page of customers (50) is always whole; «Load more» goes past it. */
const KEEP_ALL = 50;

/** How many cards the browser fits in a row, read from its own layout of `element`. */
function useGridColumns(element: HTMLElement | null): number {
    const [columns, setColumns] = useState(1);
    useEffect(() => {
        if (!element) return;
        const observer = new ResizeObserver(() => {
            setColumns(Math.max(1, getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length));
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, [element]);
    return columns;
}

export function CustomerGrid({ customers, onCustomerClick, selectedPhones, onToggleSelect }: CustomerGridProps) {
    // Once something is selected, a tap selects instead of opening, so the
    // selection can be built on a phone without hunting for the checkbox.
    const selecting = !!onToggleSelect && (selectedPhones?.size ?? 0) > 0;
    const [grid, setGrid] = useState<HTMLElement | null>(null);
    const columns = useGridColumns(grid);
    const { listRef, rowRef, ...rows } = useWindowRows({
        count: Math.ceil(customers.length / columns),
        estimate: CARD_HEIGHT,
        gap: GRID_GAP,
        keepAll: Math.ceil(KEEP_ALL / columns),
    });
    const gridRef = useCallback((element: HTMLElement | null) => {
        setGrid(element);
        listRef(element);
    }, [listRef]);
    const card = (customer: PaginatedCustomer) => (
        <CustomerCard
            customer={customer}
            onClick={() => (selecting ? onToggleSelect?.(customer.phone) : onCustomerClick(customer.phone))}
            isSelected={selectedPhones?.has(customer.phone)}
            onToggleSelect={onToggleSelect ? () => onToggleSelect(customer.phone) : undefined}
        />
    );

    // Cards that come and go with the scroll must not play the enter and exit
    // motion, so a long list is a plain grid.
    if (rows.windowed) {
        return (
            <div ref={gridRef} className={GRID}>
                {rows.before > 0 && <div aria-hidden="true" className="col-span-full" style={{ height: rows.before }} />}
                {customers.slice(rows.start * columns, rows.end * columns).map((customer, i) => (
                    // The first card of a row carries the row's height: grid items stretch to it.
                    <div key={customer.phone} ref={i % columns === 0 ? rowRef : undefined} data-index={rows.start + Math.floor(i / columns)}>
                        {card(customer)}
                    </div>
                ))}
                {rows.after > 0 && <div aria-hidden="true" className="col-span-full" style={{ height: rows.after }} />}
            </div>
        );
    }

    return (
        <motion.div
            ref={gridRef}
            className={GRID}
            variants={containerVariants}
            initial="hidden"
            animate="visible"
        >
            <AnimatePresence mode="popLayout">
                {customers.map((customer, index) => (
                    <motion.div
                        key={customer.phone}
                        variants={itemVariants}
                        exit="exit"
                        layout
                        style={{ animationDelay: `${Math.min(index * 0.03, 0.5)}s` }}
                    >
                        {card(customer)}
                    </motion.div>
                ))}
            </AnimatePresence>
        </motion.div>
    );
}
