import { z } from "zod";

/** A request's delivery time: one of the shop's own windows on a day. The checkout looks whether it is still open. */
export const deliveryTimeSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), window_id: z.string().min(1).max(40) });
export type DeliveryTime = z.infer<typeof deliveryTimeSchema>;
