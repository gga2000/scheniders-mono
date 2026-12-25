import type { LucideIcon } from "lucide-react";
import { DrawnTick } from "@scheniders/ui/drawn-tick";

export interface KeptThing {
    icon: LucideIcon;
    text: string;
}

/** What of the shop stays where it is, each with its tick. */
export function KeptList({ title, things }: { title?: string; things: readonly KeptThing[] }) {
    return (
        <div>
            {title && <p className="mb-3 text-[15px] text-(--looks-soft)">{title}</p>}
            <ul className="looks-kept">
                {things.map(({ icon: Icon, text }) => (
                    <li key={text}>
                        <Icon className="size-6 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                        <span>{text}</span>
                        <span className="looks-tick">
                            <DrawnTick className="size-3.5" />
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}
