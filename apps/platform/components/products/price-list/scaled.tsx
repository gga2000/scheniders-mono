import type { ReactNode } from "react";

interface ScaledProps {
    /** The size its content is laid out at. */
    width: number;
    height: number;
    scale: number;
    children: ReactNode;
}

/** Something drawn at its real size and shown smaller, as a photo of it would be. */
export function Scaled({ width, height, scale, children }: ScaledProps) {
    return (
        <div className="relative shrink-0 overflow-hidden" style={{ width: Math.round(width * scale), height: Math.round(height * scale) }}>
            <div className="absolute left-0 top-0 origin-top-left" style={{ width, height, transform: `scale(${scale})` }}>
                {children}
            </div>
        </div>
    );
}
