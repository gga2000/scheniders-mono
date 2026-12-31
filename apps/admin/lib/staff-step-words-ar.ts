import { staffActionText } from "@/lib/staff-actions";
import { countAr, formatMonth, iqdAr, type ArabicCount } from "@/lib/format";
import { changeTitle } from "@/lib/shop-timeline";

/*
 * What a staff step did, in Iraqi Arabic, for the bell's list of what
 * happened: the same steps as TEAM_WORDS in lib/staff-actions.ts
 * (staff-step-words-ar.test.ts keeps the two lists the same), and the shop
 * window's own Arabic words for the steps on a shop.
 */
export const TEAM_WORDS_AR: Readonly<Record<string, string>> = {
  add_note: "كتب ملاحظة",
  convert_lead: "حوّل عميل محتمل لمتجر",
  build_store_for_lead: "سوى متجر لعميل محتمل",
  delete_lead: "مسح عميل محتمل",
  reassign_lead: "نقل عميل محتمل لموظف ثاني",
  import_leads: "استورد عملاء محتملين",
  import_products: "استورد منتجات",
  import_product_images: "ضاف صور المنتجات المستوردة",
  bulk_leads: "غيّر كم عميل محتمل سوة",
  export_data: "نزّل قائمة",
  approve_topup_request: "وافق على وصل",
  reject_topup_request: "رفض وصل",
  support_reply: "رد على محادثة",
  update_settings: "غيّر إعدادات التطبيق",
  grant_admin_access: "انطى زميل دخول للتطبيق",
  remove_admin_access: "شال دخول زميل للتطبيق",
  alert_device_added: "شغّل تنبيهات الموبايل على جهاز",
  update_commission_config: "غيّر قواعد العمولات",
  staff_pay_marked_paid: "علّم راتب موظف مدفوع",
  staff_pay_paid_undone: "شال علامة مدفوع من راتب موظف",
  link_prime: "ربط متجر ببرايم",
  save_merchant_view: "حفظ عرض للمتاجر",
  delete_merchant_view: "مسح عرض للمتاجر",
  reveal_customer_phone: "شاف رقم زبون كامل",
  customer_same_person: "جمع زبونين لأن هم نفس الشخص",
  customer_same_person_undone: "فصل زبونين انجمعوا باليد",
  status_part_off: "وكف مراقبة جزء بحالة النظام",
  plan_change_saved: "غيّر الباقات والأسعار",
  plan_change_undone: "رجّع تغيير بالباقات والأسعار",
  tool_try_on: "خلّى متجر يجرب أداة",
  tool_try_end: "خلّص تجربة متجر لأداة",
  shop_message_try: "دز رسالة مجموعة لموبايله أول",
  shop_message_sent: "دز رسالة لمجموعة متاجر",
  paying_goal_set: "حدد هدف المتاجر الدافعة",
  staff_task_given: "انطى شغلة",
  staff_task_done: "خلّص شغلة",
  staff_task_reopened: "رجّع شغلة للقائمة",
  staff_task_cancelled: "سحب شغلة",
  staff_repeat_added: "ضاف شغلة تتكرر",
  staff_repeat_ended: "وكف شغلة تتكرر",
  setup_call_started: "بدا اتصال تجهيز",
  setup_call_finished: "خلّص اتصال تجهيز",
  money_day_closed: "سدّ حساب اليوم",
  receipt_reader_set: "غيّر طريقة قراءة الوصولات",
  receipt_added_by_itself: "وصل انضاف وحده",
  receipt_second_look: "راجع وصل انضاف وحده",
  setup_delivery_prices: "حدد أسعار التوصيل لمتجر جديد",
  status_part_on: "رجّع مراقبة جزء بحالة النظام",
  status_test_alert: "دز تنبيه تجربة",
  support_view_end: "خلّص مشاهدة المتجر مثل التاجر",
  shop_exit_reason: "كتب ليش طلع متجر",
  signup_start_dismissed: "شال شخص من قائمة اللي ما كمّلوا التسجيل",
  signup_start_messaged: "راسل شخص ما كمّل التسجيل",
  signup_start_restored: "رجّع شخص لقائمة اللي ما كمّلوا التسجيل",
  staff_text_change: "غيّر نص واتساب",
  trial_reminder_switch: "شغّل أو طفى تذكير تجربة",
};

const LEADS_AR: ArabicCount = { one: "عميل محتمل", two: "عميلين محتملين", few: "عملاء محتملين" };
const INDUSTRY_CHANGE_AR: Readonly<Record<string, string>> = {
  added: "ضاف مجال",
  removed: "شال مجال",
  switched_off: "طفى مجال",
  moved: "غيّر مكان مجال",
  edited: "عدّل مجال",
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
const named = (words: string, name: string | null) => (name ? `${words}: ${name}` : words);

/** staffActionText in Arabic. A step with no Arabic words yet keeps its English ones, never a code. */
export function staffStepTextAr(action: string, details: Record<string, unknown> | null): string {
  if (action === "delete_shop") {
    const number = typeof details?.shop_number === "number" ? ` #${details.shop_number}` : "";
    return named(`مسح متجر${number} نهائياً`, text(details?.shop_name));
  }
  if (action === "bulk_leads" && typeof details?.changed === "number") {
    const leads = countAr(details.changed, LEADS_AR);
    if (details.action === "delete") return `مسح ${leads}`;
    if (details.action === "change_status") return `غيّر حالة ${leads}`;
    return `غيّر ${leads}`;
  }
  if (action === "staff_pay_marked_paid" || action === "staff_pay_paid_undone") {
    const person = text(details?.person);
    const month = text(details?.month);
    const amount = details?.amount_iqd;
    if (person && month && typeof amount === "number") return `${TEAM_WORDS_AR[action]}: ${person}، ${formatMonth(month, true, "ar")}، ${iqdAr(amount)}`;
  }
  if (action === "edit_lead") return named("عدّل عميل محتمل", text(details?.merchant_name));
  if (action === "delete_lead" || action === "reassign_lead") return named(TEAM_WORDS_AR[action], text(details?.merchant_name));
  if (action === "update_settings" && details?.setting === "industries") {
    const change = text(details.change);
    const words = change ? INDUSTRY_CHANGE_AR[change] : undefined;
    if (words) return named(words, text(details.name));
  }
  if (Object.hasOwn(TEAM_WORDS_AR, action)) return TEAM_WORDS_AR[action];
  const words = changeTitle(action, details, "ar");
  return words && /[\u0600-\u06FF]/.test(words) ? words : staffActionText(action, details);
}

/** The first word of a step, "he did", as it is told to the person who did it: "you did". */
const YOU_DID: Readonly<Record<string, string>> = {
  اتصل: "اتصلت",
  استلم: "استلمت",
  استورد: "استوردت",
  انطى: "انطيت",
  بدا: "بديت",
  تواصل: "تواصلت",
  جمع: "جمعت",
  حدد: "حددت",
  حفظ: "حفظت",
  حوّل: "حوّلت",
  خلّص: "خلّصت",
  خلّى: "خلّيت",
  دز: "دزيت",
  راجع: "راجعت",
  راسل: "راسلت",
  ربط: "ربطت",
  رجّع: "رجّعت",
  رد: "رديت",
  رفض: "رفضت",
  سأل: "سألت",
  سحب: "سحبت",
  سدّ: "سدّيت",
  سوى: "سويت",
  شاف: "شفت",
  شال: "شلت",
  شغّل: "شغّلت",
  ضاف: "ضفت",
  طفى: "طفيت",
  عدّل: "عدّلت",
  علّم: "علّمت",
  غيّر: "غيّرت",
  فتح: "فتحت",
  فصل: "فصلت",
  كتب: "كتبت",
  مسح: "مسحت",
  نزّل: "نزّلت",
  نقل: "نقلت",
  وافق: "وافقت",
  وكف: "وكّفت",
};

/** The steps with a second verb inside. */
const YOU_DID_WHOLE: Readonly<Record<string, string>> = {
  claim_topup_request: "بديت تدقق وصل دفع",
  trial_reminder_switch: "شغّلت أو طفيت تذكير تجربة",
};

/**
 * The same step told to the person who took it, for the list of their own
 * work: there "رد على محادثة" reads as an order to go and reply. A step told
 * without a "he", such as "انضافت فلوس", stays as it is.
 */
export function ownStepTextAr(action: string, details: Record<string, unknown> | null): string {
  if (Object.hasOwn(YOU_DID_WHOLE, action)) return YOU_DID_WHOLE[action];
  const words = staffStepTextAr(action, details);
  const verb = words.split(" ", 1)[0];
  return Object.hasOwn(YOU_DID, verb) ? YOU_DID[verb] + words.slice(verb.length) : words;
}
