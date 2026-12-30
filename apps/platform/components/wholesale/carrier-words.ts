import { Car, Store, Warehouse } from "lucide-react";
import type { Carrier } from "@/lib/wholesale/schemas";
import type { T } from "@/lib/wholesale/words";

export const CARRIER_ICON = { driver: Car, garage: Warehouse, self: Store } as const satisfies Record<Carrier, unknown>;

/** Who takes the cartons: the merchant's driver, the garage, or the shop comes itself. */
export const carriers = (t: T) => [["driver", t("wholesale.by.driver")], ["garage", t("wholesale.by.garage")], ["self", t("wholesale.by.self")]] as const satisfies readonly (readonly [Carrier, string])[];
export const carrierName = (t: T, carrier: Carrier | null): string => carriers(t).find(([key]) => key === (carrier ?? "driver"))?.[1] ?? "";
