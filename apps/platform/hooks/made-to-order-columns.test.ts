import { describe, expect, it } from "vitest";
import { madeToOrderColumns } from "./use-product-editor";

describe("madeToOrderColumns", () => {
    it("keeps a valid range, and a lone first day as the whole range", () => {
        expect(madeToOrderColumns({ made_to_order: true, lead_days_min: 10, lead_days_max: 14 })).toEqual({ made_to_order: true, lead_days_min: 10, lead_days_max: 14 });
        expect(madeToOrderColumns({ made_to_order: true, lead_days_min: 7, lead_days_max: null })).toEqual({ made_to_order: true, lead_days_min: 7, lead_days_max: 7 });
    });

    it("saves no days the database would refuse or the switch says are not used", () => {
        expect(madeToOrderColumns({ made_to_order: true, lead_days_min: 14, lead_days_max: 10 })).toEqual({ made_to_order: true, lead_days_min: null, lead_days_max: null });
        expect(madeToOrderColumns({ made_to_order: true, lead_days_min: 0, lead_days_max: 400 })).toEqual({ made_to_order: true, lead_days_min: null, lead_days_max: null });
        expect(madeToOrderColumns({ made_to_order: false, lead_days_min: 3, lead_days_max: 5 })).toEqual({ made_to_order: false, lead_days_min: null, lead_days_max: null });
    });
});
