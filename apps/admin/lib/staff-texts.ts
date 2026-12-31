import { z } from "zod";
import { OWNER_APP, WALLET_PAGE_AR } from "@/lib/owner-app-words";

/**
 * Every WhatsApp text staff send shop owners from their own phone (admin app
 * package 2, idea 25), by situation, with the built-in Iraqi wording. A super
 * admin can change a text on the WhatsApp texts page; the change is kept in
 * staff_message_texts (20261216020000) and every button reads it, falling
 * back to the wording here. Place holders are written {name} and each text
 * may use only its own.
 */

export type StaffTextGroup = "trial" | "subscription" | "risk" | "receipt";

export const STAFF_TEXT_GROUP_LABEL: Record<StaffTextGroup, { en: string; ar: string }> = {
  trial: { en: "Trial shops", ar: "متاجر التجربة" },
  subscription: { en: "Subscriptions", ar: "الاشتراكات" },
  risk: { en: "Shops at risk", ar: "متاجر بخطر" },
  receipt: { en: "Money receipts", ar: "وصولات الشحن" },
};

/** What each place holder is filled with. */
export const PLACEHOLDER_LABEL: Record<string, { en: string; ar: string; sample: string }> = {
  hello: { en: "Greeting with the shop name", ar: "التحية واسم المتجر", sample: "هلا عطور الرافدين، وياك فريق Fermi." },
  days_left: { en: "Trial days left", ar: "أيام التجربة الباقية", sample: "3" },
  amount: { en: "Amount", ar: "المبلغ", sample: "25,000 د.ع" },
  plan_price: { en: "Plan price", ar: "سعر الباقة", sample: "25,000 د.ع" },
  short: { en: "Missing in the wallet", ar: "الناقص بالمحفظة", sample: "4,000 د.ع" },
  balance: { en: "Wallet balance", ar: "رصيد المحفظة", sample: "11,000 د.ع" },
  alert_amount: { en: "Wallet alert amount", ar: "حد تنبيه المحفظة", sample: "25,000 د.ع" },
  due_day: { en: "The day the shop stops", ar: "يوم اللي يوكف بي المتجر", sample: "يوم 27 كانون الأول" },
  shop_name: { en: "Shop name", ar: "اسم المتجر", sample: "ليالي" },
  signup_link: { en: "Link that opens their sign-up", ar: "رابط يكمّل تسجيله", sample: "app.usefermi.com/signup?back=…" },
  store_link: { en: "Store link", ar: "رابط المتجر", sample: "rafidain.usefermi.com" },
};

export interface StaffTextDef {
  key: string;
  group: StaffTextGroup;
  /** The situation, as staff read it. */
  title: { en: string; ar: string };
  /** Where the button is. */
  where: { en: string; ar: string };
  body: string;
  placeholders: readonly (keyof typeof PLACEHOLDER_LABEL)[];
}

const STORE_EDITOR_AR = `${OWNER_APP.store.ar} ← ${OWNER_APP.storeEditor.ar}`;

export const STAFF_TEXTS = [
  // --- Trial track: one tip per stuck step, then the shop on track and the last day.
  {
    key: "trial.tip.first_product",
    group: "trial",
    title: { en: "Stuck: no product yet", ar: "واكف: ماكو منتج بعد" },
    where: { en: "Trials, Message about this step", ar: "التجارب، دز عن هالخطوة" },
    body: `{hello} شفنا متجرك بعده بلا منتجات. ضيف أول منتج من صفحة ${OWNER_APP.products.ar} ← ${OWNER_APP.addProduct.ar}، صورة وسعر وبس. إذا تحب نضيفهن إلك من ملف إكسل دزه إلنا هنا.`,
    placeholders: ["hello"],
  },
  {
    key: "trial.tip.store_look",
    group: "trial",
    title: { en: "Stuck: store look not set", ar: "واكف: شكل المتجر ما مرتب" },
    where: { en: "Trials, Message about this step", ar: "التجارب، دز عن هالخطوة" },
    body: `{hello} متجرك بعده بالشكل الأولي. من ${STORE_EDITOR_AR} ← ${OWNER_APP.brand.ar} حط شعارك وألوانك واضغط ${OWNER_APP.publish.ar}، تاخذ خمس دقايق ويصير متجرك يشبهك.`,
    placeholders: ["hello"],
  },
  {
    key: "trial.tip.delivery_prices",
    group: "trial",
    title: { en: "Stuck: no delivery prices", ar: "واكف: ماكو أسعار توصيل" },
    where: { en: "Trials, Message about this step", ar: "التجارب، دز عن هالخطوة" },
    body: `{hello} حتى الزبون يعرف شكد يدفع، حط أسعار التوصيل من ${STORE_EDITOR_AR} ← ${OWNER_APP.deliveryFees.ar}، وبعدها اضغط ${OWNER_APP.publish.ar}. تكدر تحط سعر لبغداد وسعر للمحافظات.`,
    placeholders: ["hello"],
  },
  {
    key: "trial.tip.first_order",
    group: "trial",
    title: { en: "Stuck: no order yet", ar: "واكف: ماكو طلب بعد" },
    where: { en: "Trials, Message about this step", ar: "التجارب، دز عن هالخطوة" },
    body: "{hello} متجرك جاهز ويستقبل طلبات. انشر رابطه {store_link} بالانستا والتيك توك والواتساب، وأي طلب يوصلك تشوفه بصفحة الطلبات. باقي من تجربتك {days_left} أيام.",
    placeholders: ["hello", "store_link", "days_left"],
  },
  {
    key: "trial.tip.courier_link",
    group: "trial",
    title: { en: "Stuck: courier not linked", ar: "واكف: شركة التوصيل مو مربوطة" },
    where: { en: "Trials, Message about this step", ar: "التجارب، دز عن هالخطوة" },
    body: `{hello} إذا تشتغل ويا برايم اربط حسابك من صفحة ${OWNER_APP.prime.ar}، وتنرسل طلباتك وتتحدث حالتها وحدها بدون نسخ ولصق.`,
    placeholders: ["hello"],
  },
  {
    key: "trial.tip.first_money",
    group: "trial",
    title: { en: "Stuck: wallet never topped up", ar: "واكف: المحفظة ما انشحنت" },
    where: { en: "Trials, Message about this step", ar: "التجارب، دز عن هالخطوة" },
    body: `{hello} تجربتك تخلص بعد {days_left} أيام. حتى يبقى متجرك شغال اشحن المحفظة من ${WALLET_PAGE_AR}، أو دزلنا صورة وصل التحويل ونضيفه خلال دقايق.`,
    placeholders: ["hello", "days_left"],
  },
  {
    key: "trial.on_track",
    group: "trial",
    title: { en: "On track: say hello", ar: "ماشي زين: سلّم عليه" },
    where: { en: "Trials, Say hello", ar: "التجارب، سلّم" },
    body: "{hello} شفنا أول طلباتك وصلت، عاشت إيدك. إذا تحتاج أي شي بالمتجر إحنا بالخدمة.",
    placeholders: ["hello"],
  },
  {
    key: "trial.ask_to_subscribe",
    group: "trial",
    title: { en: "Last day: ask to subscribe", ar: "آخر يوم: اطلب الاشتراك" },
    where: { en: "Trials, Ask to subscribe", ar: "التجارب، اطلب الاشتراك" },
    body: `{hello} اليوم آخر يوم بتجربتك. الاشتراك {plan_price} بالشهر، اشحن المحفظة من ${WALLET_PAGE_AR} حتى ما يوكف متجرك.`,
    placeholders: ["hello", "plan_price"],
  },
  // --- Someone who left the sign-up before the shop was made (lib/unfinished-signups).
  {
    key: "signup.unfinished",
    group: "trial",
    title: { en: "Left the sign-up halfway", ar: "ما كمّل التسجيل" },
    where: { en: "Trials, Didn't finish sign-up", ar: "التجارب، ما كمّلوا التسجيل" },
    body: "هلا، وياك فيرمي. محلك «{shop_name}» بعده محفوظ، باقيله خطوة وحدة ويفتح: {signup_link}\nإذا عطّلك شي، اكتبلنا هنا ونساعدك.",
    placeholders: ["shop_name", "signup_link"],
  },
  // --- Set-up call desk (lib/shop-setup).
  {
    key: "setup.store_link",
    group: "trial",
    title: { en: "Set-up call: your store link", ar: "اتصال التجهيز: رابط متجرك" },
    where: { en: "Set-up calls, Send the link", ar: "اتصالات التجهيز، دز الرابط" },
    body: "{hello} متجرك صار جاهز، هذا رابطه: {store_link}\nحطه بالبايو مال الانستا والتيك توك ودزه لزباينك. أي سؤال راسلنا هنا.",
    placeholders: ["hello", "store_link"],
  },
  // --- Subscriptions desk (lib/subscription-desk reminderLink).
  {
    key: "subscription.unpaid_locked",
    group: "subscription",
    title: { en: "Locked, month not paid", ar: "مقفول، الشهر ما اندفع" },
    where: { en: "Merchants, Subscription cards", ar: "المتاجر، بطاقات الاشتراك" },
    body: "{hello} اشتراك متجرك ما اندفع والمتجر مقفول هسه. ادفع {plan_price} حتى يرجع يشتغل، وإذا تحتاج مساعدة إحنا بالخدمة.",
    placeholders: ["hello", "plan_price"],
  },
  {
    key: "subscription.trial_unpaid",
    group: "subscription",
    title: { en: "Trial ended, not paid", ar: "التجربة خلصت وما دفع" },
    where: { en: "Merchants, Subscription cards; Shops at risk", ar: "المتاجر، بطاقات الاشتراك؛ متاجر بخطر" },
    body: "{hello} الفترة التجريبية خلصت. حتى يكمل متجرك شغله اشترك بالباقة، وإذا عندك أي سؤال إحنا بالخدمة.",
    placeholders: ["hello"],
  },
  {
    key: "subscription.renew_short",
    group: "subscription",
    title: { en: "Renews soon, wallet short", ar: "يتجدد قريب والمحفظة ناقصة" },
    where: { en: "Merchants, Subscription cards", ar: "المتاجر، بطاقات الاشتراك" },
    body: "{hello} اشتراكك يتجدد {due_day} ورصيد المحفظة ناقصه {short}. اشحن المحفظة قبلها حتى ما يوكف المتجر.",
    placeholders: ["hello", "due_day", "short"],
  },
  {
    key: "subscription.trial_ending",
    group: "subscription",
    title: { en: "Trial ends soon", ar: "التجربة تخلص قريب" },
    where: { en: "Merchants, Subscription cards", ar: "المتاجر، بطاقات الاشتراك" },
    body: "{hello} الفترة التجريبية تخلص {due_day}. تحتاج مساعدة بالاشتراك أو بأي شي بالمتجر؟",
    placeholders: ["hello", "due_day"],
  },
  {
    key: "subscription.renewal_off",
    group: "subscription",
    title: { en: "Renewal switched off", ar: "التجديد التلقائي مطفي" },
    where: { en: "Merchants, Subscription cards", ar: "المتاجر، بطاقات الاشتراك" },
    body: "{hello} التجديد التلقائي مطفي عندك، يعني الاشتراك يخلص {due_day} والمتجر يوكف. تحب نساعدك؟",
    placeholders: ["hello", "due_day"],
  },
  // --- Shops at risk, the call list (lib/shops-at-risk). A trial that ended uses subscription.trial_unpaid.
  {
    key: "risk.on_hold",
    group: "risk",
    title: { en: "On hold", ar: "موقوف" },
    where: { en: "Shops at risk, WhatsApp", ar: "متاجر بخطر، واتساب" },
    body: "{hello} متجرك موقوف هسه، ونحب نحچي وياك ونشوف شلون نكدر نساعدك. شوكت يناسبك نتصل بيك؟",
    placeholders: ["hello"],
  },
  {
    key: "risk.locked_unpaid",
    group: "risk",
    title: { en: "Locked, month not paid", ar: "مقفول، الشهر ما مدفوع" },
    where: { en: "Shops at risk, WhatsApp", ar: "متاجر بخطر، واتساب" },
    body: "{hello} متجرك مقفول هسه لأن اشتراك هذا الشهر بعده ما مدفوع. من تفتح Fermi تطلعلك شاشة الدفع وتكدر تكمله منها. إذا اكو شي صعب عليك كلنا ونساعدك.",
    placeholders: ["hello"],
  },
  {
    key: "risk.no_orders",
    group: "risk",
    title: { en: "No orders in 30 days", ar: "ماكو طلبات من 30 يوم" },
    where: { en: "Shops at risk, WhatsApp", ar: "متاجر بخطر، واتساب" },
    body: "{hello} شفنا متجرك هادئ هالفترة وحبينا نسأل عليك. بشنو تحتاج مساعدة: المنتجات، شكل المتجر، لو التوصيل؟ كلنا ونشوفها وياك.",
    placeholders: ["hello"],
  },
  {
    key: "risk.wallet_empty",
    group: "risk",
    title: { en: "Wallet empty", ar: "المحفظة فارغة" },
    where: { en: "Shops at risk, WhatsApp", ar: "متاجر بخطر، واتساب" },
    body: `{hello} رصيد محفظتك خلص. تكدر تشحنها من ${WALLET_PAGE_AR}، وإذا تحتاج مساعدة بالشحن إحنا وياك.`,
    placeholders: ["hello"],
  },
  {
    key: "risk.wallet_low",
    group: "risk",
    title: { en: "Wallet under its alert amount", ar: "المحفظة تحت حد التنبيه" },
    where: { en: "Shops at risk, WhatsApp", ar: "متاجر بخطر، واتساب" },
    body: `{hello} رصيد محفظتك {balance}، أقل من حد التنبيه {alert_amount}. تكدر تشحنها من ${WALLET_PAGE_AR}، وإذا تحتاج مساعدة إحنا وياك.`,
    placeholders: ["hello", "balance", "alert_amount"],
  },
  // --- Money desk, a message to the shop about its receipt (lib/receipt-questions).
  {
    key: "receipt.amount",
    group: "receipt",
    title: { en: "Receipt amount does not match", ar: "مبلغ الوصل ما يطابق" },
    where: { en: "Payments, message to the shop", ar: "المدفوعات، رسالة للمتجر" },
    body: "هلا، وياك فيرمي. وصلنا وصل التحويل بمبلغ {amount}، بس المبلغ اللي وصل لحسابنا مو نفسه. تكدر تتأكد من المبلغ اللي حولته وتدزلنا صورة الوصل؟",
    placeholders: ["amount"],
  },
  {
    key: "receipt.unclear",
    group: "receipt",
    title: { en: "Receipt photo not clear", ar: "صورة الوصل مو واضحة" },
    where: { en: "Payments, message to the shop", ar: "المدفوعات، رسالة للمتجر" },
    body: "هلا، وياك فيرمي. وصلنا وصل التحويل بمبلغ {amount}، بس الصورة مو واضحة. تكدر تدزلنا صورة أوضح حتى نضيف الرصيد بسرعة؟",
    placeholders: ["amount"],
  },
  {
    key: "receipt.not_found",
    group: "receipt",
    title: { en: "Transfer not found", ar: "التحويل ما لكيناه" },
    where: { en: "Payments, message to the shop", ar: "المدفوعات، رسالة للمتجر" },
    body: "هلا، وياك فيرمي. وصلنا طلب الشحن بمبلغ {amount}، بس ما لكينا التحويل بحسابنا لحد هسه. تكدر تتأكد منه وتدزلنا رقم العملية؟",
    placeholders: ["amount"],
  },
] as const satisfies readonly StaffTextDef[];

export type StaffTextKey = (typeof STAFF_TEXTS)[number]["key"];

const DEFS: ReadonlyMap<string, StaffTextDef> = new Map(STAFF_TEXTS.map((d) => [d.key, d]));

/** The texts staff changed, by key, as the database keeps them. */
export type StaffTextOverrides = Readonly<Record<string, string>>;

export const staffTextRowSchema = z.object({
  key: z.string(),
  body: z.string(),
  updated_by_email: z.string().nullable(),
  updated_at: z.string(),
});
export const staffTextRowsSchema = z.array(staffTextRowSchema);
export type StaffTextRow = z.infer<typeof staffTextRowSchema>;

/** The wording a button sends: the changed text, else the built-in one. */
export function staffTextBody(key: StaffTextKey, overrides: StaffTextOverrides = {}): string {
  const def = DEFS.get(key);
  return overrides[key] ?? def?.body ?? "";
}

const PLACEHOLDER = /\{([a-z_]+)\}/g;

/** The text with its place holders filled; a holder with no value is dropped with the space before it. */
export function fillStaffText(body: string, values: Readonly<Record<string, string>>): string {
  return body
    .replace(PLACEHOLDER, (_, name: string) => values[name] ?? "\u0000")
    .replace(/\s*\u0000/g, "")
    .trim();
}

/** The place holders a text uses that its situation does not offer, and any `{` or `}` left over. */
export function badPlaceholders(key: string, body: string): string[] {
  const def = DEFS.get(key);
  const allowed = new Set<string>(def?.placeholders ?? []);
  const bad = [...body.matchAll(PLACEHOLDER)].map((m) => m[1]).filter((name) => !allowed.has(name));
  const stray = body.replace(PLACEHOLDER, "");
  if (/[{}]/.test(stray)) bad.push("{ }");
  return [...new Set(bad)];
}

/** What the save route accepts: a known key, and a text that uses only its own place holders. Empty puts the built-in text back. */
export const staffTextSaveSchema = z
  .object({ key: z.string(), body: z.string().max(1000) })
  .superRefine((v, ctx) => {
    if (!DEFS.has(v.key)) ctx.addIssue({ code: "custom", message: "Unknown text", path: ["key"] });
    const bad = badPlaceholders(v.key, v.body);
    if (bad.length > 0) ctx.addIssue({ code: "custom", message: `Unknown place holder: ${bad.join(", ")}`, path: ["body"] });
  });

/** The greeting every text starts with, as the subscription desk writes it. */
export function helloLine(shopName: string | null | undefined): string {
  const name = shopName?.trim();
  return `هلا${name ? ` ${name}` : ""}، وياك فريق Fermi.`;
}
