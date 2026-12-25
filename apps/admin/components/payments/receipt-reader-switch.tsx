"use client";

import { ScanText } from "lucide-react";
import { useT } from "@/lib/console-lang";
import { formatIQD } from "@/lib/format";
import { SELF_ADD_MAX_IQD, type ReaderMode, type ReceiptReads } from "@/lib/receipt-reads";
import { IconTile, Segmented } from "@/components/shared/kit";

/** Ali's switch: receipts are not read, read for staff, or read and added at once. */
export function ReceiptReaderSwitch({ reads, onChange }: { reads: Pick<ReceiptReads, "mode" | "has_key">; onChange: (mode: ReaderMode) => void }) {
  const t = useT();
  const max = formatIQD(SELF_ADD_MAX_IQD);
  const words: Record<ReaderMode, string> = {
    off: t("Staff read every receipt themselves.", "الموظفين يقرون كل وصل بنفسهم."),
    read: t(
      "Claude reads the photo and fills in the number. Staff still add the money.",
      "Claude يقرا الصورة ويكتب الرقم. الموظفين هم اللي يضيفون الفلوس.",
    ),
    credit: t(
      `When every check is green, up to ${max}, the shop gets its money at once, in your name. A person looks at it later and can take it back.`,
      `إذا كل الفحوصات خضرة، لحد ${max}، المتجر ياخذ فلوسه فوراً وباسمك. بعدين موظف يشوفه ويكدر يسحب الفلوس.`,
    ),
  };
  return (
    <section aria-label={t("Receipts read themselves", "الوصل ينقري وحده")} className="pastel-card flex flex-wrap items-center gap-3 p-4" data-testid="receipt-reader-switch">
      <IconTile icon={ScanText} tone={reads.mode === "off" ? "grey" : "green"} />
      <div className="min-w-[16rem] flex-1">
        <h2 className="text-[15px] font-semibold text-foreground">{t("Receipts read themselves", "الوصل ينقري وحده")}</h2>
        <p className="text-[13px] text-foreground/70">
          {reads.has_key ? words[reads.mode] : t("Needs the Claude key first. Until then nothing is read.", "يحتاج مفتاح Claude أول. لحد ذاك الوقت ما ينقري شي.")}
        </p>
      </div>
      {reads.has_key && (
        <Segmented
          label={t("Receipts read themselves", "الوصل ينقري وحده")}
          value={reads.mode}
          onChange={onChange}
          options={[
            { value: "off", label: t("Off", "مطفي") },
            { value: "read", label: t("Read only", "يقرا بس") },
            { value: "credit", label: t("Read and add", "يقرا ويضيف") },
          ]}
        />
      )}
    </section>
  );
}
