import { z } from "zod";
import { supabase, type Order } from "@/lib/supabase";
import { productLabelRule, productLabelWarnings, type ProductMarksBook } from "@/lib/label-marks";

const row = z.object({ id: z.string(), label_warnings: z.array(z.string()).nullable(), label_rule: z.string().nullable() });

/** The marks of the products in these orders that set their own; read fresh for every print. */
export async function loadProductMarks(orders: readonly Order[]): Promise<ProductMarksBook> {
    const ids = [...new Set(orders.flatMap((o) => (o.items ?? []).map((i) => i.product_id).filter((id): id is string => Boolean(id))))];
    if (ids.length === 0) return {};
    const { data, error } = await supabase
        .from("products")
        .select("id, label_warnings, label_rule")
        .in("id", ids)
        .or("label_warnings.not.is.null,label_rule.not.is.null");
    if (error) throw error;
    const book: ProductMarksBook = {};
    for (const product of z.array(row).parse(data ?? [])) {
        const marks = { warnings: productLabelWarnings(product.label_warnings), rule: productLabelRule(product.label_rule) };
        if (marks.warnings !== null || marks.rule !== null) book[product.id] = marks;
    }
    return book;
}
