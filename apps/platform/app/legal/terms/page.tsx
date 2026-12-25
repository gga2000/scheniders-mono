import type { Metadata } from "next";
import { LegalPage, type LegalCopy } from "@/components/legal/legal-page";
import { LEGAL_CONTACT_EMAIL, TERMS_UPDATED_AR, TERMS_UPDATED_EN } from "@/lib/legal-contact";

export const metadata: Metadata = { title: "Terms of use · Fermi" };

const en: LegalCopy = {
    title: "Terms of use",
    updated: TERMS_UPDATED_EN,
    sections: [
        {
            heading: "1. Who we are",
            body: [
                "Fermi is a shop and order app for sellers in Iraq, based in Zayouna, Baghdad. In these terms “we” means Fermi, “you” means the owner of a shop that uses Fermi, and “shopper” means someone who buys from your shop.",
                "When you open a shop on Fermi, you agree to these terms.",
            ],
        },
        {
            heading: "2. Your account",
            body: [
                [
                    "Enter correct details: your name, mobile number, email and shop name.",
                    "You are responsible for your account and for everyone you add to your team. Keep your password safe and give it to no one.",
                    "If you think someone got into your account, message us right away.",
                ],
            ],
        },
        {
            heading: "3. The free trial",
            body: [
                [
                    "The trial is 7 days on the full Team plan, with no order limit and nothing to pay.",
                    "Automatic WhatsApp messages in the trial are on us, up to 200.",
                    "Each seller gets one trial. We compare mobile numbers, emails, courier accounts and customers to see whether you already had a shop with us.",
                    "If the trial ends and you have not subscribed, the plan’s tools lock. You can still see, ship, print and export your orders, and take 50 more. No order is deleted.",
                ],
            ],
        },
        {
            heading: "4. Plans and prices",
            body: [
                [
                    "Start: 9,000 IQD a month, and 55 IQD for each delivered order.",
                    "Team: 25,000 IQD a month, and 55 IQD for each delivered order.",
                    "Business: 89,000 IQD a month, and 40 IQD for each delivered order.",
                ],
                [
                    "A month is 30 days, and is paid from your wallet at its start.",
                    "The order fee is only for an order that reached the shopper. Returned and cancelled orders cost nothing.",
                    "If you change an order from delivered to not delivered, its fee goes back to your wallet, unless the courier has recorded it as delivered.",
                    "Each automatic WhatsApp message that reaches the shopper costs 30 IQD for a confirmation, a reminder or a delivery update, and 80 IQD for a discount offer.",
                    "Extras, such as a till branch or a WhatsApp message in your own words, show their price before you confirm.",
                    "If a price changes, we tell you 30 days before. The new price starts at your next renewal, not mid-month.",
                ],
            ],
        },
        {
            heading: "5. Wallet and payment",
            body: [
                [
                    "You transfer the amount and upload the receipt. Our team checks it and adds the amount that reached us to your wallet.",
                    "If your balance runs out, orders carry on as usual. The fees are counted and taken from your next top-up.",
                    "If your balance does not cover the plan on renewal day, the plan’s tools lock until you pay. Your orders and data stay.",
                ],
            ],
        },
        {
            heading: "6. Changing plan or stopping",
            body: [
                [
                    "A bigger plan starts right away, and you pay only the difference for the rest of the month. A smaller plan starts at your next renewal.",
                    "You can stop your subscription in any month. Message us in the support chat and we switch renewal off, so no new month is charged.",
                    "What happens to your money when you stop is in the refund policy.",
                ],
            ],
        },
        {
            heading: "7. Your data",
            body: [
                [
                    "Your data is yours. You can download your orders, customers and products as an Excel file at any time.",
                    "How we keep data and who sees it is in the privacy policy.",
                    "If you want your data deleted, message us and we delete it within 30 days, except records the law requires us to keep, such as invoices.",
                    "Shield scores a shopper from how orders ended in every shop on Fermi: delivered, refused, or no answer. It works on a code made from the phone number, and shows other shops only the score and the counts, for a shopper who ordered from them. They do not see your shop’s name or your products. Use it to decide how to confirm an order, never to insult a shopper or publish anything about them.",
                ],
            ],
        },
        {
            heading: "8. You and your shoppers",
            body: [
                [
                    "You are the seller. The product, its price, its quality, its delivery and its return are between you and the shopper.",
                    "Write correct details about your products and prices, and keep to the return policy you show in your shop.",
                    "Use shoppers’ numbers only for their orders. Do not sell them or give them to anyone.",
                    "Do not send unwanted messages, and stop messaging any shopper who asks you to.",
                ],
            ],
        },
        {
            heading: "9. What is not allowed",
            body: [
                "You may not sell on Fermi:",
                [
                    "Anything Iraqi law forbids",
                    "Fake goods sold as real",
                    "Medicine without a licence",
                    "Weapons or drugs",
                ],
                "You also may not try to get into another shop’s data, disrupt the service, or make fake orders.",
            ],
        },
        {
            heading: "10. Closing a shop",
            body: [
                "If a shop breaks these terms, we can stop it. We tell you why and give you a chance to fix it, unless it is serious or harms people. Even if your shop is stopped, you can ask for a copy of your data.",
            ],
        },
        {
            heading: "11. Faults and responsibility",
            body: [
                [
                    "We work to keep Fermi running, but we cannot promise it never stops.",
                    "Shield scores and other alerts help you decide. The final decision is yours.",
                    "Couriers, WhatsApp and Meta are not our services, and we are not responsible for their faults.",
                    "If we cause you a loss, the most we pay is what you paid us in the last 3 months.",
                ],
            ],
        },
        {
            heading: "12. Changes and law",
            body: [
                [
                    "If something important in these terms changes, we tell you in the app before it starts.",
                    "These terms follow Iraqi law, and the courts of Baghdad decide any dispute.",
                ],
            ],
        },
        {
            heading: "13. Contact us",
            body: [
                `In the support chat inside the app, or at ${LEGAL_CONTACT_EMAIL}.`,
            ],
        },
    ],
};

const ar: LegalCopy = {
    title: "شروط الاستخدام",
    updated: TERMS_UPDATED_AR,
    sections: [
        {
            heading: "1. منو احنا",
            body: [
                "فيرمي تطبيق متجر وطلبات للبياعين بالعراق، ومكانه بغداد، زيونة. بهاي الشروط «احنا» يعني فيرمي، و«انت» يعني صاحب المتجر اللي يستخدم فيرمي، و«الزبون» يعني اللي يشتري من متجرك.",
                "لما تفتح متجر على فيرمي، انت موافق على هاي الشروط.",
            ],
        },
        {
            heading: "2. حسابك",
            body: [
                [
                    "دخّل معلومات صحيحة: اسمك، رقم موبايلك، إيميلك، واسم متجرك.",
                    "انت مسؤول عن حسابك وعن كل شخص تضيفه لفريقك. احفظ الرمز السري ولا تنطيه لأحد.",
                    "إذا شكيت إن أحد دخل على حسابك، راسلنا على طول.",
                ],
            ],
        },
        {
            heading: "3. التجربة المجانية",
            body: [
                [
                    "التجربة 7 أيام على باقة فريق كاملة، بلا حد للطلبات وبدون أي دفع.",
                    "رسائل الواتساب التلقائية بالتجربة علينا، لحد 200 رسالة.",
                    "كل تاجر إله تجربة وحدة. نقارن أرقام الموبايل والإيميل وحساب التوصيل والزباين حتى نعرف إذا عندك متجر سابق ويانا.",
                    "إذا خلصت التجربة وما اشتركت، أدوات الباقة تنقفل. تبقى تشوف طلباتك وتشحنها وتطبعها وتصدّرها، وتكدر تستقبل 50 طلب بعد. ولا طلب ينمسح.",
                ],
            ],
        },
        {
            heading: "4. الباقات والأسعار",
            body: [
                [
                    "بداية: 9,000 د.ع بالشهر، و55 د.ع على كل طلب واصل.",
                    "فريق: 25,000 د.ع بالشهر، و55 د.ع على كل طلب واصل.",
                    "أعمال: 89,000 د.ع بالشهر، و40 د.ع على كل طلب واصل.",
                ],
                [
                    "الشهر عدنا 30 يوم، وينخصم من محفظتك بأوله.",
                    "أجرة الطلب على الطلب اللي وصل للزبون بس. الراجع والملغي عليهم صفر.",
                    "إذا بدّلت حالة طلب من واصل إلى غير واصل، ترجع أجرته لمحفظتك، إلا إذا شركة التوصيل مسجّلة إنه وصل.",
                    "كل رسالة واتساب تلقائية توصل للزبون: 30 د.ع للتأكيد والتذكير وتحديث التوصيل، و80 د.ع لعرض الخصم.",
                    "الإضافات، مثل فرع كاشير أو رسالة واتساب بكلامك، سعرها يطلع إلك قبل لا تأكد.",
                    "إذا تغيّر سعر، نكولك قبلها بـ 30 يوم، والسعر الجديد يبدي من تجديدك الجاي، مو بنص الشهر.",
                ],
            ],
        },
        {
            heading: "5. المحفظة والدفع",
            body: [
                [
                    "تحوّل المبلغ وترفع صورة الوصل، والفريق يتأكد منه ويضيف لمحفظتك المبلغ اللي وصلنا.",
                    "إذا رصيدك ما يكفي، الطلبات تمشي عادي، والأجور تنحسب عليك وتنخصم من أول شحن.",
                    "إذا رصيدك ما يكفي للاشتراك بيوم التجديد، أدوات الباقة تنقفل لحد ما تدفع. طلباتك وبياناتك تبقى.",
                ],
            ],
        },
        {
            heading: "6. تغيير الباقة أو التوقف",
            body: [
                [
                    "الباقة الأكبر تبدي على طول، وتدفع بس فرق باقي الشهر. الباقة الأصغر تبدي من التجديد الجاي.",
                    "تكدر توقف اشتراكك بأي شهر. راسلنا من محادثة الدعم ونوقف التجديد، وما ينخصم منك شهر جديد.",
                    "شنو يصير بالفلوس لما توقف: شوف سياسة الاسترجاع.",
                ],
            ],
        },
        {
            heading: "7. بياناتك",
            body: [
                [
                    "بياناتك ملكك. تنزّل طلباتك وزباينك ومنتجاتك ملف Excel بأي وقت.",
                    "شلون نحفظ البيانات ومنو يشوفها مكتوب بسياسة الخصوصية.",
                    "إذا تريد نمسح بياناتك، راسلنا ونمسحها خلال 30 يوم، إلا السجلات اللي القانون يطلب نخليها، مثل الفواتير.",
                    "الدرع يحسب نقاط الزبون من نتايج الطلبات بكل المتاجر على فيرمي: وصل، رفض، أو ما رد. يشتغل على رمز مشفّر من رقم الموبايل، والمتاجر الثانية تشوف النتيجة والأعداد بس، وللزبون اللي طلب منها بس. ما تشوف اسم متجرك ولا منتجاتك. استخدمه حتى تقرر شلون تأكد الطلب، مو حتى تهين الزبون أو تنشر عنه.",
                ],
            ],
        },
        {
            heading: "8. شغلك ويا زباينك",
            body: [
                [
                    "انت البايع. المنتج وسعره وجودته وتوصيله وإرجاعه بينك وبين الزبون.",
                    "اكتب معلومات صحيحة عن منتجاتك وأسعارك، والتزم بسياسة الإرجاع اللي تعرضها بمتجرك.",
                    "استخدم أرقام الزباين لطلباتهم بس. لا تبيعها ولا تنطيها لأحد.",
                    "لا تدز رسائل مزعجة، ووقف الرسائل عن أي زبون يطلب هالشي.",
                ],
            ],
        },
        {
            heading: "9. شنو ممنوع",
            body: [
                "ممنوع تبيع على فيرمي:",
                [
                    "أي شي يمنعه القانون العراقي",
                    "بضاعة مقلدة على إنها أصلية",
                    "أدوية بدون إجازة",
                    "أسلحة أو مخدرات",
                ],
                "وممنوع تحاول تدخل على بيانات متجر ثاني، أو تعطل الخدمة، أو تسوي طلبات وهمية.",
            ],
        },
        {
            heading: "10. إيقاف المتجر",
            body: [
                "إذا متجر خالف هاي الشروط، نكدر نوقفه. نكولك السبب وننطيك فرصة تصلحه، إلا إذا الموضوع خطير أو بيه ضرر على الناس. حتى لو توقف متجرك، تكدر تطلب نسخة من بياناتك.",
            ],
        },
        {
            heading: "11. الأعطال والمسؤولية",
            body: [
                [
                    "نشتغل حتى فيرمي يبقى شغال، بس ما نكدر نضمن إنه ما يوقف ولا مرة.",
                    "نقاط الدرع وباقي التنبيهات تساعدك تقرر. القرار الأخير إلك.",
                    "شركات التوصيل والواتساب وميتا خدمات مو مالتنا، وما نتحمل أعطالها.",
                    "إذا صار ضرر بسببنا، أقصى شي ندفعه هو اللي دفعته إلنا بآخر 3 أشهر.",
                ],
            ],
        },
        {
            heading: "12. تغيير الشروط والقانون",
            body: [
                [
                    "إذا تغيّر شي مهم بهاي الشروط، نكولك بالتطبيق قبل لا يبدي.",
                    "هاي الشروط تمشي على القانون العراقي، ومحاكم بغداد تحكم بأي خلاف.",
                ],
            ],
        },
        {
            heading: "13. تواصل ويانا",
            body: [
                `من محادثة الدعم جوّه التطبيق، أو على ${LEGAL_CONTACT_EMAIL}.`,
            ],
        },
    ],
};

export default function TermsPage() {
    return <LegalPage en={en} ar={ar} />;
}
