"use client";

import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";
import { photoFromFile } from "@/lib/product-photos/shrink";
import { BILL_MAX_FILE_BYTES, BILL_READS_A_DAY, heardBillSchema, type HeardBill } from "@/lib/wholesale/heard-bill";
import { useWholesaleReader } from "./use-wholesale-reader";

/** A supplier's bill: photographed, or the PDF as it came. */
interface BillToRead {
    kind: "photo" | "pdf";
    file: File;
}

async function formOf({ kind, file }: BillToRead): Promise<{ form: FormData; photo: Blob | null }> {
    const form = new FormData();
    const photo = kind === "photo" ? await photoFromFile(file) : null;
    form.set("bill", photo ?? file, photo ? "bill.jpg" : "bill.pdf");
    return { form, photo };
}

const BILL = { path: "/api/wholesale/read-bill", schema: heardBillSchema, perDay: BILL_READS_A_DAY, formOf, words: "wholesale.readBill" } as const;

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/** Reads a supplier's bill. The paper comes back with it, to look at beside the lines. */
export function useReadBill(onHeard: (heard: HeardBill, paper: { kind: BillToRead["kind"]; file: Blob }) => void) {
    const { t } = useLanguage();
    const reader = useWholesaleReader(BILL, (heard: HeardBill, photo: Blob | null, source: BillToRead) => onHeard(heard, { kind: source.kind, file: photo ?? source.file }));
    const read = (file: File) => {
        if (!isPdf(file)) return void reader.read({ kind: "photo", file });
        if (file.size > BILL_MAX_FILE_BYTES) return void toast.warning(t("wholesale.readBill.tooBig"));
        void reader.read({ kind: "pdf", file });
    };
    return { reading: reader.reading !== null, read };
}
