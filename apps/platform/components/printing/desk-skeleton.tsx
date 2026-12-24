/** The dispatch desk's shape while its orders load: the list of labels, then the preview, where the real ones land. */
export function DeskSkeleton({ label }: { label: string }) {
    const line = "rounded-lg bg-foreground/[0.06]";
    return (
        <div aria-busy="true" className="grid animate-pulse grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px]">
            <span className="sr-only">{label}</span>
            <div aria-hidden="true" className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
                <div className="flex justify-between gap-4">
                    <div className={`${line} h-9 w-44`} />
                    <div className={`${line} h-9 w-64`} />
                </div>
                <div className={`${line} mt-4 h-11`} />
                <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2">
                    {Array.from({ length: 8 }, (_, i) => <div key={i} className={`${line} h-24 rounded-xl`} />)}
                </div>
            </div>
            <div aria-hidden="true" className="hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-6 md:block">
                <div className={`${line} mx-auto h-8 w-28`} />
                <div className={`${line} mt-4 h-[380px]`} />
            </div>
        </div>
    );
}
