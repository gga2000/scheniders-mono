import { ReturnsPage } from "@/components/returns/page/returns-page";

/**
 * The returns page (board layout A): three lanes and the scan box. The Orders
 * page's desk window stays too. `?order=` puts that order's number in the box,
 * ready to take in («وصل، استلمه» on the delivery page); `?scan=1` opens it on
 * a phone with the camera on.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ order?: string | string[]; scan?: string | string[] }> }) {
    const { order, scan } = await searchParams;
    return <ReturnsPage initialOrder={typeof order === "string" ? order : ""} scanning={scan === "1"} />;
}
