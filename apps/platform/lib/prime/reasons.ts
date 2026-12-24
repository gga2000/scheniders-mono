/**
 * Prime sends its return / postpone reasons as codes (e.g. "CLS"). These are
 * the Arabic labels Prime's own app shows for them, from
 * GET /external/list-of-system-rtn-reasons (prod, 2026-11-05). Prime's labels
 * all start with «تعذر التوصيل - »; the step already says that, so it is cut.
 */
const PRIME_REASON_LABELS: Readonly<Record<string, string>> = {
    CLS: "الهاتف مغلق",
    DENIED: "رفض الطلب",
    NO_ANSWER: "لم يرد",
    AWAY_NOONETO_RCV: "المستلم مسافر",
    WILL_RCV_LATERFROMSNDR: "سيستلم الطلب لاحقًا",
    NOT_CORRECT_SIZE: "الشحنة غير مطابقة",
    RCV_DIFFERENT_STATE: "تغيير عنوان المحافظة",
    ITMS_RCV_ALREADY: "يقول استلمت الطلب",
    PHONE_NOT_INSERVICE: "غير داخل بالخدمة",
    PRICE_DIFF: "اختلاف السعر",
    RCV_DIFFERENT_FDE: "تغيير عنوان المنطقة",
    NO_WE: "مغلق/لا يرد بعد الاتفاق",
    BLOC_K: "المستلم حاظر المندوب",
    DENIEDARRIVAL: "رفض الطلب بعد الوصول للزبون",
    // Postpone codes Prime sends on its updates but does not list (seen in prod, 2026-12-16).
    CUST_NOT_AVAILABLE: "الزبون غير متواجد",
    CUST_REFUSED: "الزبون رفض الاستلام",
};

/** Prime's label for a reason code; text that is not a known code is shown as Prime sent it. */
export function primeReasonLabel(reason: string): string {
    return PRIME_REASON_LABELS[reason.trim()] ?? reason;
}

/** The team's own words for a reason Prime also names, so both count as one. */
const SAME_REASON: Readonly<Record<string, string>> = { "رفض العميل": PRIME_REASON_LABELS.DENIED };

/** Why a parcel came back, for counting: Prime's code as its label and the team's word for the same thing under one name; null when nothing usable was recorded. */
export function primeCountedReason(reason: string | null): string | null {
    if (reason === null || primeReasonIsUnknownCode(reason)) return null;
    const label = primeReasonLabel(reason).trim();
    return SAME_REASON[label] ?? label;
}

/** True for a reason Prime sent as a code we have no label for yet (e.g. "ST_NOT_AVAILABLE"): never show it raw on a page. */
export function primeReasonIsUnknownCode(reason: string): boolean {
    const text = reason.trim();
    return PRIME_REASON_LABELS[text] === undefined && /^[A-Z0-9_]+$/.test(text);
}
