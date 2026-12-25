/**
 * The number people read on a card: LF-5457-178 and CLN-LF-5457-… show 5457,
 * RTN-123-1 shows 123; every other id (SYYMMDD###, plain numbers) as stored.
 */
export function baseOrderId(orderId: string): string {
    const lf = orderId.match(/LF-(\d+)-\d+$/);
    if (lf) return lf[1];
    if (orderId.startsWith("CLN-LF-")) return orderId.match(/CLN-LF-(\d+)/)?.[1] ?? orderId;
    if (orderId.startsWith("RTN-")) return orderId.match(/RTN-(\d+)/)?.[1] ?? orderId;
    return orderId;
}
