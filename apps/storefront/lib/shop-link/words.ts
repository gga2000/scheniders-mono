import { daysAgo, shortDay, splitDozens } from "@scheniders/shared/wholesale";
import { WHOLESALE_WORDS } from "@scheniders/shared/wholesale-words";
import type { ShopRefusal } from "./answers";
import type { ShopMove } from "./page-data";

/**
 * The words on a wholesale shop's own page. The merchant speaks to the shop, as
 * on the papers and messages it gets: «باقي عليك», «إلك عدنا». Iraqi Arabic,
 * and English for a store that sells in English.
 */

export type ShopLocale = "ar" | "en";

export const grouped = (n: number): string => n.toLocaleString("en-US");

interface Words {
  title: string;
  about: string;
  closed: string;
  closedWhat: string;
  message: string;
  tabs: { goods: string; account: string; lists: string };

  /** On the shutter, while the merchant changes his prices. */
  shut: string;
  back: (until: string | null, today: string) => string;
  shutRest: string;
  fresh: string;

  search: string;
  had: string;
  noneFound: string;
  noGoods: string;
  dozens: (n: number) => string;
  /** The word beside a number that stands alone. */
  dozenWord: (n: number) => string;
  pieces: (n: number) => string;
  dozenPrice: (price: number) => string;
  bulk: (dozens: number, price: number) => string;
  fewLeft: string;
  gone: string;
  add: (name: string) => string;
  more: (name: string) => string;
  less: (name: string) => string;
  howMany: (name: string) => string;
  savePhoto: (name: string) => string;

  after: (balance: number) => string;
  send: string;
  yourList: string;
  pieceAt: (price: number) => string;
  note: string;
  total: string;
  sendNow: string;
  sending: string;
  close: string;
  short: string;
  sent: string;
  refused: Record<ShopRefusal, string>;
  failed: string;
  busy: string;

  owes: string;
  his: string;
  account: string;
  clean: string;
  right: string;
  wrong: string;
  agreed: (ago: string) => string;
  differs: string;
  talk: string;
  sayDiffers: (shop: string, balance: number) => string;
  sayHello: (shop: string) => string;
  moves: string;
  allMoves: (n: number) => string;
  noMoves: string;
  move: (move: Pick<ShopMove, "kind" | "list_no">) => string;
  method: Record<NonNullable<ShopMove["method"]>, string>;
  plan: string;
  planEvery: (firstOn: string) => string;
  planWeeks: (weeks: number) => string;
  planYes: string;
  planTalk: string;
  sayPlan: (shop: string) => string;
  planAgreed: string;
  planNext: (amount: number, day: string) => string;
  planLate: (amount: number, day: string) => string;
  planEnds: (day: string) => string;
  planDone: string;

  notOwed: string;
  trial: string;
  trialRule: string;

  list: (no: number | null, trial: boolean) => string;
  newList: string;
  steps: readonly [string, string, string, string];
  waits: string;
  takeBack: string;
  notDone: string;
  pickAgain: string;
  cut: (missing: string) => string;
  cartons: (n: number) => string;
  off: (n: number) => string;
  noLists: string;
  toGoods: string;
  ago: (today: string, day: string) => string;
}

type Forms = readonly [one: string, two: string, few: string, more: string];
const said = (n: number, [one, two, few, more]: Forms) => (n === 1 ? one : n === 2 ? two : `${grouped(n)} ${n <= 10 ? few : more}`);
const plural = (n: number, one: string, more: string) => `${grouped(n)} ${n === 1 ? one : more}`;

const DOZENS: Forms = ["درزن واحد", "درزنين", "درازن", "درزن"];
const PIECES: Forms = ["قطعة وحدة", "قطعتين", "قطع", "قطعة"];

const ar: Words = {
  title: "بضاعة الجملة",
  about: "أسعارك وحسابك وقوائمك عدنا، بمكان واحد.",
  closed: "هذا الرابط ما يفتح",
  closedWhat: "يمكن صارلك رابط جديد. راسلنا حتى ندزه إلك.",
  message: "راسلنا واتساب",
  tabs: { goods: "البضاعة", account: "حسابي", lists: "قوائمي" },

  shut: WHOLESALE_WORDS.ar.shut,
  back: WHOLESALE_WORDS.ar.back,
  shutRest: "حسابك وقوائمك مفتوحة، واللي اخترته محفوظ إلك.",
  fresh: "وصل جديد",

  search: "دوّر بالبضاعة",
  had: "أخذتها قبل",
  noneFound: "ماكو بضاعة بهذا الاسم",
  noGoods: "ماكو بضاعة هسه. ارجع شوف بعدين.",
  dozens: (n) => said(n, DOZENS),
  dozenWord: (n) => (n >= 3 && n <= 10 ? "درازن" : "درزن"),
  pieces: (n) => {
    const { dozens, pieces } = splitDozens(n);
    return [dozens ? said(dozens, DOZENS) : "", pieces ? said(pieces, PIECES) : ""].filter(Boolean).join(" و");
  },
  dozenPrice: (price) => `الدرزن ${grouped(price)}`,
  bulk: (dozens, price) => `من ${said(dozens, DOZENS)}: ${grouped(price)}`,
  fewLeft: "باقي أقل من درزن",
  gone: "خلصان هسه",
  add: (name) => `ضيف درزن ${name}`,
  more: (name) => `زيد درزن ${name}`,
  less: (name) => `نقص درزن ${name}`,
  howMany: (name) => `كم درزن ${name}`,
  savePhoto: (name) => `احفظ صورة ${name}`,

  after: (balance) => (balance > 0 ? `يصير عليك ${grouped(balance)}` : balance < 0 ? `يبقى إلك عدنا ${grouped(-balance)}` : "يصير حسابك صافي"),
  send: "دز القائمة",
  yourList: "قائمتك",
  pieceAt: (price) => `القطعة ${grouped(price)}`,
  note: "تريد تكلنا شي؟",
  total: "المجموع",
  sendNow: "دزها هسه",
  sending: "دا ندزها…",
  close: "سد",
  short: "اكو بضاعة خلصت أو قلّت بعد ما اخترتها. هذا اللي نكدر ندزه هسه.",
  sent: "وصلتنا قائمتك. تابعها من هنا.",
  refused: {
    closed: "هذا الرابط انسد. راسلنا حتى ندزلك رابط جديد.",
    many: "عدنا 5 قوائم منك تنتظر. ارجع وحدة منهن وغيّرها، أو راسلنا.",
    gone: "اكو بضاعة خلصت هسه. شوف القائمة ودزها مرة ثانية.",
    price: "تغيرت أسعار قبل شوية. شوف القائمة ودزها مرة ثانية.",
    shut: "نزّلنا الكبنك هسه حتى نعدّل الأسعار. قائمتك محفوظة إلك.",
    answered: "بدينا نجهز هاي القائمة. راسلنا إذا تريد تغيّر شي.",
    changed: "تغير حسابك قبل شوية. شوف الرقم الجديد.",
  },
  failed: "ما وصلت. شيّك النت وجرّب مرة ثانية.",
  busy: "ضغطت هواي مرات. جرّب بعد شوية.",

  owes: "باقي عليك",
  his: "إلك عدنا",
  account: "حسابك",
  clean: "صافي",
  right: "الرقم صحيح",
  wrong: "اكو فرق",
  agreed: (ago) => `اتفقنا على الرقم ${ago}`,
  differs: "وصلنا إنو اكو فرق بالحساب.",
  talk: "نحجي بيه",
  sayDiffers: (shop, balance) => `هلا، وياكم ${shop}. اكو فرق بحسابي، الرقم عدكم ${grouped(Math.abs(balance))}. خلي نراجعه سوة.`,
  sayHello: (shop) => `هلا، وياكم ${shop}.`,
  moves: "آخر الحركات",
  allMoves: (n) => `شوف الكل (${n})`,
  noMoves: "بعد ما بينا شي",
  move: ({ kind, list_no }) =>
    ({ list: `قائمة ${list_no}`, trial: `قائمة تصريف ${list_no}`, pay: "وصلنا منك", back: "رجعت بضاعة", open: "حساب سابق", sold: "انباع من التصريف", tback: "رجع من التصريف" })[kind],
  method: { cash: "كاش", zain: "زين كاش", transfer: "حوالة" },
  plan: "دينك على أقساط",
  planEvery: WHOLESALE_WORDS.ar.every,
  planWeeks: (weeks) => `على ${said(weeks, ["أسبوع واحد", "أسبوعين", "أسابيع", "أسبوع"])}`,
  planYes: "إي، موافق",
  planTalk: "نحجي بيه",
  sayPlan: (shop) => `هلا، وياكم ${shop}. خلي نحجي على الأقساط.`,
  planAgreed: "اتفقنا على هالأقساط",
  planNext: (amount, day) => `الجاي ${grouped(amount)} يوم ${shortDay(day)}`,
  planLate: (amount, day) => `متأخر ${grouped(amount)} من يوم ${shortDay(day)}`,
  planEnds: (day) => `يخلص ${shortDay(day)}`,
  planDone: "خلص الدين",

  notOwed: "تصريف",
  trial: "بضاعة تصريف عندك",
  trialRule: "تدفع بس على اللي ينباع منها.",

  list: (no, trial) => `${trial ? "قائمة تصريف" : "قائمة"} ${no}`,
  newList: "قائمة جديدة",
  steps: ["اندزت", "تتجهز", "بالطريق", "وصلت"],
  waits: "تنتظر جوابنا",
  takeBack: "ارجعها وغيّرها",
  notDone: "ما تمت هاي القائمة",
  pickAgain: "رجعها لقائمتي",
  cut: (missing) => `ما كفت البضاعة: ${missing}`,
  cartons: (n) => said(n, ["كارتون واحد", "كارتونين", "كراتين", "كارتون"]),
  off: (n) => `خصم ${grouped(n)}`,
  noLists: "بعد ما طلبت شي",
  toGoods: "شوف البضاعة",
  ago: (today, day) => {
    const days = daysAgo(today, day);
    if (days <= 0) return "اليوم";
    return days === 1 ? "البارحة" : days <= 30 ? `قبل ${said(days, ["يوم", "يومين", "أيام", "يوم"])}` : `يوم ${shortDay(day)}`;
  },
};

const en: Words = {
  title: "Wholesale goods",
  about: "Your prices, your account and your lists with us, in one place.",
  closed: "This link does not open",
  closedWhat: "You may have a new one. Message us and we will send it.",
  message: "Message us on WhatsApp",
  tabs: { goods: "Goods", account: "My account", lists: "My lists" },

  shut: WHOLESALE_WORDS.en.shut,
  back: WHOLESALE_WORDS.en.back,
  shutRest: "Your account and your lists are open, and what you picked is kept.",
  fresh: "Just arrived",

  search: "Search the goods",
  had: "Bought before",
  noneFound: "Nothing by this name",
  noGoods: "Nothing in stock right now. Come back later.",
  dozens: (n) => `${grouped(n)} dozen`,
  dozenWord: () => "dozen",
  pieces: (n) => {
    const { dozens, pieces } = splitDozens(n);
    return [dozens ? `${grouped(dozens)} dozen` : "", pieces ? plural(pieces, "piece", "pieces") : ""].filter(Boolean).join(" and ");
  },
  dozenPrice: (price) => `Dozen ${grouped(price)}`,
  bulk: (dozens, price) => `From ${grouped(dozens)} dozen: ${grouped(price)}`,
  fewLeft: "Less than a dozen left",
  gone: "Sold out now",
  add: (name) => `Add a dozen of ${name}`,
  more: (name) => `One dozen more of ${name}`,
  less: (name) => `One dozen less of ${name}`,
  howMany: (name) => `How many dozen of ${name}`,
  savePhoto: (name) => `Save the photo of ${name}`,

  after: (balance) => (balance > 0 ? `You will owe ${grouped(balance)}` : balance < 0 ? `We still hold ${grouped(-balance)} of yours` : "Your account will be clear"),
  send: "Send the list",
  yourList: "Your list",
  pieceAt: (price) => `${grouped(price)} a piece`,
  note: "Anything to tell us?",
  total: "Total",
  sendNow: "Send it now",
  sending: "Sending…",
  close: "Close",
  short: "Some goods ran out after you picked them. This is what we can send now.",
  sent: "We got your list. Follow it here.",
  refused: {
    closed: "This link is closed. Message us for a new one.",
    many: "Five of your lists are waiting. Take one back and change it, or message us.",
    gone: "Some goods just ran out. Look at the list and send it again.",
    price: "Some prices just changed. Look at the list and send it again.",
    shut: "We just closed the goods to change our prices. Your list is kept.",
    answered: "We already started on this list. Message us to change it.",
    changed: "Your account just changed. Look at the new number.",
  },
  failed: "It did not reach us. Check your internet and try again.",
  busy: "Too many tries. Wait a little and try again.",

  owes: "You owe",
  his: "We hold for you",
  account: "Your account",
  clean: "Clear",
  right: "The number is right",
  wrong: "It is not right",
  agreed: (ago) => `We agreed on the number ${ago}`,
  differs: "You told us the number is not right.",
  talk: "Talk it over",
  sayDiffers: (shop, balance) => `Hi, this is ${shop}. My account is not right, your number is ${grouped(Math.abs(balance))}. Can we go through it?`,
  sayHello: (shop) => `Hi, this is ${shop}.`,
  moves: "Latest moves",
  allMoves: (n) => `See all (${n})`,
  noMoves: "Nothing between us yet",
  move: ({ kind, list_no }) => ({ list: `List ${list_no}`, trial: `Trial list ${list_no}`, pay: "We received", back: "Goods returned", open: "Earlier account", sold: "Sold from trial", tback: "Trial goods returned" })[kind],
  method: { cash: "Cash", zain: "Zain Cash", transfer: "Transfer" },
  plan: "Your debt in steps",
  planEvery: WHOLESALE_WORDS.en.every,
  planWeeks: (weeks) => `over ${plural(weeks, "week", "weeks")}`,
  planYes: "Yes, I agree",
  planTalk: "Talk it over",
  sayPlan: (shop) => `Hi, this is ${shop}. Can we talk about the steps?`,
  planAgreed: "We agreed on these steps",
  planNext: (amount, day) => `Next ${grouped(amount)} on ${shortDay(day)}`,
  planLate: (amount, day) => `${grouped(amount)} late since ${shortDay(day)}`,
  planEnds: (day) => `Ends ${shortDay(day)}`,
  planDone: "All paid",

  notOwed: "On trial",
  trial: "Goods on trial with you",
  trialRule: "You pay only for what sells.",

  list: (no, trial) => `${trial ? "Trial list" : "List"} ${no}`,
  newList: "New list",
  steps: ["Sent", "Packing", "On the road", "Arrived"],
  waits: "Waiting for our answer",
  takeBack: "Take it back and change it",
  notDone: "This list did not go through",
  pickAgain: "Put it back in my list",
  cut: (missing) => `Not enough in stock: ${missing}`,
  cartons: (n) => plural(n, "carton", "cartons"),
  off: (n) => `${grouped(n)} off`,
  noLists: "No lists yet",
  toGoods: "See the goods",
  ago: (today, day) => {
    const days = daysAgo(today, day);
    if (days <= 0) return "today";
    return days === 1 ? "yesterday" : days <= 30 ? `${days} days ago` : `on ${shortDay(day)}`;
  },
};

export const SHOP_WORDS: Record<ShopLocale, Words> = { ar, en };
export type ShopWords = Words;
