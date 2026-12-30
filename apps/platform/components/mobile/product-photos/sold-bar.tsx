/** How much of the counting is done, 0 to 1. */
export function SoldBar({ done, label }: { done: number; label: string }) {
    const percent = Math.round(done * 100);
    return (
        <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-3 overflow-hidden rounded-full bg-foreground/12">
            <span style={{ width: `${percent}%` }} className="block h-full rounded-full bg-foreground" />
        </div>
    );
}
