// Booking content pack: copy and starter categories for salons, barbers,
// clinics, studios and any shop whose product is a time, not a parcel.
//
// Honesty: no reviews, no "fully booked" pressure, no reminder promise
// (reminders are not sent yet), no deposit. The promises are what the
// booking itself does: only times that are really free are offered, the
// minutes of every chosen service add up, nothing is paid until the visit,
// and a change or cancel is one message to the shop.
import type { ContentPack } from "./types";

export const bookingPack: ContentPack = {
    id: "booking",
    name_i18n: { ar: "حجوزات ومواعيد", en: "Bookings and appointments" },
    description_i18n: {
        ar: "صالونات وحلاقين وعيادات واستوديوهات: الزبون يحجز وكت فاضي ويدفع بالمحل.",
        en: "Salons, barbers, clinics and studios: the shopper books a free time and pays at the shop.",
    },
    match: [/salon|barber|clinic|spa|studio|appointment|booking|صالون|حلاق|عيادة|سبا|مساج|استوديو|مواعيد|حجوزات|حجز/i],
    hero: {
        headline_i18n: { ar: "موعدك جاهز بدقيقة.", en: "Your booking, ready in a minute." },
        sub_i18n: {
            ar: "اختار الخدمة والوكت اللي يناسبك، وتدفع بالمحل.",
            en: "Pick the service and a time that suits you, and pay at the shop.",
        },
        cta_label_i18n: { ar: "احجز", en: "Book" },
    },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are" },
        body_i18n: {
            ar: "محل عراقي يشتغل بالمواعيد. تحجز وكتك من هنا، وتجي بالوكت، وتدفع بعد الخدمة.",
            en: "An Iraqi shop that works by appointment. Book your time here, come at that time, and pay after the service.",
        },
    },
    about: {
        title_i18n: { ar: "وكتك محجوز إلك", en: "Your time is kept for you" },
        body_i18n: {
            ar: "نطلعلك بس الأوقات الفاضية فعلاً، وعلى طول الخدمات اللي اخترتها.",
            en: "We show only the times that are really free, long enough for the services you chose.",
        },
    },
    founder: {
        quote_i18n: {
            ar: "وكت الزبون غالي، ما نخليه ينتظر.",
            en: "A customer's time is precious; we don't keep them waiting.",
        },
        role_i18n: { ar: "صاحب المحل", en: "Owner" },
    },
    pillars: [
        {
            title_i18n: { ar: "أوقات فاضية فعلاً", en: "Times that are really free" },
            body_i18n: {
                ar: "الوكت اللي تشوفه فاضي هو فاضي، والمحجوز مشطوب.",
                en: "A time shown as free is free; booked times are struck through.",
            },
        },
        {
            title_i18n: { ar: "على طول خدماتك", en: "Fits your services" },
            body_i18n: {
                ar: "اختار أكثر من خدمة، ونحسب الوكت اللي يكفيها كلها.",
                en: "Pick more than one service and we find a time long enough for all of them.",
            },
        },
        {
            title_i18n: { ar: "تدفع بالمحل", en: "Pay at the shop" },
            body_i18n: {
                ar: "ما تدفع شي هسه. الدفع بعد الخدمة.",
                en: "Nothing to pay now. You pay after the service.",
            },
        },
    ],
    trust: [
        { ar: "أوقات فاضية فعلاً", en: "Really free times" },
        { ar: "الدفع بالمحل", en: "Pay at the shop" },
        { ar: "حجز بدقيقة", en: "Book in a minute" },
        { ar: "تغيير برسالة", en: "Change with one message" },
    ],
    faq: [
        {
            q_i18n: { ar: "شلون أحجز؟", en: "How do I book?" },
            a_i18n: {
                ar: "اختار الخدمة، بعدين اليوم والوكت، واكتب اسمك ورقمك. خلص.",
                en: "Pick the service, then the day and time, and write your name and number. That's it.",
            },
        },
        {
            q_i18n: { ar: "لازم أدفع هسه؟", en: "Do I pay now?" },
            a_i18n: {
                ar: "لا. ما تدفع شي هسه، الدفع بالمحل بعد الخدمة.",
                en: "No. Nothing is paid now; you pay at the shop after the service.",
            },
        },
        {
            q_i18n: { ar: "أكدر أغيّر أو ألغي موعدي؟", en: "Can I change or cancel my booking?" },
            a_i18n: {
                ar: "نعم، راسلنا على واتساب قبل الموعد، ونغيّره أو نلغيه.",
                en: "Yes, message us on WhatsApp before the time and we change or cancel it.",
            },
        },
    ],
    faq_orders: [
        {
            q_i18n: { ar: "إذا تأخرت على الموعد؟", en: "What if I'm late?" },
            a_i18n: {
                ar: "راسلنا من تعرف إنك راح تتأخر، ونشوف إذا نكدر نلحك أو ننقل موعدك.",
                en: "Message us as soon as you know you'll be late, and we'll see if we can still fit you in or move your time.",
            },
        },
        {
            q_i18n: { ar: "أكدر أحجز لشخص ثاني؟", en: "Can I book for someone else?" },
            a_i18n: {
                ar: "نعم، اكتب اسمه ورقمه بالحجز حتى نعرفه لمن يجي.",
                en: "Yes, write their name and number in the booking so we know them when they come.",
            },
        },
    ],
    delivery: {
        sla_i18n: { ar: "تحجز وكت فاضي وتجي بوكتك", en: "Book a free time and come at your time" },
        inspection_i18n: { ar: "تدفع بعد الخدمة", en: "Pay after the service" },
        reassurance_i18n: { ar: "ما تدفع شي هسه", en: "Nothing to pay now" },
    },
    pdp_policies: [
        {
            title_i18n: { ar: "الدفع", en: "Payment" },
            body_i18n: {
                ar: "ما تدفع شي هسه. تدفع بالمحل بعد الخدمة.",
                en: "Nothing is paid now. You pay at the shop after the service.",
            },
        },
        {
            title_i18n: { ar: "تغيير أو إلغاء", en: "Change or cancel" },
            body_i18n: {
                ar: "راسلنا على واتساب قبل الموعد، ونغيّره أو نلغيه.",
                en: "Message us on WhatsApp before the time and we change or cancel it.",
            },
        },
    ],
    pdp: {
        // Only ever shown with a real stock count, which a service does not have.
        urgency_i18n: { ar: "باقي {count} بس", en: "Only {count} left" },
        feature_title_i18n: { ar: "شنو تشمل الخدمة؟", en: "What the service includes" },
    },
    bestsellers: {
        eyebrow_i18n: { ar: "خدماتنا", en: "Our services" },
        heading_i18n: { ar: "كل الخدمات", en: "All services" },
        sub_i18n: { ar: "اختار اللي تحتاجه واحجز وكتك", en: "Pick what you need and book your time" },
    },
    spotlights: [
        { slug: "hair", name_i18n: { ar: "شعر", en: "Hair" } },
        { slug: "care", name_i18n: { ar: "عناية", en: "Care" } },
    ],
    collections: [
        {
            slug: "hair",
            title_i18n: { ar: "شعر", en: "Hair" },
            sub_i18n: { ar: "قص وتصفيف", en: "Cuts and styling" },
            cta_label_i18n: { ar: "احجز", en: "Book" },
        },
        {
            slug: "care",
            title_i18n: { ar: "عناية", en: "Care" },
            sub_i18n: { ar: "بشرة وأظافر", en: "Skin and nails" },
            cta_label_i18n: { ar: "احجز", en: "Book" },
        },
        {
            slug: "packages",
            title_i18n: { ar: "باقات", en: "Packages" },
            sub_i18n: { ar: "أكثر من خدمة بموعد واحد", en: "Several services in one visit" },
            cta_label_i18n: { ar: "احجز", en: "Book" },
        },
    ],
    tagline_i18n: { ar: "احجز وكتك، وتدفع بالمحل", en: "Book your time, pay at the shop" },
    testimonials: [],
    categories: [
        { slug: "hair", name_i18n: { ar: "شعر", en: "Hair" } },
        { slug: "care", name_i18n: { ar: "عناية", en: "Care" } },
        { slug: "packages", name_i18n: { ar: "باقات", en: "Packages" } },
    ],
    attributes: [],
};
