"use client";

import { useState } from "react";
import { ScanText } from "lucide-react";
import { useT } from "@/lib/console-lang";
import { formatIQD } from "@/lib/format";
import { READER_MODES, SELF_ADD_MAX_IQD, type ReaderMode, type ReceiptReads } from "@/lib/receipt-reads";
import { FilterSelect } from "@/components/all-stores/parts";
import { MAIN_BUTTON, QUIET_BUTTON } from "@/components/shared/kit";

/**
 * Ali's setting for the reader, one quiet line over the receipts: not read,
 * read for staff, or read and added at once. Adding moves money without a
 * person, so choosing it asks first and says in whose name.
 */
export function ReceiptReaderSwitch({ reads, onChange }: { reads: Pick<ReceiptReads, "mode" | "has_key" | "by">; onChange: (mode: ReaderMode) => void }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const title = t("Receipts are read automatically", "الوصل ينقري وحده");
  const max = formatIQD(SELF_ADD_MAX_IQD);
  const names: Record<ReaderMode, string> = {
    off: t("Off", "مطفي"),
    read: t("Read only", "يقرا بس"),
    credit: t("Read and add", "يقرا ويضيف"),
  };
  const words: Record<ReaderMode, string> = {
    off: t("Staff read every receipt themselves.", "الموظفين يقرون كل وصل بنفسهم."),
    read: t("Claude reads the photo and fills in the number. Staff still add the money.", "Claude يقرا الصورة ويكتب الرقم. الموظفين هم اللي يضيفون الفلوس."),
    credit: reads.by
      ? t(
          `When every check is green, up to ${max}, the shop gets its money at once, in ${reads.by}'s name. A person looks at it later and can take it back.`,
          `إذا كل الفحوصات خضرة، لحد ${max}، المتجر ياخذ فلوسه فوراً، باسم ${reads.by}. بعدين موظف يشوفه ويكدر يسحب الفلوس.`,
        )
      : t(
          `When every check is green, up to ${max}, the shop gets its money at once. A person looks at it later and can take it back.`,
          `إذا كل الفحوصات خضرة، لحد ${max}، المتجر ياخذ فلوسه فوراً. بعدين موظف يشوفه ويكدر يسحب الفلوس.`,
        ),
  };
  return (
    <section aria-label={title} data-testid="receipt-reader-switch">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
          <ScanText className="h-4 w-4 shrink-0 text-foreground/70" aria-hidden />
          {title}
        </h2>
        {reads.has_key && (
          <FilterSelect
            label={title}
            value={asking ? "credit" : reads.mode}
            onChange={(value) => {
              const mode = READER_MODES.find((known) => known === value);
              if (!mode) return;
              setAsking(mode === "credit" && reads.mode !== "credit");
              if (mode !== "credit" && mode !== reads.mode) onChange(mode);
            }}
          >
            {READER_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {names[mode]}
              </option>
            ))}
          </FilterSelect>
        )}
        {!asking && (
          <p className="min-w-[14rem] flex-1 text-pretty text-[13px] text-foreground/70">
            {reads.has_key ? words[reads.mode] : t("Needs the Claude key first. Until then nothing is read.", "يحتاج مفتاح Claude أول. لحد ذاك الوقت ما ينقري شي.")}
          </p>
        )}
      </div>
      {asking && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-amber-500/12 px-4 py-3" role="alert">
          <p className="min-w-[16rem] flex-1 text-pretty text-[14px] font-semibold text-[var(--ink-amber)]">
            {t(
              `When every check is green, up to ${max}, the shop gets its money at once, before a person looks, and in your name. Turn it on?`,
              `إذا كل الفحوصات خضرة، لحد ${max}، المتجر ياخذ فلوسه فوراً قبل ما يشوفه موظف، وباسمك. تشغّلها؟`,
            )}
          </p>
          <div className="flex gap-2">
            <button type="button" className={QUIET_BUTTON} onClick={() => setAsking(false)}>
              {t("No", "لا")}
            </button>
            <button
              type="button"
              className={MAIN_BUTTON}
              onClick={() => {
                setAsking(false);
                onChange("credit");
              }}
            >
              {t("Yes, turn it on", "إي، شغّلها")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
