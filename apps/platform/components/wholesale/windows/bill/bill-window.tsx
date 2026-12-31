"use client";

import { ReceiptText } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleBill, useWholesaleGoods, useWholesaleSides } from "@/hooks/use-wholesale";
import { LoadState } from "../../load-state";
import { Frame } from "../frame";
import { WindowWaiting } from "../pick-shop";
import { BillEditor } from "./bill-editor";

/** A supplier's bill, new or written again. */
export function BillWindow({ editId, onClose }: { editId?: string; onClose: () => void }) {
    const { t } = useLanguage();
    const goods = useWholesaleGoods();
    const sides = useWholesaleSides();
    const bill = useWholesaleBill(editId ?? null);
    if (goods.data && sides.data && (!editId || bill.data)) return <BillEditor goods={goods.data} sides={sides.data} editing={editId ? bill.data : undefined} onClose={onClose} />;
    const failed = [goods, sides, ...(editId ? [bill] : [])].find((read) => read.isError) ?? goods;
    return <Frame title={t("wholesale.bill.title")} icon={ReceiptText} size="l" onClose={onClose}>{failed.isError ? <LoadState read={{ ...failed, data: undefined }} waiting={<WindowWaiting />}>{() => null}</LoadState> : <WindowWaiting />}</Frame>;
}
