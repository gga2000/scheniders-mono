import type { Order } from "@/lib/supabase";
import { loadAfterSalePickups } from "@/lib/after-sale/label-pickups";
import { loadProductMarks } from "@/lib/label-marks-load";
import { shippingLabelsDocument, type LabelBrand } from "@/lib/shipping-labels";

/**
 * The labels of these orders, ready to print or to turn into a PDF. Refund and
 * replacement labels list what the courier takes back from the customer, and
 * each parcel's tape and rule box follow its products: both are read fresh for
 * every run.
 */
export async function labelsForPrint(orders: Order[], brand: LabelBrand, autoPrint: boolean): Promise<string> {
    const [pickups, productMarks] = await Promise.all([loadAfterSalePickups(orders), loadProductMarks(orders)]);
    return shippingLabelsDocument(orders, { ...brand, productMarks }, pickups, { autoPrint });
}
