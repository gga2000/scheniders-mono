import type { PayMethod } from "@/lib/wholesale/schemas";
import type { T } from "@/lib/wholesale/words";

export const payMethods = (t: T) => [["cash", t("wholesale.method.cash")], ["zain", t("wholesale.method.zain")], ["transfer", t("wholesale.method.transfer")]] as const satisfies readonly (readonly [PayMethod, string])[];
export const methodName = (t: T, method: PayMethod | null): string => payMethods(t).find(([key]) => key === (method ?? "cash"))?.[1] ?? "";
