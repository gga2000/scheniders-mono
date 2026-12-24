import { createHash } from "node:crypto";
import type { PrimeShipmentUpdate } from "@/lib/prime/client";

/**
 * What Prime holds for a shipment, as a short fingerprint: equal fingerprints need no update call.
 * Server only, and apart from shipment-payload.ts for that: the order window reads that file, and
 * node:crypto there sent 133 KB of its browser stand-in to every phone and computer that opened Orders.
 */
export function primeShipmentHash(fields: PrimeShipmentUpdate): string {
    return createHash("sha256").update(JSON.stringify(fields)).digest("hex").slice(0, 32);
}
