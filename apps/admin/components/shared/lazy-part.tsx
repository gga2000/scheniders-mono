"use client";

import { LazyPart as Part, type LazyPartProps as PartProps } from "@scheniders/ui/lazy-part";
import { toast } from "sonner";
import { useT } from "@/lib/console-lang";
import { reportError } from "@/lib/report-error";

export { warmPart } from "@scheniders/ui/lazy-part";

interface LazyPartProps<P extends object> extends PartProps<P> {
  /** The part's name in the error report. Parts that share a name (the charts of one page) share one message too. */
  name: string;
  /** The part could not be downloaded: put back what asked for it, so the next press tries again. */
  onFail?: () => void;
}

/** A part of the console that downloads when it is first needed; a failed download is said and reported. */
export function LazyPart<P extends object>({ name, onFail, ...part }: LazyPartProps<P>) {
  const t = useT();
  return (
    <Part
      {...part}
      onFail={(error) => {
        reportError(error, name);
        toast.error(t("Couldn't open this part. Check your connection and try again.", "ما كدرنا نفتح هذا الجزء. تأكد من الإنترنت وجرّب مرة ثانية."), {
          id: `lazy-part-${name}`,
        });
        onFail?.();
      }}
    />
  );
}
