"use client";

import { AccountHill } from "./account-hill";
import { Moves } from "./moves";
import { Settle } from "./settle";
import { TrialGoods } from "./trial-goods";

/** Where the shop stands with the merchant, and how it got there. */
export function AccountTab() {
  return (
    <div className="grid gap-3 pt-3">
      <AccountHill />
      <Settle />
      <TrialGoods />
      <Moves />
    </div>
  );
}
