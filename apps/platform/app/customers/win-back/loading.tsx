import { WinBackWaiting } from "@/components/customers/win-back/win-back-waiting";

/** Its own, or the customer list's shape would flash first. */
export default function Loading() {
    return (
        <div className="p-6 pt-28 md:p-8 md:pt-32">
            <WinBackWaiting />
        </div>
    );
}
