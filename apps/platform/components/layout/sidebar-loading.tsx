import { NAV_SECTIONS } from "@/lib/nav-sections";
import { cn } from "@/lib/utils";
import { FermiMark } from "./fermi-logo";

const ITEMS = NAV_SECTIONS.flatMap((section) => section.items);
const BLOCK = "animate-pulse bg-white/[0.06]";

/** A row for each place, until the member's role says which of them they may open. */
export function NavItemsLoading({ rowClassName, nameClassName }: { rowClassName: string; nameClassName: string }) {
    return (
        <div aria-hidden className="space-y-0">
            {ITEMS.map((item) => (
                <div key={item.href} className={cn("flex items-center py-2.5", rowClassName)}>
                    <div className={cn(BLOCK, "h-[22px] w-[22px] shrink-0 rounded-md")} />
                    <div className={cn(BLOCK, "h-3 w-24 rounded", nameClassName)} />
                </div>
            ))}
        </div>
    );
}

/**
 * The desktop sidebar in the server's HTML, in its place and at its width while
 * the page's code downloads: folded, or open where <html> says it is saved open
 * (lib/sidebar-state.ts). The block in the flow keeps the page beside it; a phone has no sidebar.
 */
export function SidebarLoading() {
    return (
        <div aria-hidden data-testid="sidebar-loading" className="shrink-0 md:w-[88px] md:in-data-menu-open:w-[272px]">
            <div className="fixed bottom-4 left-4 top-4 z-50 hidden w-[72px] flex-col overflow-hidden rounded-[32px] border border-white/5 bg-[#1E1E1E] py-6 shadow-lg shadow-black/20 in-data-menu-open:w-[256px] in-data-menu-open:px-6 md:flex">
                <div className="mb-8 flex h-9 shrink-0 items-center pl-[17px] in-data-menu-open:pl-2">
                    <FermiMark className="h-[32px] w-[36px] shrink-0" />
                </div>
                <div className="px-2">
                    <NavItemsLoading rowClassName="justify-center in-data-menu-open:justify-start in-data-menu-open:gap-3 in-data-menu-open:px-3" nameClassName="hidden in-data-menu-open:block" />
                </div>
            </div>
        </div>
    );
}
