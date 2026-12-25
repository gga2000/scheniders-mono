/** The desk's three columns while its people are read. */
export function WinBackWaiting() {
    return (
        <div aria-busy="true" className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)_250px] 2xl:grid-cols-[360px_minmax(0,1fr)_300px]">
            {[0, 1, 2].map((i) => <div key={i} className="h-[560px] animate-pulse rounded-[22px] bg-foreground/[0.05]" />)}
        </div>
    );
}
