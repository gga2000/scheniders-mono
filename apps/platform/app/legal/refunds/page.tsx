import type { Metadata } from "next";
import { LegalPage, type LegalCopy } from "@/components/legal/legal-page";
import { LEGAL_CONTACT_EMAIL, TERMS_UPDATED_AR, TERMS_UPDATED_EN } from "@/lib/legal-contact";

export const metadata: Metadata = { title: "Refund policy · Fermi" };

const en: LegalCopy = {
    title: "Refund policy",
    updated: TERMS_UPDATED_EN,
    sections: [
        {
            heading: "What this covers",
            body: [
                "This policy is about the money you, the seller, pay to Fermi. If you are a shopper who bought from a shop, the return is with that shop, under its own policy.",
            ],
        },
        {
            heading: "The trial",
            body: [
                "The trial is free. You pay nothing, so there is nothing to refund.",
            ],
        },
        {
            heading: "The monthly plan",
            body: [
                [
                    "You can stop renewal at any time, and no new month is charged.",
                    "A month you paid for runs to its end, and we do not refund part of it.",
                    "If a month was charged twice, or charged by our mistake, we give it back in full.",
                ],
            ],
        },
        {
            heading: "Wallet balance",
            body: [
                "If you want to leave Fermi, we send back what you topped up and did not use, after taking any fees you owe. Gifts and free days do not count as money.",
            ],
        },
        {
            heading: "Order and message fees",
            body: [
                [
                    "A returned or cancelled order has no fee.",
                    "If an order was counted as delivered and then changed to not delivered, its fee goes back to your wallet by itself, unless the courier has recorded it as delivered.",
                    "A WhatsApp message that does not reach the shopper is not charged.",
                ],
            ],
        },
        {
            heading: "Extras",
            body: [
                [
                    "If you reduce a monthly extra mid-month, nothing is refunded for the rest of that month.",
                    "A WhatsApp message in your own words: you get its full price back if it is refused, or if you withdraw it before we send it to Meta.",
                ],
            ],
        },
        {
            heading: "How to ask for your money",
            body: [
                [
                    `Message us in the support chat inside the app, or at ${LEGAL_CONTACT_EMAIL}, with your shop number and the reason.`,
                    "We check the request and reply.",
                    "If we agree, the amount goes back to your wallet, or is transferred to you if you left Fermi, within 7 days.",
                ],
            ],
        },
    ],
};

const ar: LegalCopy = {
    title: "سياسة الاسترجاع",
    updated: TERMS_UPDATED_AR,
    sections: [
        {
            heading: "عن شنو هاي السياسة",
            body: [
                "هاي السياسة عن الفلوس اللي تدفعها انت، صاحب المتجر، لفيرمي. إذا انت زبون واشتريت من متجر، الإرجاع يصير ويا المتجر نفسه، حسب سياسته.",
            ],
        },
        {
            heading: "التجربة",
            body: [
                "التجربة ببلاش. ما تدفع شي، فماكو شي يرجع.",
            ],
        },
        {
            heading: "اشتراك الشهر",
            body: [
                [
                    "توقف التجديد بأي وقت، وما ينخصم منك شهر جديد.",
                    "الشهر اللي دفعته يبقى شغال لآخره، وما نرجّع جزء منه.",
                    "إذا انخصم منك شهر مرتين، أو انخصم بغلط منا، نرجّعه كامل.",
                ],
            ],
        },
        {
            heading: "رصيد المحفظة",
            body: [
                "إذا تريد تترك فيرمي، نرجّعلك الرصيد اللي شحنته وما صرفته، بعد ما نخصم أي أجور عليك. الهدايا والأيام المجانية ما تنحسب فلوس.",
            ],
        },
        {
            heading: "أجور الطلبات والرسائل",
            body: [
                [
                    "الطلب الراجع والملغي ما عليه أجرة.",
                    "إذا انحسب طلب واصل وبعدين تبدلت حالته لغير واصل، ترجع أجرته لمحفظتك وحدها، إلا إذا شركة التوصيل مسجّلة إنه وصل.",
                    "رسالة الواتساب اللي ما توصل للزبون ما تنحسب عليك.",
                ],
            ],
        },
        {
            heading: "الإضافات",
            body: [
                [
                    "إذا قللت إضافة شهرية بنص الشهر، ما يرجع شي عن باقي هذا الشهر.",
                    "رسالة واتساب بكلامك: ترجع فلوسها كاملة إذا انرفضت، أو إذا سحبتها قبل لا نرسلها لميتا.",
                ],
            ],
        },
        {
            heading: "شلون تطلب فلوسك",
            body: [
                [
                    `راسلنا من محادثة الدعم جوّه التطبيق، أو على ${LEGAL_CONTACT_EMAIL}، واكتب رقم متجرك والسبب.`,
                    "نراجع الطلب ونرد عليك.",
                    "إذا وافقنا، نرجّع المبلغ لمحفظتك، أو نحوّله إلك إذا تركت فيرمي، خلال 7 أيام.",
                ],
            ],
        },
    ],
};

export default function RefundsPage() {
    return <LegalPage en={en} ar={ar} />;
}
