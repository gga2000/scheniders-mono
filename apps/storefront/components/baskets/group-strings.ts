import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { formatCount } from "@scheniders/sections/helpers/format";

// Every word of the page of a basket several people fill (/g/<code>), in the
// store's Iraqi voice (app/shopper-voice.test.ts holds it to that). Its title
// and the message that goes with the link are in @scheniders/shared/group-basket.
// `{basket}` is that title, «سلة علي»; `{people}` a count, «3 أشخاص».

export const G = {
  // Under the title
  together: { ar: "{people}، توصيلة وحدة", en: "{people}, one delivery", ku: "{people}، یەک گەیاندن" },
  alone: { ar: "دز الرابط، وكلمن يضيف اللي يريده من موبايله.", en: "Send the link, and everyone adds what they like from their own phone.", ku: "بەستەرەکە بنێرە، هەر یەکە لە مۆبایلی خۆیەوە چی دەوێت زیادی دەکات." },
  invited: {
    ar: "ضيف اللي تريده من موبايلك. توصيلة وحدة، وواحد يدفع عند الباب.",
    en: "Add what you like from your own phone. One delivery, and one person pays at the door.",
    ku: "چیت دەوێت لە مۆبایلی خۆتەوە زیادی بکە. یەک گەیاندن، و یەک کەس لەبەر دەرگا پارە دەدات.",
  },

  // Who took what
  you: { ar: "(إنت)", en: "(you)", ku: "(تۆ)" },
  nothing: { ar: "بعد ماكو شي", en: "Nothing yet", ku: "هێشتا هیچ نییە" },
  change: { ar: "غيّر قطعك", en: "Change your pieces", ku: "پارچەکانت بگۆڕە" },
  delivery: { ar: "التوصيل، مرة وحدة للكل", en: "Delivery, once for everyone", ku: "گەیاندن، یەک جار بۆ هەمووان" },

  // Coming in
  add: { ar: "ضيف اللي تريده", en: "Add what you like", ku: "چیت دەوێت زیادی بکە" },
  waits: { ar: "القطع اللي بسلتك هسه تبقى محفوظة، ترجعلك بعدين.", en: "What is in your cart now is kept, and comes back to you after.", ku: "ئەوەی ئێستا لە سەبەتەکەتدایە دەپارێزرێت و دواتر بۆت دەگەڕێتەوە." },
  moves: { ar: "إنت هسه ب{basket}. من تضيف هنا تطلع منها، وقطعك تبقى محفوظة.", en: "You are in {basket} now. Adding here takes you out of it, and your pieces are kept.", ku: "تۆ ئێستا لە {basket}دایت. ئەگەر لێرە زیاد بکەیت لەوێ دەچیتە دەرەوە و پارچەکانت دەپارێزرێن." },
  full: { ar: "السلة امتلت، بيها {people}. خلي واحد منهم يضيفلك.", en: "The basket is full, with {people} in it. Ask one of them to add for you.", ku: "سەبەتەکە پڕ بووە و {people}ی تێدایە. داوا لە یەکێکیان بکە بۆت زیاد بکات." },

  // Sending the link
  share: { ar: "دز الرابط لأهلك وربعك", en: "Send the link to family and friends", ku: "بەستەرەکە بۆ ماڵەوە و هاوڕێکانت بنێرە" },
  shareMore: { ar: "دز الرابط لواحد ثاني", en: "Send the link to someone else", ku: "بەستەرەکە بۆ کەسێکی تر بنێرە" },

  // Ordering it
  orderAll: { ar: "اطلبها كلها سوا", en: "Order it all together", ku: "هەمووی پێکەوە داوا بکە" },
  payer: { ar: "إنت اللي تدفع؟ اطلبها كلها سوا", en: "Are you the one paying? Order it all together", ku: "تۆ پارەکە دەدەیت؟ هەمووی پێکەوە داوا بکە" },
  nobodyElse: { ar: "ما تنتظر أحد؟ اطلبها هسه", en: "Not waiting for anyone? Order it now", ku: "چاوەڕێی کەس ناکەیت؟ ئێستا داوای بکە" },
  where: { ar: "وين نوصلها؟", en: "Where do we bring it?", ku: "بۆ کوێی بهێنین؟" },
  changed: { ar: "تغيّر شي بالسلة. شوف المجموع واضغط مرة ثانية.", en: "Something in the basket changed. Look at the total and tap again.", ku: "شتێک لە سەبەتەکەدا گۆڕا. سەیری کۆی گشتی بکە و دووبارە کرتە بکە." },
  sayOrder: { ar: "هلا، نريد نطلب هاي السلة:", en: "Hi, we'd like to order this basket:", ku: "سڵاو، دەمانەوێت ئەم سەبەتەیە داوا بکەین:" },

  // After it
  inName: { ar: "توصيلة وحدة ل{people}، باسم {name}.", en: "One delivery for {people}, in {name}'s name.", ku: "یەک گەیاندن بۆ {people}، بە ناوی {name}." },
  oneDelivery: { ar: "توصيلة وحدة ل{people}.", en: "One delivery for {people}.", ku: "یەک گەیاندن بۆ {people}." },
  endedBody: { ar: "السلة تبقى {days} أيام من آخر شي ينضاف بيها. ضيفوا اللي تريدونه بسلة جديدة ودزّوا رابطها.", en: "A basket stays for {days} days after the last thing added to it. Put what you like in a new one and send its link.", ku: "سەبەتە {days} ڕۆژ دوای دوایین زیادکردن دەمێنێتەوە. چیتان دەوێت بیخەنە سەبەتەیەکی نوێ و بەستەرەکەی بنێرن." },
  cart: { ar: "شوف سلتك", en: "See your cart", ku: "سەبەتەکەت ببینە" },
} satisfies Record<string, I18nString>;

/** One of the words as `voice` says it, with its `{name}` tokens filled. */
export const gw = (key: keyof typeof G, locale: LocaleCode, voice: (line: string) => string, vars: Record<string, string> = {}): string =>
  voice(resolveI18n(G[key], locale)).replace(/\{(\w+)\}/g, (token, name: string) => vars[name] ?? token);

/** «3 أشخاص». Kurdish counts without a plural. */
export const groupPeople = (count: number, locale: LocaleCode): string =>
  locale === "ku"
    ? `${count} کەس`
    : locale === "en"
      ? formatCount(count, "en", { one: "{count} person", other: "{count} people" })
      : formatCount(count, "ar", { one: "شخص واحد", two: "شخصين", few: "{count} أشخاص", many: "{count} شخص", other: "{count} شخص" });
