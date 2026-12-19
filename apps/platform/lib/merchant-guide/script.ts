// =====================================================================
// Merchant guide — what the guide says, line by line
// =====================================================================
// Every spoken line has a stable id. Ali records one clip per Arabic line
// and saves it as public/guide-voice/<id>.mp3; adding the id to
// RECORDED_LINES turns that clip on. Until then the line is shown as a
// caption only, which is also what English users and muted users get.
// =====================================================================

export type GuideLocale = "ar" | "en";

export interface GuideLine {
    ar: string;
    en: string;
}

export const GUIDE_LINES = {
    "welcome.hello": {
        ar: "راح نجهز محلك سوه. گلي اسمك وجاوبني على سؤالين، وأرسملك الخطوات.",
        en: "Let's set up your shop together. Tell me your name, answer two questions, and I'll lay out the steps.",
    },
    "welcome.name": {
        ar: "شنو اسمك؟",
        en: "What's your name?",
    },
    "welcome.channel": {
        ar: "تشتغل بس أونلاين، لو عندك محل هم؟",
        en: "Do you sell online only, or in a shop too?",
    },
    "welcome.staff": {
        ar: "منو يشتغل وياك؟ بس إنت، لو عندك موظفين؟",
        en: "Who works with you? Just you, or do you have staff?",
    },
    "welcome.go": {
        ar: "تمام، يلا نبدي بالأساس. ثلاث خطوات وتخلص.",
        en: "Great, let's start with the basics. Three steps and you're done.",
    },
    "shop.card": {
        ar: "حط اسم محلك واللوگو هنا، ويطلعن فوگ بمحلك.",
        en: "Put your shop's name and logo here. They show at the top of your shop.",
    },
    "shop.logoLast": {
        ar: "باقي اللوگو بس. حطه هسه ونفتح محلك.",
        en: "Only the logo is left. Add it now and we'll open your shop.",
    },
    "product.name": {
        ar: "هسه نضيف أول منتج. اكتب اسمه مثل ما يشوفه الزبون.",
        en: "Now let's add your first product. Type its name the way a customer would see it.",
    },
    "product.photo": {
        ar: "حط صورة وحدة على الأقل. الزبون ما يشتري شي ما شافه.",
        en: "Add at least one photo. Customers don't buy what they can't see.",
    },
    "product.price": {
        ar: "اكتب السعر بالدينار، بدون كسور.",
        en: "Type the price in dinars, whole numbers only.",
    },
    "product.stock": {
        ar: "كم قطعة عندك منه؟ اكتب العدد بالمخزون.",
        en: "How many do you have? Type the number in stock.",
    },
    "product.save": {
        ar: "احفظ المنتج، وصار أول منتج بمحلك.",
        en: "Save the product, and it's the first one in your shop.",
    },
    "route.menu": {
        ar: "هاي قائمة محلك. افتحها حتى تشوف كل صفحاتك.",
        en: "This is your shop's menu. Open it to see all your pages.",
    },
    "route.menuPhone": {
        ar: "اضغط زر القائمة. بيه كل صفحات محلك.",
        en: "Tap the menu button. All your shop's pages are in it.",
    },
    "route.store": {
        ar: "كل شي يخص شكل محلك بصفحة «المتجر». اضغط عليها.",
        en: "Everything about how your shop looks is under Store. Click it.",
    },
    "route.customize": {
        ar: "اضغط «تخصيص» حتى ينفتح محرر المتجر.",
        en: "Click Customize to open the store editor.",
    },
    "route.screenBack": {
        ar: "ارجع للمحرر من سهم الرجوع.",
        en: "Go back to the editor with the back arrow.",
    },
    "route.leaveEditor": {
        ar: "نطلع من المحرر. اضغط سهم الرجوع.",
        en: "Let's leave the editor. Click the back arrow.",
    },
    "route.products": {
        ar: "منتجاتك كلها بصفحة «المنتجات». اضغط عليها.",
        en: "All your products live under Products. Click it.",
    },
    "route.orders": {
        ar: "طلباتك كلها بصفحة «الطلبات». اضغط عليها.",
        en: "All your orders live under Orders. Click it.",
    },
    "route.printing": {
        ar: "تطبع وصولاتك من «مكتب الشحن». اضغط عليه.",
        en: "You print your labels from the Dispatch desk. Click it.",
    },
    "route.productsEmpty": {
        ar: "هاي صفحة منتجاتك. فارغة هسه، بس راح نعبيها سوه بسهولة.",
        en: "This is your products page. It's empty for now, but we'll fill it together, easily.",
    },
    "route.productsAdd": {
        ar: "اضغط «إضافة منتج» ونبدي بأول واحد.",
        en: "Click Add product and we'll start with the first one.",
    },
    "step.doneAgain": {
        ar: "خلصت هاي الخطوة. غيّر اللي تريده، لو اضغط التالي ونرجع لوين ما وگفت.",
        en: "This step is done. Change anything you like, or press Next to go back to where you stopped.",
    },
    "practice.intro": {
        ar: "منتجك انضاف! هسه تمرين صغير: راح أوديك لصفحة الطلبات، وانت روح بنفسك وضيف منتجك الثاني.",
        en: "Your product is in! Now a quick practice: I'll take you to Orders, and you find your own way to adding your second product.",
    },
    "practice.find": {
        ar: "يلا، روح بنفسك لإضافة منتج جديد. إذا تحيّرت، أدلّك بعد شوية.",
        en: "Go on, find your own way to adding a new product. If you get stuck, I'll show you in a moment.",
    },
    "practice.add": {
        ar: "هنا. اضغط «إضافة منتج».",
        en: "Here it is. Click Add product.",
    },
    "practice.found": {
        ar: "عفية عليك! وصلت بنفسك، وهيچ تضيف أي منتج. كمّل منتجك الثاني هسه، لو اضغط التالي ونكمل.",
        en: "Well done! You got here on your own, and this is how you add any product. Finish your second product now, or press Next and we'll carry on.",
    },
    "open.publish": {
        ar: "لا تشيل هم شكل المحل هسه. انشره، وبعدين نرجعله سوه ونخليه حلو وعلى ذوقك.",
        en: "Don't worry about how the shop looks yet. Publish it, and later we'll come back and make it beautiful, your way.",
    },
    "open.confirm": {
        ar: "هذا محلك. من تفتحه، الزباين يكدرون يشوفونه ويطلبون منه.",
        en: "This is your shop. Once it's open, customers can see it and order from it.",
    },
    "done.title": {
        ar: "عاشت إيدك! محلك صار مفتوح للناس.",
        en: "Well done! Your shop is open to everyone.",
    },
    "done.share": {
        ar: "هذا رابط محلك. انسخه وحطه بالبايو، وشاركه بالانستغرام والتيك توك.",
        en: "Here's your shop link. Copy it into your bio and share it on Instagram and TikTok.",
    },
    "fo.offer": {
        ar: "تريد نتمرن سوه قبل الطلبات الحقيقية؟ نسويلك 3 طلبات تجربة ونمشي بيها خطوة خطوة.",
        en: "Want to practise before real orders come in? We'll make you 3 practice orders and walk through them step by step.",
    },
    "fo.statuses": {
        ar: "كل طلب يمشي بهالمراحل من اليسار لليمين. «مكتمل» يعني الفلوس وصلتك بإيدك.",
        en: "Every order moves through these stages, left to right. Completed means the money is in your hand.",
    },
    "fo.storeOrder": {
        ar: "هسه جرب مثل زبون: افتح متجرك واطلب أي شي. الطلب ينكتب تجربة، ما يوصل لأحد وما ينحسب بمبيعاتك.",
        en: "Now try it like a customer: open your shop and order anything. It's marked as a test: it reaches no one and never counts in your sales.",
    },
    "fo.confirm": {
        ar: "هذا طلب تجربة من محلك. أكّده من هنا مثل أي طلب حقيقي.",
        en: "This is a practice order from your shop. Confirm it here, like a real one.",
    },
    "fo.whatsapp": {
        ar: "من يوصل طلب، الواتساب يدز للزبون رسالة تأكيد وحده. يضغط تأكيد، الطلب يتأكد بدون ما تتصل.",
        en: "When an order comes in, WhatsApp sends the customer a confirmation by itself. They tap Confirm, and the order is confirmed without a call.",
    },
    "fo.whatsappOff": {
        ar: "الإرسال التلقائي طافي هسه. شغّله من هنا، لو من زر الواتساب اللي فوق.",
        en: "Auto-send is off right now. Turn it on here, or with the WhatsApp button at the top.",
    },
    "fo.dispatch": {
        ar: "مكتب الشحن تجيه آخر اليوم: تطبع كل الوصولات مرة وحدة، وتسلمها للمندوب.",
        en: "Come to the dispatch desk at the end of the day: print all the labels at once and hand them to the courier.",
    },
    "fo.dispatchOther": {
        ar: "مكتب الشحن تجيه آخر اليوم: تطبع كل الوصولات مرة وحدة، وتسلمها لمندوب شركتك.",
        en: "Come to the dispatch desk at the end of the day: print all the labels at once and hand them to your delivery company.",
    },
    "fo.done": {
        ar: "عاشت إيدك! هيچ يمشي يومك. اضغط «خلصنا» وتنشال طلبات التجربة، وإنت جاهز للطلبات الحقيقية.",
        en: "Well done! That's your day. Tap Finish and the practice orders go away. You're ready for real ones.",
    },
    "fo.expired": {
        ar: "طلبات التجربة خلص وقتها وانشالت. تكدر ترجع تجربها بأي وقت.",
        en: "The practice orders ran out of time and were removed. You can try them again any time.",
    },
    "tour.offer": {
        ar: "أول مرة هنا؟ عندي جولة قصيرة لهالصفحة، تريد نمشي بيها؟",
        en: "First time here? I have a short tour of this page. Want to walk through it?",
    },
    "tour.done": {
        ar: "عاشت إيدك! خلصت هالمرحلة.",
        en: "Well done! That part is finished.",
    },
    "courier.rates": {
        ar: "هنا أجور التوصيل اللي يدفعها الزبون: أجرة وحدة لكل المحافظات، لو سعر لكل محافظة. لحد ما تحددها، تنحسب 5,000 دينار، ومجاني للطلب فوق 75,000.",
        en: "Here you set what customers pay for delivery: one price for every governorate, or a price for each. Until you do, it's 5,000 IQD, free on orders over 75,000.",
    },
    "courier.pricesMode": {
        ar: "أول شي اختار شلون يدفع الزبون التوصيل: مجاني، أجرة وحدة لكل المحافظات، لو أجرة لكل محافظة. اضغط وحدة منهن.",
        en: "First pick how customers pay for delivery: free, one price everywhere, or a price per governorate. Click one.",
    },
    "courier.pricesFee": {
        ar: "هنا اكتب أجرة التوصيل اللي يدفعها الزبون. وإذا تريد، اكتب مبلغ إذا الطلب صار أكثر منه يصير التوصيل مجاني. خلصت؟ اضغط التالي.",
        en: "Type what the customer pays for delivery. If you like, add an order amount above which delivery is free. Done? Press Next.",
    },
    "courier.pricesFeeByGov": {
        ar: "هاي الأجرة الأساسية، وجوه تكدر تكتب أجرة خاصة لأي محافظة. خلصت؟ اضغط التالي.",
        en: "This is the base price, and below you can type a price of its own for any governorate. Done? Press Next.",
    },
    "courier.pricesPublish": {
        ar: "هسه اضغط «نشر» حتى زبائنك يشوفون أجور التوصيل الجديدة.",
        en: "Now press Publish so your customers see the new delivery prices.",
    },
    "courier.pricesDone": {
        ar: "عاشت إيدك! أجور التوصيل صارت بمتجرك، وكل طلب ينحسب عليه هالسعر وحده.",
        en: "Well done! Your delivery prices are live, and every order is charged them by itself.",
    },
    "courier.request": {
        ar: "من هنا تكتب رقمك المسجل ببرايم ونربطه بنفس اللحظة. إذا برايم بعد ما ربط حسابك ويانا، نبلغك أول ما يصير.",
        en: "Type the phone number of your Prime account here and we link it right away. If Prime hasn't linked your account to us yet, we tell you as soon as it does.",
    },
    "courier.sent": {
        ar: "دزينا طلبك. فريقنا يربطه ويبلغك، وإنت كمل.",
        en: "Your request is sent. Our team links it and tells you. Carry on meanwhile.",
    },
    "courier.queues": {
        ar: "كل شي يخص برايم تسويه من صفحة الطلبات. «معالجة» للطلبات اللي تحتاج قرارك، و«راجع» للطلبات الراجعة إلك.",
        en: "You do everything for Prime from the Orders page. Needs action holds orders that need your call, and Returning holds the ones coming back to you.",
    },
    "courier.strip": {
        ar: "تحت كل طلب ويا برايم تشوف رحلة الطرد، وتكدر تذكّر الزبون لو تراسل برايم من نفس المكان.",
        en: "Under each Prime order you see the parcel's journey, and you can remind the customer or message Prime from the same place.",
    },
    "products.low": {
        ar: "الشريط هذا يگلك منو خلص ومنو قرب يخلص. المنتج ما ينسد وحده، إنت تختار تطفيه.",
        en: "This strip shows what ran out and what is about to. A product never closes by itself; you choose to turn it off.",
    },
    "products.count": {
        ar: "«جرد المخزون» تعد بيه البضاعة اللي عندك وتصحح الأرقام.",
        en: "Stock count is where you count what you have and correct the numbers.",
    },
    "money.numbers": {
        ar: "هاي مبيعاتك، وربحك الصافي، والفلوس اللي وصلتك فعلاً.",
        en: "These are your sales, your net profit, and the money that actually reached you.",
    },
    "money.cash": {
        ar: "هنا شكد فلوس بعدها عند شركة التوصيل، وشكد منها متأخرة.",
        en: "Here is how much money the delivery company still holds, and how much of it is late.",
    },
    "money.expense": {
        ar: "المصاريف ضيفها من «التكاليف»، حتى يطلع ربحك صح.",
        en: "Add your expenses under Costs, so your profit comes out right.",
    },
    "customers.groups": {
        ar: "الأزرار فوك تفرز زباينك: VIP، يحتاج تأكيد، خطر مرتفع، محظور.",
        en: "The buttons at the top sort your customers: VIP, needs confirming, high risk, blocked.",
    },
    "customers.ads": {
        ar: "هنا صرف الإعلان. أهم رقم «تكلفة الطلب المسلّم»: شكد دفعت على كل طلب وصل فعلاً.",
        en: "This is your ad spend. The number that matters most is cost per delivered order: what you paid for each order that actually arrived.",
    },
    "customers.reports": {
        ar: "التقارير تگلك وين المشكلة، مثل عناوين ناقصة لو زباين ما يردون.",
        en: "Reports tell you where the problem is, like missing addresses or customers who don't answer.",
    },
    "team.invite": {
        ar: "ضيف الموظف من هنا، وكل واحد ياخذ دوره وما يشوف الفلوس.",
        en: "Add a staff member from here. Each one gets their role and doesn't see the money.",
    },
    "till.signin": {
        ar: "كل موظف يختار اسمه ويكتب رمزه، وبعدها يبدي يبيع.",
        en: "Each staff member picks their name and types their code, then starts selling.",
    },
    "look.start": {
        ar: "هسه نخلي محلك حلو وعلى ذوقك. اختار إطلالة جاهزة، وبعدين غير اللي تريده.",
        en: "Now let's make your shop look the way you like. Pick a ready look, then change whatever you want.",
    },
    "staff.hello": {
        ar: "هلا بيك! هاي صفحاتك. أشرحلك كل وحدة بدقيقة.",
        en: "Welcome! These are your pages. I'll explain each one in a minute.",
    },
} as const satisfies Record<string, GuideLine>;

export type GuideLineId = keyof typeof GUIDE_LINES;

/**
 * Lines that have a recorded clip in public/guide-voice/. Empty until Ali
 * records them: listing an id here is what turns its clip on, so the guide
 * never requests a file that doesn't exist.
 */
export const RECORDED_LINES: ReadonlySet<GuideLineId> = new Set<GuideLineId>([]);

export function guideVoiceSrc(id: GuideLineId): string {
    return `/guide-voice/${id}.mp3`;
}

export function lineText(id: GuideLineId, locale: GuideLocale): string {
    return GUIDE_LINES[id][locale];
}
