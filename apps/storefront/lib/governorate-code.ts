import { z } from "zod";
import { IRAQ_GOVERNORATES, type GovernorateCode } from "@scheniders/shared";

/** A request's governorate: the store's two-letter code (BG, BA…), never a name. */
export const governorateCodeSchema = z.enum(IRAQ_GOVERNORATES.map((g) => g.code) as [GovernorateCode, ...GovernorateCode[]]);
