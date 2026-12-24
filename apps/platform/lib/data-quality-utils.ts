import { Order } from "@/lib/supabase";
import { validatePhoneDetailed } from "@/lib/order-utils";

/**
 * Check if an order has data quality issues that need attention.
 * Matches the visual indicators on the OrderCard:
 * 1. Red Dot on Phone: Invalid phone number
 * 2. Yellow Dot on Address: Missing address details
 * 3. System Flags: needs_attention
 */
export function isOrderFlagged(order: Order): boolean {
    // 1. Phone Validation (Red Dot)
    if (!validatePhoneDetailed(order.phone).isValid) return true;

    // 2. Secondary Phone Validation (Red Dot)
    if (order.secondary_phone && !validatePhoneDetailed(order.secondary_phone).isValid) return true;

    // 3. Address Validation (Yellow Dot)
    if (!order.address_details || order.address_details.trim() === '') return true;

    // 4. System Flags
    if (order.needs_attention) return true;

    return false;
}
