type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** The longest message Prime's ticket takes (app/api/prime/tickets). */
export const PRIME_TICKET_MAX_CHARS = 1000;

/** Prime's own subject codes (tickets/subjects), picked ahead for a drafted message. */
export const PRIME_TICKET_SUBJECT = {
    amount: "SHIPMENT_AMT_WRONG",
    late: "DLV_DELAYED",
    returnLate: "RTN_DELYAED",
    notDelivered: "SHPMENT_NOT_DELIVERED",
    changeStatus: "UPDATE_STATUS_RQS",
} as const;

/** A ticket ready to read and send: its first message and Prime's subject for it. */
export interface PrimeTicketDraft {
    text: string;
    subject: string;
}

/** What a drafted ticket about one parcel is about. */
export type PrimeDraftTopic = "late" | "stuck" | "notPicked" | "already" | "stop" | "notBack";

const TOPIC_SUBJECT: Record<PrimeDraftTopic, string> = {
    late: PRIME_TICKET_SUBJECT.late,
    stuck: PRIME_TICKET_SUBJECT.late,
    notPicked: PRIME_TICKET_SUBJECT.late,
    already: PRIME_TICKET_SUBJECT.notDelivered,
    stop: PRIME_TICKET_SUBJECT.changeStatus,
    notBack: PRIME_TICKET_SUBJECT.returnLate,
};

export function primeTopicDraft(topic: PrimeDraftTopic, parcel: { orderNumber: string; caseId: number; days: number }, t: Translate): PrimeTicketDraft {
    return { text: t(`prime.draft.${topic}`, { order: parcel.orderNumber, case: parcel.caseId, count: parcel.days }), subject: TOPIC_SUBJECT[topic] };
}

/** Tells Prime the address the customer sent, for a parcel it takes no resend for. */
export function primeAddressDraft(parcel: { orderNumber: string; caseId: number }, address: string, map: string | null, t: Translate): PrimeTicketDraft {
    const text = t("prime.draft.newAddress", { order: parcel.orderNumber, case: parcel.caseId, address });
    return { text: map ? `${text}\n${map}` : text, subject: PRIME_TICKET_SUBJECT.notDelivered };
}

/**
 * A head, one line per parcel and a foot, kept within one ticket: what does
 * not fit is counted on a last line, never cut in the middle.
 */
export function primeFitTicket(head: string, lines: readonly string[], foot: string, t: Translate): string {
    const text = (shown: number) =>
        [head, ...lines.slice(0, shown), ...(shown < lines.length ? [t("prime.diffTicket.more", { count: lines.length - shown })] : []), foot].join("\n");
    let shown = lines.length;
    while (shown > 0 && text(shown).length > PRIME_TICKET_MAX_CHARS) shown -= 1;
    return text(shown);
}

/** One ticket about every returned parcel that never arrived. */
export function primeNotBackDraft(parcels: readonly { orderNumber: string; caseId: number; days: number }[], t: Translate): PrimeTicketDraft {
    const lines = parcels.map((p) => t("prime.draft.notBackLine", { order: p.orderNumber, case: p.caseId, count: p.days }));
    return { text: primeFitTicket(t("prime.draft.notBackHead", { count: parcels.length }), lines, t("prime.draft.notBackFoot"), t), subject: PRIME_TICKET_SUBJECT.returnLate };
}
