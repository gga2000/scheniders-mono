"use client";

import { useState } from "react";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { dayOf } from "@/lib/baghdad-day";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import { photoState, type ReaderMode, type ReceiptRead } from "@/lib/receipt-reads";
import type { TopupQueueItem } from "@/lib/topup-queue";
import { DESK, ReceiptList } from "./receipt-list";
import { ReceiptReaderSwitch } from "./receipt-reader-switch";
import { ReceiptRow } from "./receipt-row";
import { ReceiptSecondLook } from "./receipt-second-look";

/* Invented receipts for the Previews page: two shops waiting, one added by itself for a second look. */

/** A drawn receipt, so no real person's transfer is shown. */
function drawnReceipt(app: "Qi" | "Zain Cash", amount: string, no: string, day: string, oddAmount = false): string {
  const line = (y: number, label: string, value: string) =>
    `<text x="20" y="${y}" font-size="12" fill="#6b7280">${label}</text><text x="20" y="${y + 18}" font-size="15" font-weight="600" fill="#111827">${value}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="288" height="384" font-family="sans-serif"><rect width="288" height="384" fill="#fff"/><rect width="288" height="66" fill="${app === "Qi" ? "#f5c518" : "#3b1d5e"}"/><text x="20" y="42" font-size="22" font-weight="700" fill="${app === "Qi" ? "#111827" : "#fff"}">${app}</text><text x="20" y="112" ${
    oddAmount ? 'font-family="serif" font-size="31" fill="#374151"' : 'font-size="28" font-weight="700" fill="#111827"'
  }>${amount} IQD</text>${line(152, "Transfer no.", no)}${line(204, "Date", day)}${app === "Qi" ? line(256, "To card", "6330 **** **** 9012") : line(256, "To wallet", "0780 *** 4417")}${line(308, "Status", "Completed")}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function sample(now: number) {
  const today = dayOf(now);
  const read: ReceiptRead = {
    id: "00000000-0000-4000-8000-000000000001",
    tenant_id: "00000000-0000-4000-8000-00000000000a",
    display_id: 100214,
    business_name: "عطور الرافدين",
    method: "qi_card",
    asked_iqd: 25000,
    sent_at: new Date(now - 14 * 60_000).toISOString(),
    state: "read",
    app: "qi_card",
    amount_iqd: 25000,
    transfer_no: "QI7741920035",
    paid_on: today,
    to_account: "6330 **** **** 9012",
    doubt: null,
    checks: { amount: true, number: true, day: true, account: true, real: true },
    credited_at: new Date(now - 12 * 60_000).toISOString(),
    receipt_url: drawnReceipt("Qi", "25,000", "QI7741920035", today),
    receipt_kind: "image",
  };
  const doubtful: ReceiptRead = {
    ...read,
    id: "00000000-0000-4000-8000-000000000002",
    tenant_id: "00000000-0000-4000-8000-00000000000b",
    display_id: 100231,
    business_name: "بيت الموبايل",
    asked_iqd: 89000,
    amount_iqd: 89000,
    transfer_no: "QI7741918820",
    doubt: "رقم المبلغ بخط يختلف عن باقي الوصل.",
    checks: { amount: true, number: false, day: true, account: true, real: false },
    credited_at: null,
    receipt_url: drawnReceipt("Qi", "89,000", "QI7741918820", today, true),
  };
  const waiting: TopupQueueItem = {
    id: doubtful.id,
    tenant_id: doubtful.tenant_id,
    display_id: doubtful.display_id,
    business_name: doubtful.business_name,
    tenant_status: "active",
    amount_iqd: 89000,
    method: "qi_card",
    created_at: new Date(now - 4 * 60_000).toISOString(),
    balance_iqd: 1200,
    billing: { locked: false, reason: null, plan: "professional", price_iqd: 89000, renewal_off: false },
    same_file: [],
    same_amount_recent: 0,
    contact_phone: "07700000000",
    claimed_by: null,
    claimed_name: null,
    claimed_at: null,
    transfer_no: doubtful.transfer_no,
    transfer_no_repeats: [
      {
        id: "00000000-0000-4000-8000-000000000003",
        tenant_id: "00000000-0000-4000-8000-00000000000c",
        display_id: 100198,
        business_name: "ساعات بابل",
        amount_iqd: 89000,
        outcome: "approved",
        created_at: new Date(now - 6 * 86_400_000).toISOString(),
        same_shop: false,
      },
    ],
    notes: [],
    receipt_url: doubtful.receipt_url,
    receipt_kind: "image",
    asked: null,
  };
  const plain: TopupQueueItem = {
    ...waiting,
    id: "00000000-0000-4000-8000-000000000004",
    tenant_id: "00000000-0000-4000-8000-00000000000d",
    display_id: 100240,
    business_name: "Babil Electronics",
    amount_iqd: 25000,
    method: "zain_cash",
    created_at: new Date(now - 2 * 60_000).toISOString(),
    balance_iqd: 0,
    billing: { locked: true, reason: "unpaid", plan: "growth", price_iqd: 25000, renewal_off: false },
    transfer_no: null,
    transfer_no_repeats: [],
    receipt_url: drawnReceipt("Zain Cash", "25,000", "ZC118204417", today),
  };
  return { now, looks: [read], reads: [doubtful], waiting: [waiting, plain] };
}

export function ReceiptReadsSample() {
  const [lang, setLang] = useMerchantsLang();
  const [mode, setMode] = useState<ReaderMode>("credit");
  const [{ now, looks, reads, waiting }] = useState(() => sample(Date.now()));
  const [looked, setLooked] = useState(false);
  const [openId, setOpenId] = useState(waiting[0].id);
  const left = looked ? [] : looks;
  const open = waiting.find((row) => row.id === openId);
  const openRead = reads.find((read) => read.id === openId);
  const look = left.find((read) => read.id === openId);
  const next = () => setOpenId(waiting[0].id);
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="grid grid-cols-1 gap-3">
        <div className="flex justify-end">
          <MerchantsLangSwitch lang={lang} onChange={setLang} />
        </div>
        <ReceiptReaderSwitch reads={{ mode, has_key: true, by: "Ali" }} onChange={setMode} />
        <div className={DESK}>
          <ReceiptList waiting={waiting} looks={left} openId={openId} myId={null} now={now} onOpen={(receipt) => setOpenId(receipt.id)} />
          <div className="min-w-0">
            {look && (
              <ReceiptSecondLook
                read={look}
                now={now}
                saving={false}
                resting={false}
                gone={false}
                onLook={() => {
                  setLooked(true);
                  next();
                }}
                onLeave={next}
              />
            )}
            {open && (
              <ReceiptRow
                key={open.id}
                row={open}
                canDecide
                canAddMore={false}
                myId={null}
                now={now}
                photo={photoState({ mode, has_key: true }, openRead, open.created_at, now)}
                read={openRead}
                shown
                resting={false}
                gone={false}
                onDecided={async () => {}}
                onLeave={() => {}}
              />
            )}
          </div>
        </div>
      </div>
    </ConsoleLangProvider>
  );
}
