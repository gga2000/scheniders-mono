import { foldDigits } from "@/lib/order-server-search";

/**
 * Customers' phone numbers never go to the AI. A number the merchant types is
 * swapped for a mark ([phone-1]) the order search turns back on our server;
 * a number inside a name or a note is hidden for good.
 */
const PHONE = /(?<!\d)(?:\+|00)?(?:964[\s-]?)?0?7[3-9](?:[\s-]?\d){8}(?!\d)/g;
const MARK = /\[phone-(\d+)\]/;

export const HIDDEN_PHONE = "[phone hidden]";

export function hidePhones(text: string): string {
    return foldDigits(text).replace(PHONE, HIDDEN_PHONE);
}

/** Swaps the numbers in one conversation for marks, the same number always the same mark. */
export class PhoneMarks {
    private readonly numbers: string[] = [];

    swap(text: string): string {
        return foldDigits(text).replace(PHONE, (found) => {
            const digits = found.replace(/\D/g, "");
            const at = this.numbers.indexOf(digits);
            return `[phone-${at >= 0 ? at + 1 : this.numbers.push(digits)}]`;
        });
    }

    /** The number behind a mark, or the text itself when it holds none. */
    resolve(text: string): string {
        const mark = MARK.exec(text);
        return (mark && this.numbers[Number(mark[1]) - 1]) ?? text;
    }
}
