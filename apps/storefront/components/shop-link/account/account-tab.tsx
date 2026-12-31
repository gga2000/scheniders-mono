"use client";

import { useShop } from "../shop-context";
import { AccountHill } from "./account-hill";
import { Moves } from "./moves";
import { PlanCard } from "./plan-card";
import { Settle } from "./settle";
import { TrialGoods } from "./trial-goods";

/** Where the shop stands with the merchant, and how it got there. */
export function AccountTab() {
  const { plan } = useShop().page;
  return (
    <div className="grid gap-3 pt-3">
      <AccountHill />
      <Settle />
      {plan && <PlanCard plan={plan} />}
      <TrialGoods />
      <Moves />
    </div>
  );
}
