import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { IconTile } from "./icon-tile";

/** What a list says when it has nothing: what would appear here, and when. Never a bare "No data". */
export function EmptyState({ icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <IconTile icon={icon} tone="grey" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {children && <p className="max-w-sm text-xs text-foreground/70">{children}</p>}
    </div>
  );
}
