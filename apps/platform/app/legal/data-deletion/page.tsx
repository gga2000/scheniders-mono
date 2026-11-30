import type { Metadata } from "next";
import { LegalPage, type LegalCopy } from "@/components/legal/legal-page";
import { LEGAL_CONTACT_EMAIL, LEGAL_UPDATED_AR, LEGAL_UPDATED_EN } from "@/lib/legal-contact";

export const metadata: Metadata = { title: "Delete your data · Fermi" };

const en: LegalCopy = {
    title: "Delete your data",
    updated: LEGAL_UPDATED_EN,
    sections: [
        {
            heading: "Stop Fermi reading your Meta ads",
            body: [
                "Fermi only reads ad results, and only for the ad account a seller linked. To end that access in Meta’s Business settings:",
                [
                    "If you made a token for Fermi: open Users, then System users, and remove the system user or its token.",
                    "If you shared your ad account with Fermi: open Accounts, then Ad accounts, pick the account, open Partners, and remove Fermi.",
                ],
                "From then on Fermi cannot read anything new from that account.",
            ],
        },
        {
            heading: "Delete what Fermi keeps",
            body: [
                `Sellers: write to us from the support chat inside the Fermi app. Anyone else: email ${LEGAL_CONTACT_EMAIL} with the phone number or email we would know you by.`,
                "We delete your data within 30 days and reply when it is done. We keep only records the law requires, such as billing records.",
            ],
        },
    ],
};

const ar: LegalCopy = {
    title: "امسح بياناتك",
    updated: LEGAL_UPDATED_AR,
    sections: [
        {
            heading: "وكّف Fermi عن قراءة إعلاناتك بميتا",
            body: [
                "Fermi يقرا نتايج الإعلانات بس، وبس للحساب الإعلاني اللي البياع ربطه. حتى تقطع هذا الوصول من إعدادات النشاط التجاري بميتا:",
                [
                    "إذا سويت رمز لـ Fermi: افتح المستخدمين، بعدين مستخدمي النظام، وشيل مستخدم النظام أو رمزه.",
                    "إذا شاركت حسابك الإعلاني ويا Fermi: افتح الحسابات، بعدين الحسابات الإعلانية، اختار الحساب، افتح الشركاء، وشيل Fermi.",
                ],
                "من وكتها Fermi ما يكدر يقرا أي شي جديد من ذاك الحساب.",
            ],
        },
        {
            heading: "امسح اللي يحتفظ بيه Fermi",
            body: [
                `البياع: راسلنا من محادثة الدعم جوّه تطبيق Fermi. غيره: راسلنا على ${LEGAL_CONTACT_EMAIL} ويا رقم الموبايل أو الإيميل اللي نعرفك بيه.`,
                "نمسح بياناتك خلال 30 يوم ونرد عليك لما يخلص. نخلي بس السجلات اللي القانون يطلبها، مثل سجلات الفواتير.",
            ],
        },
    ],
};

export default function DataDeletionPage() {
    return <LegalPage en={en} ar={ar} />;
}
