import type { ReactNode } from "react";

interface ToolTileProps {
    testId: string;
    title: string;
    under: string;
    /** Its picture; it fills the tile. */
    children: ReactNode;
    onOpen: () => void;
    /** Lies in the corner of the picture. */
    corner?: ReactNode;
}

/** One tool of the photo page, by its picture: upright in a line on a phone, lying on a computer. */
export function ToolTile({ testId, title, under, children, onOpen, corner }: ToolTileProps) {
    return (
        <div data-testid={testId} className="relative w-32 shrink-0 md:w-auto md:min-w-0 md:flex-1">
            <button type="button" onClick={onOpen} className="group block w-full text-start md:flex md:items-center md:gap-3.5 md:rounded-[24px] md:bg-[var(--card-bg)] md:p-2.5 md:hover:bg-foreground/8">
                <span className="relative block h-[152px] w-full overflow-hidden rounded-[22px] md:h-24 md:w-24 md:shrink-0 md:rounded-[17px]">{children}</span>
                <span className="mt-2 block min-w-0 md:mt-0 md:pe-6">
                    <b className="block text-[15.5px] leading-tight text-foreground md:text-[17px]">{title}</b>
                    <span className="mt-0.5 block text-[13.5px] leading-snug text-[var(--foreground-muted)] md:text-sm">{under}</span>
                </span>
            </button>
            {corner}
        </div>
    );
}
