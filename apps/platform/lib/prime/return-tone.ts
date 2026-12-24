/** How bad a share of returned parcels is: the map, the tables and the marks read it the same way. */
export type PrimeReturnTone = "good" | "ok" | "warn" | "bad";

export function primeReturnTone(rate: number): PrimeReturnTone {
    if (rate >= 20) return "bad";
    if (rate >= 15) return "warn";
    return rate <= 7 ? "good" : "ok";
}
