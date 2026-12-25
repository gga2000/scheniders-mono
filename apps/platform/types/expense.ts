// =============================================
// EXPENSE / FINANCE DOMAIN TYPES
// =============================================

export const EXPENSE_CATEGORIES = [
    'product_cost',
    'packaging',
    'sample_vial',
    'sample_perfume',
    'thank_you_cards',
    'sweets',
    'marketing',
    'shipping',
    'other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense {
    id: string;
    created_at: string;
    updated_at?: string;
    expense_date: string;
    category: ExpenseCategory;
    description?: string;
    amount: number;
    order_id?: string;
    notes?: string;
    is_recurring: boolean;
    recurring_period?: string;
    /** Who wrote the row: null/absent = typed by hand, otherwise an integration (e.g. 'meta_ads') or a creator's payment. */
    source?: string | null;
}

/** The expense record_partner_payment books with each payment to a creator. */
export const PARTNER_PAYMENT_SOURCE = "offer_partner";

/** A row Fermi posts and keeps in step with where it came from; the merchant cannot edit or delete it. */
export function isAutoExpense(expense: Pick<Expense, "source">): boolean {
    return expense.source != null && expense.source !== "";
}

/** The text key that says who wrote an automatic row. */
export function autoExpenseTipKey(expense: Pick<Expense, "source">): string {
    if (expense.source === "till") return "fin.exp.auto.till";
    if (expense.source === PARTNER_PAYMENT_SOURCE) return "finances.expense.list.partnerTip";
    return "finances.expense.list.autoTip";
}

// Category colors for charts
export const expenseCategoryColors: Record<ExpenseCategory, string> = {
    product_cost: '#f59e0b',
    packaging: '#8b5cf6',
    sample_vial: '#06b6d4',
    sample_perfume: '#ec4899',
    thank_you_cards: '#10b981',
    sweets: '#f97316',
    marketing: '#3b82f6',
    shipping: '#84cc16',
    other: '#6b7280',
};

export interface OrderCostBreakdown {
    orderId: string;
    orderNumber?: number;
    customerName: string;
    orderDate: string;
    revenue: number;
    productCost: number;
    deliveryCost: number;
    packagingCost: number;
    vialCost: number;
    samplePerfumeCost: number;
    sweetsCost: number;
    totalCost: number;
    grossProfit: number;
    profitMargin: number;
    itemCount: number;
    uniqueProductCount: number;
}

export interface ProfitSummary {
    totalRevenue: number;
    totalProductCost: number;
    totalDeliveryCost: number;
    totalPackagingCost: number;
    totalVialCost: number;
    totalSamplePerfumeCost: number;
    totalSweetsCost: number;
    /** Cost of Goods Sold — product cost + sample perfume (the actual goods delivered). */
    totalCOGS: number;
    /** Operational costs excluding COGS — delivery, packaging, vial, sweets. */
    totalOperationalCost: number;
    marketingCost: number;
    totalCost: number;
    /** Revenue − COGS. Standard accounting gross profit. */
    grossProfit: number;
    /** Gross profit − operational (non-COGS) costs. */
    operatingProfit: number;
    /** Operating profit − marketing. Fully-loaded net profit. */
    netProfit: number;
    grossProfitMargin: number;
    operatingProfitMargin: number;
    netProfitMargin: number;
    orderCount: number;
    deliveredCount: number;
    completedCount: number;
    avgProfitPerOrder: number;
}

export interface CustomerAnalytics {
    totalCustomers: number;
    singleOrderCustomers: number;
    repeatCustomers: number;
    singleOrderRevenue: number;
    repeatCustomerRevenue: number;
    avgOrdersPerCustomer: number;
    topCustomers: Array<{
        phone: string;
        name: string;
        orderCount: number;
        totalRevenue: number;
    }>;
}

export interface PipelineSummary {
    orderCount: number;
    confirmedCount: number;
    inTransitCount: number;
    potentialRevenue: number;
    projectedProfit: number;
    projectedProfitMargin: number;
    estimatedCosts: number;
    /** What estimatedCosts is made of, added up from the same orders. */
    costParts: { product: number; delivery: number; packaging: number; extras: number };
    avgOrderValue: number;
}

export interface FunnelSummary {
    totalOrders: number;
    pendingCount: number;       // new + contacted + pending_checkout
    confirmedCount: number;     // confirmed
    inTransitCount: number;     // in_transit
    deliveredCount: number;     // delivered + completed
    confirmationRate: number;   // (confirmed + inTransit + delivered) / total * 100
    deliveryRate: number;       // delivered / total * 100
    totalRevenue: number;       // all non-negative order prices
    deliveredRevenue: number;   // delivered + completed order prices
}
