// "Prove it is you again" strings (components/auth/step-up-dialog.tsx) and
// what the new-password page says after a reset removed the passkeys. Kept
// out of the big dictionaries and merged into them, like the team strings.
import type { Locale } from "@/lib/i18n";

const en: Record<string, string> = {
    "stepup.title": "Confirm it's you",
    "stepup.why.passkey": "Before we turn on fingerprint sign-in on this device, we need to check it's you.",
    "stepup.why.password": "Before we change the password, we need to check it's you.",
    "stepup.password": "Current password",
    "stepup.confirm": "Confirm",
    "stepup.checking": "Checking…",
    "stepup.wrong": "That password is wrong. Try again.",
    "stepup.tooMany": "Too many tries. Wait a quarter of an hour, then try again.",
    "stepup.failed": "We couldn't check it's you. Try again.",
    "stepup.retry": "Try again",
    "stepup.usePasskey": "Use your fingerprint or face",
    "stepup.passkeyOnly": "Confirm with your fingerprint or face, on a device where fingerprint sign-in is on.",
    "stepup.noProof": "Your account has no password and no fingerprint sign-in yet. We'll email you a link: open it, make a password, then come back here.",
    "stepup.forgot": "Forgot the password? Email me a link",
    "stepup.sendLink": "Send the link to {email}",
    "stepup.sending": "Sending…",
    "stepup.linkSent": "The link is on its way to {email}. Open it on this device and make a new password.",
    "stepup.later": "Not now",
    "pwreset.done.passkeysRemoved": "To keep your account safe, we turned off fingerprint and face sign-in on every device and signed your other devices out. You can turn fingerprint sign-in on again in Settings.",
    "pwreset.done.passkeysKept": "We couldn't turn off fingerprint sign-in on your account. If you see a device you don't know in Settings, remove it.",
    "pwreset.done.openSettings": "Open Settings",
    "pwreset.done.continue": "Continue",
};

const ar: Record<string, string> = {
    "stepup.title": "تأكد انه انت",
    "stepup.why.passkey": "قبل ما نفعّل الدخول بالبصمة على هذا الجهاز، لازم نتأكد انه انت.",
    "stepup.why.password": "قبل ما نغيّر كلمة السر، لازم نتأكد انه انت.",
    "stepup.password": "كلمة السر الحالية",
    "stepup.confirm": "تأكيد",
    "stepup.checking": "دا نتأكد…",
    "stepup.wrong": "كلمة السر غلط. جرّب مرة ثانية.",
    "stepup.tooMany": "جرّبت هواية مرات. استنى ربع ساعة وجرّب مرة ثانية.",
    "stepup.failed": "ما كدرنا نتأكد انه انت. جرّب مرة ثانية.",
    "stepup.retry": "جرّب مرة ثانية",
    "stepup.usePasskey": "تأكد بالبصمة أو الوجه",
    "stepup.passkeyOnly": "تأكد ببصمتك أو وجهك، من جهاز مفعّل عليه الدخول بالبصمة.",
    "stepup.noProof": "حسابك بعده ما بيه كلمة سر ولا دخول بالبصمة. راح ندزلك رابط على الإيميل: افتحه وسوّي كلمة سر، وبعدين ارجع هنا.",
    "stepup.forgot": "نسيت كلمة السر؟ دزّلي رابط على الإيميل",
    "stepup.sendLink": "دز الرابط على {email}",
    "stepup.sending": "دا ندز…",
    "stepup.linkSent": "اندز الرابط على {email}. افتحه من هذا الجهاز وسوّي كلمة سر جديدة.",
    "stepup.later": "بعدين",
    "pwreset.done.passkeysRemoved": "حتى نحمي حسابك، شلنا الدخول بالبصمة والوجه من كل الأجهزة وطلّعنا أجهزتك الثانية من الحساب. تكدر ترجع تفعّل الدخول بالبصمة من الإعدادات.",
    "pwreset.done.passkeysKept": "ما كدرنا نشيل الدخول بالبصمة من حسابك. إذا شفت بالإعدادات جهاز ما تعرفه، احذفه.",
    "pwreset.done.openSettings": "افتح الإعدادات",
    "pwreset.done.continue": "كمّل",
};

export function stepUpTranslations(locale: Locale): Record<string, string> {
    return locale === "ar" ? ar : en;
}
