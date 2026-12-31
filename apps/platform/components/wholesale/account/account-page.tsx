"use client";

import { useParams } from "next/navigation";
import { useWholesaleAccount } from "@/hooks/use-wholesale";
import type { Account } from "@/lib/wholesale/schemas";
import { LoadState, Waiting } from "../load-state";
import { AccountHead } from "./account-head";
import { AccountHill } from "./account-hill";
import { AccountSide } from "./account-side";
import { Book } from "./book";
import { PlanCard } from "./plan-card";
import { SentNote } from "./sent-note";

/** One shop: what it owes as a hill over its days, and every move in the book under it. */
export function AccountPage() {
    const { id } = useParams<{ id: string }>();
    const read = useWholesaleAccount(id);
    return (
        <LoadState read={read} waiting={<Waiting heights={[64, 416, 420]} />}>
            {(account) => <LoadedAccount key={account.shop.id} account={account} />}
        </LoadState>
    );
}

function LoadedAccount({ account }: { account: Account }) {
    return (
        <>
            <AccountHead shop={account.shop} />
            <SentNote asks={account.asks} />
            <AccountHill account={account} />
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_310px]">
                <div className="grid min-w-0 gap-4">
                    {account.plan && <PlanCard account={account} plan={account.plan} />}
                    <Book account={account} />
                </div>
                <AccountSide account={account} />
            </div>
        </>
    );
}
