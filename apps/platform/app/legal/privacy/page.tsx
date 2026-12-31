import type { Metadata } from "next";
import { LegalPage, type LegalCopy } from "@/components/legal/legal-page";
import { LEGAL_CONTACT_EMAIL, PRIVACY_UPDATED_AR, PRIVACY_UPDATED_EN } from "@/lib/legal-contact";

export const metadata: Metadata = { title: "Privacy policy · Fermi" };

const en: LegalCopy = {
    title: "Privacy policy",
    updated: PRIVACY_UPDATED_EN,
    sections: [
        {
            heading: "Who we are",
            body: [
                "Fermi is an online shop and order app for sellers in Iraq. In this policy “we” means Fermi, “sellers” means the shops that use Fermi, and “shoppers” means the people who buy from them.",
            ],
        },
        {
            heading: "What we keep",
            body: [
                [
                    "Seller accounts: name, phone number, email, shop name and settings. Passwords are kept only as a secure hash by our sign-in provider.",
                    "A sign-up that was started and not finished: the WhatsApp number, the shop name, its link, what it sells and its governorate, so we can offer help on WhatsApp. We delete them within about 90 days.",
                    "What a shop runs on Fermi: products, orders, payments, expenses, and the shoppers’ names, phone numbers and delivery addresses that the seller enters or that shoppers type at checkout.",
                    "Meta ads, only when a seller links their own ad account: spend, impressions, clicks, purchases, and campaign, ad set and ad names. We only read. We never create, change, pause or start ads, never spend money, and never see payment cards.",
                    "Error reports and basic logs that keep the app working.",
                    "Visits to usefermi.com: the pages opened, what was pressed, the kind of phone, and a recording of the screen on our home and features pages, so we can fix where people get stuck. What you type is hidden in it, and the sign-up page is counted but never recorded. We keep the country and city, not your IP address, recordings are deleted after 30 days, and one cookie remembers the visit. To stop it in your browser, open usefermi.com/?visit=off once.",
                    "Fermi app for Android: each phone’s push token from Google Firebase Cloud Messaging, with the phone’s model and the app version, so new orders and order updates reach that phone. Signing out on the phone removes it from the shop.",
                    "If the Android app crashes, a crash report: the app and Android version, the phone’s model, and where in the app it failed. It holds no shopper data.",
                ],
            ],
        },
        {
            heading: "Why we use it",
            body: [
                "To run each seller’s shop and orders, show the seller their own reports (for example profit after ad spend), send the order messages the seller switched on, bill the seller’s plan, and keep the service safe. We do not sell personal data and do not use it to advertise to anyone.",
            ],
        },
        {
            heading: "Data from Meta",
            body: [
                "Ad data we read from Meta is shown only to the seller who linked that ad account, inside their own Fermi account. We do not share it with other sellers or anyone else, do not sell it, and do not use it to build profiles of people. A seller can end our access at any time in Meta’s business settings, by removing the token they made for Fermi or by removing Fermi as a partner on the ad account.",
            ],
        },
        {
            heading: "Shield",
            body: [
                "Shield helps sellers spot orders that will not be received. Shops on Fermi share how a shopper’s orders ended (delivered, refused, or no answer) under a code made from the phone number, not the number itself. A shop sees results from other shops only for a shopper who ordered from it, and only when two or more other shops know the number. It sees the score, the counts and how many shops they come from, never which shops, the name, the address or the product. When a shop is deleted, its results are deleted with it.",
            ],
        },
        {
            heading: "Who else handles it",
            body: [
                "Only services that do a job for us, and only the data that job needs:",
                [
                    "Hosting and database: Vercel and Supabase.",
                    "Email: Resend. Error reports: Sentry.",
                    "Order alerts on the Android app: Google Firebase Cloud Messaging.",
                    "WhatsApp order messages the seller switched on: Interakt.",
                    "Couriers the seller connects (such as Prime and Al-Waseet) receive the delivery details of the orders sent to them.",
                    "Reading a spoken or pasted order into a form, when the seller uses it: Google Gemini.",
                    "Visits to usefermi.com: PostHog, on servers in the European Union.",
                    "Meta, to read the seller’s own ad results, and to measure our own ads for Fermi.",
                ],
            ],
        },
        {
            heading: "How long we keep it",
            body: [
                "While the seller’s account is open. When a seller closes their account or asks us to delete their data, we delete it within 30 days, except records the law requires us to keep, such as billing records.",
            ],
        },
        {
            heading: "How we protect it",
            body: [
                "Everything travels encrypted (HTTPS). Each shop sees only its own data, apart from the Shield score above. Access tokens for Meta and couriers stay on our servers and are never shown again after they are saved.",
            ],
        },
        {
            heading: "Your choices",
            body: [
                `Sellers can see and correct their data in the app. Anyone can ask what we keep about them, or ask us to delete it: see “Delete your data” below, or email ${LEGAL_CONTACT_EMAIL}.`,
                "If this policy changes in a way that matters, we update the date above and tell sellers in the app.",
            ],
        },
    ],
};

const ar: LegalCopy = {
    title: "سياسة الخصوصية",
    updated: PRIVACY_UPDATED_AR,
    sections: [
        {
            heading: "منو احنا",
            body: [
                "Fermi تطبيق متجر وطلبات للبياعين بالعراق. بهاي السياسة «احنا» يعني Fermi، و«البياع» يعني المتجر اللي يستخدم Fermi، و«الزبون» يعني اللي يشتري منه.",
            ],
        },
        {
            heading: "شنو نحتفظ بيه",
            body: [
                [
                    "حساب البياع: الاسم، رقم الموبايل، الإيميل، اسم المتجر وإعداداته. الرمز السري ينحفظ مشفّر بس عند مزوّد تسجيل الدخول.",
                    "تسجيل بدأ وما كمل: رقم الواتساب، اسم المتجر ورابطه، شنو يبيع ومحافظته، حتى نكدر نساعد صاحبه على واتساب. نمسحها خلال 90 يوم تقريباً.",
                    "شغل المتجر على Fermi: المنتجات، الطلبات، الدفعات، المصاريف، وأسماء الزباين وأرقامهم وعناوين التوصيل اللي يدخلها البياع أو يكتبها الزبون وقت الطلب.",
                    "إعلانات ميتا، بس إذا البياع ربط حسابه الإعلاني: الصرف، الظهور، النقرات، المشتريات، وأسماء الحملات والمجموعات والإعلانات. نقرا بس. ما نسوي ولا نغيّر ولا نوقف ولا نشغّل أي إعلان، وما نصرف فلوس، وما نشوف البطاقات.",
                    "تقارير الأخطاء والسجلات البسيطة اللي تخلي التطبيق يشتغل.",
                    "زيارات usefermi.com: الصفحات اللي انفتحت، شنو انضغط بيها، نوع الموبايل، وتصوير للشاشة بالصفحة الرئيسية وصفحة الميزات، حتى نعرف وين الناس توكف ونصلّحه. اللي تكتبه ما يبيّن بالتصوير، وصفحة فتح الحساب نعدّ خطواتها بس وما نصوّرها. نحتفظ بالدولة والمدينة، مو بعنوان الإنترنت (IP)، والتصوير ينمسح بعد 30 يوم، وكوكي وحدة تتذكّر الزيارة. حتى توقفها بمتصفحك، افتح usefermi.com/?visit=off مرة وحدة.",
                    "تطبيق Fermi للأندرويد: رمز الإشعارات مال كل موبايل من Google Firebase Cloud Messaging، ويّا موديل الموبايل ونسخة التطبيق، حتى الطلبات الجديدة وتحديثاتها توصل لذاك الموبايل. تسجيل الخروج من الموبايل يشيله من المتجر.",
                    "إذا تطبيق الأندرويد انغلق فجأة بسبب خطأ: تقرير بالخطأ فيه نسخة التطبيق والأندرويد، موديل الموبايل، ووين صار الخطأ بالتطبيق. ما بيه أي بيانات زباين.",
                ],
            ],
        },
        {
            heading: "ليش نستخدمه",
            body: [
                "حتى نشغّل متجر البياع وطلباته، ونراويه تقاريره (مثل الربح بعد صرف الإعلانات)، ونرسل رسايل الطلبات اللي هو شغّلها، ونحاسبه على باقته، ونحمي الخدمة. ما نبيع البيانات الشخصية، وما نستخدمها حتى نعلن لأي واحد.",
            ],
        },
        {
            heading: "البيانات من ميتا",
            body: [
                "بيانات الإعلانات اللي نقراها من ميتا تطلع بس للبياع اللي ربط ذاك الحساب، جوّه حسابه بـ Fermi. ما ننطيها لبياع ثاني ولا لأي أحد، وما نبيعها، وما نسوي بيها ملفات عن الناس. البياع يكدر يقطع وصولنا بأي وقت من إعدادات النشاط التجاري بميتا: يشيل الرمز اللي سواه لـ Fermi، أو يشيل Fermi من شركاء الحساب الإعلاني.",
            ],
        },
        {
            heading: "الدرع",
            body: [
                "الدرع يساعد البياع يعرف الطلب اللي ما راح ينستلم. متاجر Fermi تتشارك شلون خلصت طلبات الزبون (وصل، رفض، أو ما رد) على رمز مشفّر من رقم الموبايل، مو على الرقم نفسه. المتجر يشوف نتايج المتاجر الثانية بس للزبون اللي طلب منه، وبس إذا متجرين ثانيين أو أكثر يعرفون الرقم. يشوف النقاط والأعداد ومن كم متجر، وما يعرف أي متجر، ولا الاسم ولا العنوان ولا المنتج. ولما ينمسح متجر، تنمسح نتايجه وياه.",
            ],
        },
        {
            heading: "منو غيرنا يتعامل وياها",
            body: [
                "بس خدمات تسوي شغلة النا، وبس البيانات اللي تحتاجها هاي الشغلة:",
                [
                    "الاستضافة وقاعدة البيانات: Vercel و Supabase.",
                    "الإيميل: Resend. تقارير الأخطاء: Sentry.",
                    "تنبيهات الطلبات بتطبيق الأندرويد: Google Firebase Cloud Messaging.",
                    "رسايل الواتساب للطلبات اللي البياع شغّلها: Interakt.",
                    "شركات التوصيل اللي يربطها البياع (مثل Prime والوسيط) توصلها معلومات توصيل الطلبات اللي تنرسل الها.",
                    "قراءة طلب محچي أو ملصوق وتحويله لاستمارة، لما البياع يستخدمها: Google Gemini.",
                    "زيارات usefermi.com: PostHog، على سيرفرات بالاتحاد الأوروبي.",
                    "ميتا، حتى نقرا نتايج إعلانات البياع نفسه، وحتى نقيس إعلاناتنا إحنا لـ Fermi.",
                ],
            ],
        },
        {
            heading: "شكد نحتفظ بيه",
            body: [
                "طول ما حساب البياع مفتوح. لما البياع يسد حسابه أو يطلب نمسح بياناته، نمسحها خلال 30 يوم، إلا السجلات اللي القانون يطلب نخليها، مثل سجلات الفواتير.",
            ],
        },
        {
            heading: "شلون نحميه",
            body: [
                "كلشي ينتقل مشفّر (HTTPS). كل متجر يشوف بياناته بس، غير نقاط الدرع اللي فوق. رموز الوصول مال ميتا وشركات التوصيل تبقى بسيرفراتنا وما تطلع مرة ثانية بعد ما تنحفظ.",
            ],
        },
        {
            heading: "شنو تكدر تسوي",
            body: [
                `البياع يكدر يشوف بياناته ويصلّحها من التطبيق. أي واحد يكدر يسأل شنو نحتفظ عنه، أو يطلب نمسحه: شوف «امسح بياناتك» جوّه، أو راسلنا على ${LEGAL_CONTACT_EMAIL}.`,
                "إذا تغيّرت هاي السياسة بشي مهم، نحدّث التاريخ فوق ونكول للبياعين بالتطبيق.",
            ],
        },
    ],
};

export default function PrivacyPage() {
    return <LegalPage en={en} ar={ar} />;
}
