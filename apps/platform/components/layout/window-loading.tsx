/** Dims the page the moment a window is asked for, while its code is still downloading. */
export function WindowLoading() {
    return (
        <div aria-busy="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 animate-fade-in">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        </div>
    );
}
