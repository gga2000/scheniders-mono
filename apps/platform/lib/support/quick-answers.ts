/**
 * Quick answers in the Help chat: the questions merchants ask most, answered
 * in two lines with a button to the page that does it. Shown when the chat is
 * empty, and as the merchant types (best matches first), so a common question
 * is solved before it is sent. The words follow the app's own screens; a
 * change to a screen should change its answer here.
 */

export interface QuickAnswer {
    id: string;
    question: { ar: string; en: string };
    answer: { ar: string; en: string };
    /** The page that does it. */
    href: string;
    /** Words a merchant might type, in either language, already normalized. */
    words: readonly string[];
    /** Says how to pay: left out of Google Play's copy of the app (hooks/use-play-app.ts). */
    pays?: true;
}

export const QUICK_ANSWERS: readonly QuickAnswer[] = [
    {
        id: "wallet_topup",
        question: { ar: "شلون أشحن محفظتي؟", en: "How do I top up my wallet?" },
        answer: {
            ar: "من الإعدادات، «الباقة والمحفظة»: حوّل المبلغ بزين كاش أو كي كارد إلى الرقم الظاهر، وارفع صورة الوصل. نفعّل خلال ساعة بأوقات الدوام.",
            en: "In Settings, Plan & wallet: send the amount by Zain Cash or Qi Card to the number shown, then upload the receipt. We approve it within an hour during working hours.",
        },
        href: "/settings?section=billing",
        words: ["شحن", "اشحن", "محفظه", "رصيد", "وصل", "زين كاش", "كي كارد", "تحويل", "top up", "wallet", "balance", "receipt", "zain", "qi"],
        pays: true,
    },
    {
        id: "wallet_charges",
        question: { ar: "ليش ينخصم من محفظتي؟", en: "Why is money taken from my wallet?" },
        answer: {
            ar: "المحفظة تدفع الباقة الشهرية وأجور الطلبات المسلَّمة ورسائل واتساب. كل خصم مكتوب في «الباقة والمحفظة».",
            en: "The wallet pays the monthly plan, the fee on delivered orders and WhatsApp messages. Every charge is listed in Plan & wallet.",
        },
        href: "/settings?section=billing",
        words: ["خصم", "انخصم", "ينخصم", "فلوس", "اجور", "باقه", "اشتراك", "فاتوره", "charge", "charged", "fee", "plan", "invoice", "subscription"],
    },
    {
        id: "add_product",
        question: { ar: "شلون أضيف منتج؟", en: "How do I add a product?" },
        answer: {
            ar: "من المنتجات اضغط إضافة منتج: الاسم، صورة وحدة على الأقل، السعر بالدينار، والكمية بالمخزون، وبعدين احفظ.",
            en: "In Products press Add product: the name, at least one photo, the price in dinars and the quantity in stock, then save.",
        },
        href: "/products/new",
        words: ["منتج", "منتجات", "اضيف", "اضافه", "صوره", "سعر", "مخزون", "product", "item", "add", "stock", "price", "photo"],
    },
    {
        id: "team",
        question: { ar: "شلون أضيف موظف؟", en: "How do I add a staff member?" },
        answer: {
            ar: "من الإعدادات، «الفريق والصلاحيات»: ضيف الموظف واختار دوره وصلاحياته.",
            en: "In Settings, Team: invite them and choose their role and permissions.",
        },
        href: "/settings?section=team",
        words: ["موظف", "موظفين", "فريق", "صلاحيات", "صلاحيه", "دور", "حساب", "staff", "team", "employee", "invite", "permission", "role"],
    },
    {
        id: "prime",
        question: { ar: "شلون أدز الطلبات لبرايم؟", en: "How do I send orders to Prime?" },
        answer: {
            ar: "اربط برايم من صفحة برايم، وبعدها تدز الطلبات إله مباشرة بدل ملف الإكسل.",
            en: "Link Prime from the Prime page; then orders go to them directly instead of an Excel file.",
        },
        href: "/prime",
        words: ["برايم", "توصيل", "مندوب", "شركه", "اكسل", "شحن الطلب", "prime", "courier", "delivery", "excel", "driver"],
    },
    {
        id: "print_labels",
        question: { ar: "شلون أطبع ملصقات الشحن؟", en: "How do I print shipping labels?" },
        answer: {
            ar: "من «مكتب الشحن» اختار الطلبات واطبعها دفعة وحدة. شكل الملصق تغيّره من الإعدادات، «الملصق».",
            en: "On the Printing page pick the orders and print them in one batch. Change the label in Settings, Printing.",
        },
        href: "/printing",
        words: ["طباعه", "اطبع", "ملصق", "ملصقات", "ستيكر", "بوليصه", "طابعه", "print", "label", "sticker", "printer"],
    },
    {
        id: "order_status",
        question: { ar: "شلون أغيّر حالة الطلب؟", en: "How do I change an order's status?" },
        answer: {
            ar: "من صفحة الطلبات اضغط على حالة الطلب ببطاقته واختار الحالة الجديدة.",
            en: "On the Orders page press the status on the order's card and pick the new one.",
        },
        href: "/orders",
        words: ["حاله", "الطلب", "طلب", "طلبات", "مؤكد", "ملغي", "راجع", "status", "order", "orders", "cancel", "confirm", "return"],
    },
    {
        id: "store_look",
        question: { ar: "شلون أغيّر شكل متجري؟", en: "How do I change how my store looks?" },
        answer: {
            ar: "من محرر المتجر غيّر الثيم والأقسام والصور والألوان.",
            en: "In the store editor change the theme, sections, photos and colors.",
        },
        href: "/store/edit",
        words: ["متجر", "شكل", "ثيم", "تصميم", "لون", "الوان", "بانر", "موقع", "store", "theme", "design", "color", "banner", "website"],
    },
    {
        id: "blacklist",
        question: { ar: "شلون أحظر زبون مزعج؟", en: "How do I block an annoying customer?" },
        answer: {
            ar: "من الإعدادات، القائمة السوداء: ضيف رقمه، وما يكدر يطلب منك بعد.",
            en: "In Settings, Blacklist: add their number and they can no longer order from you.",
        },
        href: "/settings?section=blacklist",
        words: ["حظر", "احظر", "بلوك", "مزعج", "وهمي", "القائمه السوداء", "block", "blacklist", "ban", "fake", "spam"],
    },
    {
        id: "expense",
        question: { ar: "شلون أسجّل مصروف؟", en: "How do I record an expense?" },
        answer: {
            ar: "من المالية، «المصروفات»: اضغط إضافة مصروف. ينخصم من صافي ربحك.",
            en: "In Finances, Expenses: press Add expense. It comes off your net profit.",
        },
        href: "/finances?tab=expenses",
        words: ["مصروف", "مصاريف", "ربح", "صافي", "ماليه", "حسابات", "expense", "expenses", "profit", "finance", "cost"],
    },
    {
        id: "order_alerts",
        question: { ar: "شلون توصلني رسالة واتساب عند كل طلب جديد؟", en: "How do I get a WhatsApp message for every new order?" },
        answer: {
            ar: "من الإعدادات، تنبيهات الموظفين: ضيف رقم الموبايل وشغّل التنبيه عند الطلبات الجديدة.",
            en: "In Settings, Staff alerts: add the mobile number and turn on the alert for new orders.",
        },
        href: "/settings?section=staff-alerts",
        words: ["تنبيه", "تنبيهات", "اشعار", "اشعارات", "واتساب", "طلب جديد", "alert", "alerts", "notify", "notification", "whatsapp", "new order"],
    },
    {
        id: "order_reasons",
        question: { ar: "شلون أغيّر أسباب الإلغاء والرفض؟", en: "How do I change the cancel and reject reasons?" },
        answer: {
            ar: "من الإعدادات، «أسباب الإلغاء والرفض»: ضيف السبب أو عدّله أو احذفه.",
            en: "In Settings, Order reasons: add, edit or remove a reason.",
        },
        href: "/settings?section=order-reasons",
        words: ["سبب", "اسباب", "الغاء", "رفض", "مرفوض", "reason", "reasons", "reject", "rejection"],
    },
    {
        id: "customers",
        question: { ar: "وين أشوف زبايني وطلباتهم؟", en: "Where do I see my customers and their orders?" },
        answer: {
            ar: "من صفحة العملاء: كل زبون برقمه، واضغط عليه حتى تشوف كل طلباته.",
            en: "On the Customers page: every customer by phone number; press one to see all their orders.",
        },
        href: "/customers",
        words: ["زبون", "زبائن", "زباين", "عميل", "عملاء", "رقم الزبون", "customer", "customers", "client", "buyer"],
    },
    {
        id: "reports",
        question: { ar: "وين أشوف مبيعاتي؟", en: "Where do I see my sales?" },
        answer: {
            ar: "من صفحة التقارير: المبيعات والطلبات حسب الفترة والمدينة ومصدر الطلب، والمرتجعات.",
            en: "On the Reports page: sales and orders by period, city and order source, and returns.",
        },
        href: "/reports",
        words: ["مبيعات", "مبيع", "تقرير", "تقارير", "احصائيات", "sales", "report", "reports", "stats", "analytics"],
    },
    {
        id: "refund",
        question: { ar: "شلون أسوي استرجاع أو استبدال؟", en: "How do I refund or replace an order?" },
        answer: {
            ar: "من الطلبات افتح الطلب الواصل، واضغط «استرجاع مبلغ» أو «استبدال»، واختار القطع والسبب.",
            en: "In Orders open the delivered order, press Refund or Replace, then choose the pieces and the reason.",
        },
        href: "/orders",
        words: ["استرجاع", "استبدال", "تبديل", "ابدل", "ارجع فلوس", "refund", "replace", "exchange"],
    },
    {
        id: "returns_desk",
        question: { ar: "وين أستلم القطع الراجعة؟", en: "Where do I take returned pieces back in?" },
        answer: {
            ar: "من صفحة المرتجعات: امسح الراجع أو علّمه، وقرر كل قطعة وين تروح، والمخزون يتعدل وحده.",
            en: "On the Returns page: scan or tick what came back and choose where each piece goes; stock updates by itself.",
        },
        href: "/returns",
        words: ["راجع", "الراجعه", "مرتجع", "مرتجعات", "مكتب المرتجعات", "returned", "returns desk"],
    },
    {
        id: "bulk_price",
        question: { ar: "شلون أغيّر أسعار هواي منتجات سوه؟", en: "How do I change many prices at once?" },
        answer: {
            ar: "من المنتجات أشّر على المنتجات اللي تريدها، واضغط «تعديل السعر»، واكتب السعر الجديد.",
            en: "In Products tick the ones you want, press Update price and enter the new price.",
        },
        href: "/products",
        words: ["كل الاسعار", "اسعار كل", "اسعار", "الاسعار", "كل المنتجات", "prices", "bulk"],
    },
    {
        id: "broadcast",
        question: { ar: "شلون أدز رسالة لهواي زباين؟", en: "How do I message many customers?" },
        answer: {
            ar: "من صفحة العملاء اضغط «تحديد»، أشّر على الزباين، واضغط «رسالة واتساب».",
            en: "On the Customers page press Select, tick the customers, then press WhatsApp message.",
        },
        href: "/customers",
        words: ["رساله لكل", "رساله للزباين", "للزباين", "رساله جماعيه", "رسائل", "لكل الزباين", "كل الزبائن", "حمله", "broadcast", "message all", "campaign"],
    },
    {
        id: "offers",
        question: { ar: "شلون أسوي عرض أو خصم؟", en: "How do I make an offer or a discount?" },
        answer: {
            ar: "من صفحة العروض اضغط «عرض جديد» واتبع الخطوات.",
            en: "On the Offers page press New offer and follow the steps.",
        },
        href: "/offers",
        words: ["عرض", "عروض", "كود", "خصومات", "خصم للزباين", "offer", "discount", "coupon"],
    },
];

/**
 * Arabic as typed, folded so spellings meet: no tashkeel or tatweel, every
 * alef the same, taa marbuta as haa, alef maqsura as yaa, lower case.
 */
export function foldText(raw: string): string {
    return raw
        .toLowerCase()
        .replace(/[ً-ٰٟـ]/g, "")
        .replace(/[آأإٱ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي")
        .replace(/\s+/g, " ")
        .trim();
}

/** The answers that fit what the merchant has typed, best first; none for under two letters. */
export function matchQuickAnswers(draft: string, limit = 3, answers: readonly QuickAnswer[] = QUICK_ANSWERS): QuickAnswer[] {
    const text = foldText(draft);
    if (text.length < 2) return [];
    const tokens = text.split(" ").filter((t) => t.length >= 2);
    return answers.map((qa) => {
        const words = qa.words.filter((w) => text.includes(w)).length;
        const question = [foldText(qa.question.ar), foldText(qa.question.en)].join(" ");
        const inQuestion = tokens.filter((t) => t.length >= 3 && question.includes(t)).length;
        return { qa, score: words * 2 + inQuestion };
    })
        .filter((m) => m.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((m) => m.qa);
}
