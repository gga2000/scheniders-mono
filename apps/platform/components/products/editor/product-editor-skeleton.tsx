/**
 * The product page while it loads, in the page's own shape: header, the
 * product card (photo column, photo, name, short line), the store page tiles,
 * and price, stock and more options on the right. Nothing jumps when it fills.
 */
export function ProductEditorSkeleton() {
    const bone = "rounded-xl bg-[var(--card-border)]/70 motion-safe:animate-pulse";
    const card = "rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]";
    return (
        <div aria-busy className="min-h-screen bg-[var(--background)]">
            <div className="border-b border-[var(--card-border)]">
                <div className="mx-auto flex max-w-[1480px] items-center justify-between px-3 py-2.5 sm:px-6">
                    <div className="flex items-center gap-3">
                        <div className={`h-10 w-10 rounded-full ${bone}`} />
                        <div className={`h-5 w-56 ${bone}`} />
                    </div>
                    <div className="flex items-center gap-3">
                        <div className={`h-10 w-36 rounded-full ${bone}`} />
                        <div className={`h-10 w-10 rounded-full ${bone}`} />
                    </div>
                </div>
            </div>
            <div className="@container/editor mx-auto max-w-[1480px] px-3 pt-4 sm:px-6">
                <div className="grid grid-cols-1 items-start gap-5 @min-[1060px]/editor:grid-cols-[minmax(0,1fr)_clamp(360px,32cqi,440px)]">
                    <div className="min-w-0 space-y-5">
                        <div className={`${card} flex gap-5 p-[22px]`}>
                            <div className="flex flex-col gap-2.5">
                                {[0, 1, 2].map((i) => (
                                    <div key={i} className={`h-[52px] w-[52px] ${bone}`} />
                                ))}
                            </div>
                            <div className={`h-[260px] w-[260px] shrink-0 ${bone}`} />
                            <div className="flex min-w-0 flex-1 flex-col gap-3">
                                <div className={`h-4 w-24 ${bone}`} />
                                <div className={`h-[52px] w-full ${bone}`} />
                                <div className={`mt-2 h-4 w-32 ${bone}`} />
                                <div className={`w-full flex-1 ${bone}`} />
                            </div>
                        </div>
                        <div className={`${card} p-5`}>
                            <div className={`mb-4 h-5 w-40 ${bone}`} />
                            <div className="grid grid-cols-2 gap-3">
                                {[0, 1, 2, 3].map((i) => (
                                    <div key={i} className={`h-[104px] ${bone}`} />
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="min-w-0 space-y-5">
                        <div className={`${card} p-5`}>
                            <div className={`mb-3 h-5 w-24 ${bone}`} />
                            <div className={`h-[62px] w-full ${bone}`} />
                            <div className={`mt-3 h-10 w-full ${bone}`} />
                        </div>
                        <div className={`${card} p-5`}>
                            <div className={`mb-3 h-5 w-20 ${bone}`} />
                            <div className={`h-[46px] w-[180px] ${bone}`} />
                            <div className={`mt-4 h-[38px] w-full ${bone}`} />
                        </div>
                        <div className={`${card} p-5`}>
                            <div className={`mb-3 h-5 w-28 ${bone}`} />
                            <div className={`h-9 w-full ${bone}`} />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
