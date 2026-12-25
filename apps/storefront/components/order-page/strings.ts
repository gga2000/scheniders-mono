import type { I18nString } from "@scheniders/shared";
import type { ExchangeReason, ProblemKind, ShopperCancelCode, ShopperRequestKind } from "@scheniders/shared/order-page";
import type { OrderPageError } from "@/lib/order-page-view";

// Every word of the shopper's own order page, in the store's Iraqi voice
// (app/shopper-voice.test.ts holds it to that).

export const S = {
  heading: { ar: "طلبك", en: "Your order" },
  orderNumber: { ar: "رقم الطلب", en: "Order number" },
  yourOrders: { ar: "طلباتك", en: "Your orders" },

  // The open order
  oneStep: { ar: "وصلنا طلبك، بعد خطوة", en: "We got your order, one step left" },
  oneStepBody: { ar: "شوف رقمك وعنوانك، وأكّد إذا صحيحة.", en: "Check your number and address, then confirm." },
  yourPhone: { ar: "رقمك", en: "Your number" },
  yourAddress: { ar: "عنوانك", en: "Your address" },
  payAtDoor: { ar: "تدفع عند الباب", en: "You pay at the door" },
  confirm: { ar: "معلوماتي صحيحة، أكّد", en: "My details are right, confirm" },
  mayCall: { ar: "إذا احتجنا شي، نتصل بيك.", en: "If we need anything, we call you." },
  confirmed: { ar: "أكّدت معلوماتك", en: "You confirmed your details" },
  confirmedBody: { ar: "دا نجهّز طلبك. إذا احتجنا شي، نتصل بيك.", en: "We are preparing it. If we need anything, we call you." },
  stillHere: { ar: "طلبك بعده يمنا", en: "Your order is still with us" },
  editUntil: { ar: "تكدر تعدّله لحد ما ينجهز.", en: "You can change it until it is packed." },
  change: { ar: "عدّل طلبك", en: "Change your order" },
  changeAddress: { ar: "غيّر العنوان", en: "Change the address" },
  changePhone: { ar: "غيّر الرقم", en: "Change the number" },
  swap: { ar: "بدّل القياس أو اللون", en: "Change size or color" },
  add: { ar: "ضيف قطعة", en: "Add a piece" },
  addNote: { ar: "بنفس التوصيل", en: "Same delivery" },
  cancel: { ar: "ألغي الطلب", en: "Cancel the order" },

  // On the road
  onTheWay: { ar: "طلبك بالطريق", en: "Your order is on the way" },
  notHome: { ar: "ما راح تكون بالبيت؟", en: "Not going to be home?" },
  otherDay: { ar: "وصّله يوم ثاني", en: "Deliver another day" },
  otherPerson: { ar: "يستلمه غيري", en: "Someone else receives it" },
  driverNote: { ar: "ملاحظة للمندوب", en: "A note for the driver" },

  // The door
  door: { ar: "كارت الباب", en: "Door card" },
  doorNote: { ar: "افتحه من يوصل المندوب", en: "Open it when the driver arrives" },
  doorPay: { ar: "تدفع للمندوب", en: "Pay the driver" },
  doorPaid: { ar: "طلبك مدفوع، ما تدفع شي", en: "Your order is paid, nothing to pay" },
  doorBack: { ar: "المندوب يرجعلك", en: "The driver gives you back" },
  doorNothingMore: { ar: "ولا دينار فوكاها", en: "Not a dinar more" },
  doorInside: { ar: "شنو بالعلبة", en: "In the box" },
  doorAllowed: { ar: "المتجر موافق على", en: "The shop agrees to" },
  doorOpen: { ar: "تفتح العلبة وتتأكد قبل ما تدفع", en: "Open the box and check before you pay" },
  doorExchange: { ar: "تبدّل خلال {time} من الاستلام", en: "Exchange within {time} of delivery" },
  doorWrong: { ar: "الطلب مو مثل الصورة", en: "It is not like the photo" },

  // After delivery
  exchange: { ar: "بدّل قطعة", en: "Exchange a piece" },
  exchangeNote: { ar: "بدون ما تتصل", en: "No call needed" },
  problem: { ar: "اكو شي غلط", en: "Something is wrong" },
  problemNote: { ar: "يوصل للمتجر مباشرة", en: "Goes straight to the shop" },

  // Receipt
  receipt: { ar: "تفاصيل الطلب", en: "Order details" },
  delivery: { ar: "التوصيل", en: "Delivery" },
  free: { ar: "مجاني", en: "Free" },
  discount: { ar: "الخصم", en: "Discount" },
  oldPiece: { ar: "قيمة القطعة القديمة", en: "The old piece's value" },
  adjustment: { ar: "تعديل من المتجر", en: "Changed by the shop" },
  total: { ar: "المجموع", en: "Total" },
  totalPaid: { ar: "المجموع (مدفوع)", en: "Total (paid)" },

  // Requests
  requests: { ar: "رسائلك للمتجر", en: "Your messages to the shop" },
  open: { ar: "وصلت للمتجر، ننتظر الرد", en: "The shop has it, waiting for an answer" },
  done: { ar: "المتجر وافق", en: "The shop agreed" },
  declined: { ar: "المتجر ما كدر", en: "The shop could not" },
  answered: { ar: "المتجر رد عليك", en: "The shop answered" },

  // Read-only and nothing here
  viewOnly: { ar: "حتى تعدّل طلبك، افتح الصفحة من الموبايل اللي طلبت بيه، أو اطلب رابطها من المتجر.", en: "To change your order, open this page on the phone you ordered with, or ask the shop for its link." },
  none: { ar: "ماكو طلب مفتوح على هذا الموبايل", en: "No order is open on this phone" },
  noneBody: { ar: "افتحها من الموبايل اللي طلبت بيه، أو اطلب رابطها من المتجر. وتكدر تتبّع طلبك برقمك.", en: "Open it on the phone you ordered with, or ask the shop for its link. You can also track your order with your number." },
  track: { ar: "تتبّع طلبك", en: "Track your order" },
  whatsapp: { ar: "راسل المتجر واتساب", en: "Message the shop on WhatsApp" },

  // Forms
  governorate: { ar: "المحافظة", en: "Governorate" },
  pickGovernorate: { ar: "اختار المحافظة", en: "Choose a governorate" },
  area: { ar: "المنطقة", en: "Area" },
  addressDetails: { ar: "العنوان وأقرب نقطة دالة", en: "Address and nearest landmark" },
  phone: { ar: "رقم الموبايل", en: "Phone number" },
  phoneBody: { ar: "المندوب يتصل على هذا الرقم.", en: "The driver calls this number." },
  save: { ar: "احفظ", en: "Save" },
  send: { ar: "دز للمتجر", en: "Send to the shop" },
  sendExchange: { ar: "دز طلب التبديل", en: "Send the exchange" },
  close: { ar: "سد", en: "Close" },
  loading: { ar: "دا نحمّل…", en: "Loading…" },
  pickSize: { ar: "اختار القياس أو اللون", en: "Choose a size or color" },
  sameTotal: { ar: "بنفس المجموع", en: "Same total" },
  adds: { ar: "يزيد {amount}", en: "Adds {amount}" },
  lowers: { ar: "ينقص {amount}", en: "Takes off {amount}" },
  search: { ar: "دوّر على منتج", en: "Search products" },
  nothingFound: { ar: "ماكو منتج بهذا الاسم.", en: "No product by that name." },
  addThis: { ar: "ضيفها لطلبي", en: "Add it to my order" },
  why: { ar: "شنو السبب؟", en: "Why?" },
  cancelBody: { ar: "الطلب ينلغي هسه وما يوصلك.", en: "The order is cancelled now and will not reach you." },
  cancelAskBody: { ar: "المتجر أكّد طلبك، فندز له طلب الإلغاء ويرد عليك.", en: "The shop already confirmed your order, so we ask it to cancel and it answers you." },
  cancelNow: { ar: "إي، ألغي الطلب", en: "Yes, cancel it" },
  cancelAsk: { ar: "دز طلب الإلغاء", en: "Ask to cancel" },
  keep: { ar: "لا، خلّيه", en: "No, keep it" },
  pickDay: { ar: "اختار يوم", en: "Choose a day" },
  dayNote: { ar: "المتجر يبلّغ شركة التوصيل، ويرد عليك هنا.", en: "The shop tells the courier and answers you here." },
  personName: { ar: "اسم اللي يستلم", en: "Who receives it" },
  notePlaceholder: { ar: "مثل: خلّيه عند الحارس", en: "Like: leave it with the guard" },
  whichPiece: { ar: "يا قطعة تبدّل؟", en: "Which piece?" },
  wantWhat: { ar: "شنو تريد بمكانها؟", en: "What do you want instead?" },
  otherProduct: { ar: "أريد منتج ثاني", en: "I want another product" },
  sameProduct: { ar: "أريد نفس المنتج", en: "I want the same product" },
  difference: { ar: "الفرق", en: "Difference" },
  exchangeFee: { ar: "أجور التبديل", en: "Exchange fee" },
  exchangeFeeUnknown: { ar: "المتجر يكلك إذا اكو أجور توصيل.", en: "The shop tells you if there is a delivery fee." },
  exchangeBody: { ar: "المتجر يوافق أول، وبعدها يجيك المندوب بالجديد وياخذ القديم.", en: "The shop agrees first, then the driver brings the new one and takes the old one." },
  whatWrong: { ar: "شنو الغلط؟", en: "What is wrong?" },
  tellMore: { ar: "احجيلنا أكثر (اختياري)", en: "Tell us more (optional)" },
  saved: { ar: "انحفظ التعديل", en: "Saved" },
  sent: { ar: "وصلت للمتجر", en: "The shop has it" },
} as const satisfies Record<string, I18nString>;

export const CANCEL_LABEL: Record<ShopperCancelCode, I18nString> = {
  changed_mind: { ar: "غيّرت رأيي", en: "I changed my mind" },
  wrong_info: { ar: "معلوماتي غلط", en: "My details are wrong" },
  price: { ar: "السعر عالي", en: "The price is high" },
  duplicate: { ar: "طلبته مرتين", en: "I ordered it twice" },
  other: { ar: "سبب ثاني", en: "Another reason" },
};

export const EXCHANGE_LABEL: Record<ExchangeReason, I18nString> = {
  small: { ar: "القياس صغير", en: "Too small" },
  large: { ar: "القياس كبير", en: "Too big" },
  color: { ar: "اللون", en: "The color" },
  faulty: { ar: "بيه عيب", en: "It is faulty" },
  other: { ar: "سبب ثاني", en: "Another reason" },
};

export const PROBLEM_LABEL: Record<ProblemKind, I18nString> = {
  missing: { ar: "ناقص قطعة", en: "A piece is missing" },
  wrong_item: { ar: "مو اللي طلبته", en: "Not what I ordered" },
  damaged: { ar: "وصل مكسور أو بيه عيب", en: "Arrived broken or faulty" },
  price: { ar: "المندوب طلب مبلغ غير", en: "The driver asked for another amount" },
  late: { ar: "تأخر هواية", en: "It is very late" },
  other: { ar: "شي ثاني", en: "Something else" },
};

export const REQUEST_LABEL: Record<ShopperRequestKind, I18nString> = {
  not_home: { ar: "ما راح أكون بالبيت", en: "I will not be home" },
  exchange: { ar: "طلب تبديل", en: "Exchange" },
  problem: { ar: "اكو شي غلط", en: "Something is wrong" },
  cancel: { ar: "طلب إلغاء", en: "Cancel" },
};

export const ERROR_LINE: Record<OrderPageError, I18nString> = {
  invalid: { ar: "اكو معلومة ناقصة. راجعها وجرّب مرة ثانية.", en: "Something is missing. Check it and try again." },
  phone: { ar: "الرقم مو صحيح. اكتبه مثل: 07701234567", en: "That number is not right. Write it like: 07701234567" },
  closed: { ar: "طلبك انجهز، فما بقى تعديل من هنا. راسل المتجر.", en: "Your order is packed, so it can not be changed here. Message the shop." },
  changed: { ar: "المتجر عدّل طلبك هسه. شوفه وجرّب مرة ثانية.", en: "The shop just changed your order. Look at it and try again." },
  sold_out: { ar: "هاي القطعة خلصت. اختار غيرها.", en: "That one is sold out. Choose another." },
  limit: { ar: "وصلت الحد. راسل المتجر.", en: "That is the limit. Message the shop." },
  rate: { ar: "جرّبت هواية مرات. انتظر كم دقيقة.", en: "Too many tries. Wait a few minutes." },
  gone: { ar: "ما كدرنا نفتح طلبك. افتحه من الموبايل اللي طلبت بيه.", en: "We could not open your order. Open it on the phone you ordered with." },
  server: { ar: "ما كدرنا نتصل. جرّب مرة ثانية.", en: "We could not connect. Try again." },
};

/** The order's four steps, under the line that fills up. */
export const STEP_NAMES: readonly I18nString[] = [
  { ar: "وصلنا", en: "Received" },
  { ar: "مؤكد", en: "Confirmed" },
  { ar: "بالطريق", en: "On the way" },
  { ar: "استلمته", en: "Delivered" },
];
