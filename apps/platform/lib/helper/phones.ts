import { foldDigits } from "@/lib/order-server-search";

/**
 * Customers' phone numbers never go to the AI. A number the merchant types is
 * swapped for a mark ([phone-1]) the order search turns back on our server;
 * a number inside a name or a note is hidden for good.
 */
/** What people put between a number's digits: spaces, dots, dashes, slashes, brackets, and the marks a phone's keyboard adds unseen. */
const GAP = "[\\s.\\-\u2010-\u2015_/()\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069]{0,3}";
const PHONE = new RegExp(
    // With its 0 or country code it is a phone however it is spaced; a bare 7… only when it
    // is grouped like one, because two prices («75000 25000») are ten digits as well.
    `(?<!\\d[,.]?)(?:(?:\\+|00)?${GAP}9${GAP}6${GAP}4${GAP}(?:0${GAP})?|0${GAP})7${GAP}[3-9](?:${GAP}\\d){8}(?!\\d)` +
        "|(?<!\\d[,.]?)7[3-9]\\d[\\s.\\-_/]?\\d{3}[\\s.\\-_/]?\\d{4}(?!\\d)",
    "g",
);
const MARK = /\[phone-(\d+)\]/g;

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

    /** The words with every mark turned back into the number behind it. Never for the model's eyes. */
    resolve(text: string): string {
        return text.replace(MARK, (mark, n: string) => this.numbers[Number(n) - 1] ?? mark);
    }
}
