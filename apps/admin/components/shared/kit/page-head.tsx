import type { ReactNode } from "react";

/**
 * A page's title line: the name, one quiet sentence, and its controls at the right.
 * A long sentence wraps under the name; the controls keep their place beside it.
 */
export function PageHead({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-x-6 gap-y-3 max-lg:flex-wrap">
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-[26px] font-bold tracking-tight text-foreground">{title}</h1>
        {note && <p className="text-[13px] text-foreground/70">{note}</p>}
      </div>
      {children && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
