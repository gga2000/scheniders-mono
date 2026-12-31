"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Eye,
    EyeOff,
    Mail,
    Lock,
    Loader2,
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    ChevronDown,
    Building2,
    Phone,
    MapPin,
    Shirt,
    SprayCan,
    Sparkles,
    Smartphone,
    Sofa,
    Car,
    Baby,
    Scissors,
    BookOpen,
    Watch,
    UtensilsCrossed,
    Gift,
    Package,
    ShieldCheck,
    Lightbulb,
    type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { TERMS_VERSION } from "@/lib/legal-contact";
import { useRouter } from "next/navigation";
import { governorateLabel, IRAQ_GOVERNORATES, isValidIraqiMobile, normalizeIraqiMobile, resolveI18n, toLatinDigits } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { BUSINESS_TYPES, type BusinessTypeId } from "@/lib/business-types";
import { rememberMethod } from "@/lib/last-login-method";
import { SIGNUP_STEPS, type SignupStep } from "@/lib/signup-draft";
import type { SignupHandover } from "@/lib/signup-handover";
import { forgetAnswers } from "@/lib/signup-kept-answers";
import { forgetSignupVisit, resumeSignupVisit, saveSignupVisit, signupVisitId } from "@/lib/signup-visit";
import { forgetWaitingSignup, keepWaitingSignup, readWaitingSignup } from "@/lib/signup-waiting";
import { useSecondsUntil } from "@/hooks/use-seconds-until";
import type { SignupDraft } from "@/hooks/use-signup-draft";
import { useSignupGoogle, type GoogleAtSignup } from "@/hooks/use-signup-google";
import { WaitingShopCard, type NewShop } from "@/components/auth/waiting-shop";
import { useIsMobile } from "@/hooks/use-mobile";
import { FIRST_PAGE } from "@/lib/first-page";
import { takeShopOpening } from "@/lib/shop-opening";
import { sendSignupConfirmMail } from "@/lib/signup-confirm-mail";
import { supabase } from "@/lib/supabase";
import { AuthCaptcha, useAuthCaptcha } from "@/components/auth/auth-captcha";
import { EnterNewShop } from "@/components/auth/enter-new-shop";
import { SignupPhoneCheck, useSignupPhoneCodeSwitch } from "@/components/auth/signup-phone-check";
import {
    SignupDetailsFix,
    signupFixSavingLabel,
    useSignupFix,
    type SignupDetails,
    type SignupFixChange,
    type SignupFixField,
} from "@/components/auth/signup-details-fix";
import { SignupGoogleAccount } from "@/components/auth/signup-google-account";
import { SignupGoogleDoor } from "@/components/auth/signup-google-door";
import { StoreAddressField, StoreAddressLine, storeAddressSendable } from "@/components/auth/store-address-field";
import { PasswordRule } from "@/components/auth/password-rule";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import { WeakPasswordNote } from "@/components/auth/weak-password-note";
import { LeakedPasswordNote } from "@/components/auth/leaked-password-note";
import { useLeakedPassword } from "@/hooks/use-leaked-password";
import { strongPasswordSuggestion } from "@/lib/leaked-password";
import {
    PASSWORD_LONG_LENGTH,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    passwordIsWeak,
    passwordLongEnough,
    passwordTips,
    WEAK_PASSWORD_MESSAGE_KEYS,
    weakPasswordReason,
} from "@/lib/password-policy";
import { trackSignupComplete } from "@/lib/fermi-pixel";
import { countSignupStep } from "@/lib/fermi-visit";
import { reportError } from "@/lib/report-error";
import { TRIAL_DAYS } from "@/lib/trial";
import { latinDigitsValue } from "@/lib/latin-digits-input";

const BUSINESS_TYPE_ICONS: Record<string, LucideIcon> = {
    Shirt,
    SprayCan,
    Sparkles,
    Smartphone,
    Sofa,
    Car,
    Baby,
    Scissors,
    BookOpen,
    Watch,
    UtensilsCrossed,
    Gift,
    Package,
};

/** Where the owner is among the questions, with the way back to the one before. */
function StepBar({ step, onBack }: { step: SignupStep; onBack: () => void }) {
    const { t } = useLanguage();
    const at = SIGNUP_STEPS.indexOf(step);
    return (
        <div className="flex h-11 items-center gap-3" data-testid="signup-steps" data-step={step}>
            {at > 0 && (
                <button
                    type="button"
                    onClick={onBack}
                    aria-label={t("signup.step.back")}
                    data-testid="signup-step-back"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#E2DCCF] bg-white text-[#1E1E1E] hover:border-[#1E1E1E]"
                >
                    <ArrowLeft className="h-[18px] w-[18px]" aria-hidden />
                </button>
            )}
            <div role="img" aria-label={t("signup.step.at", { at: at + 1, of: SIGNUP_STEPS.length })} className="flex flex-1 gap-1.5">
                {SIGNUP_STEPS.map((name, i) => (
                    <span key={name} className={`h-1.5 flex-1 rounded-full ${i <= at ? "bg-[#E5243B]" : "bg-[#E2DCCF]"}`} />
                ))}
            </div>
        </div>
    );
}

/** How the parts of the form that are already the store's look while its owner fixes the email or phone. */
const LOCKED = "opacity-55 select-none";

/** A field the form can point at: its mistake shows under it and the page scrolls to it. */
type SignupField = "sells" | "businessName" | "storeAddress" | "email" | "password" | "phone";

/** The question each field belongs to: pointing at a mistake opens its question. */
const FIELD_STEP: Record<SignupField, SignupStep> = {
    sells: "sells",
    businessName: "shop",
    storeAddress: "shop",
    email: "account",
    password: "account",
    phone: "phone",
};

const FIELD_IDS: Record<SignupField, string> = {
    sells: "signup-sells",
    businessName: "signup-business-name",
    storeAddress: "signup-store-address",
    email: "signup-email",
    password: "signup-password",
    phone: "signup-phone",
};

/** How the page left open after sign-up asks whether the email was confirmed elsewhere. */
const WAIT_FAST_EVERY_MS = 4_000;
const WAIT_SLOW_EVERY_MS = 10_000;
/** Every 4 s for the first 10 minutes, then every 10 s, then not at all after 30 minutes. */
const WAIT_FAST_MS = 10 * 60_000;
const WAIT_GIVE_UP_MS = 30 * 60_000;
/** The mail server sends one confirm link a minute to an address. */
const RESEND_AFTER_MS = 60_000;

function isConfirmedAnswer(body: unknown): boolean {
    if (typeof body !== "object" || body === null || !("data" in body)) return false;
    const { data } = body;
    return typeof data === "object" && data !== null && "confirmed" in data && data.confirmed === true;
}

/** Something, an @, a dot and something: the server checks the rest. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** One line under the last button: pressing it agrees to the two pages, which open beside the form so nothing typed is lost. */
function TermsLine({ dir }: { dir: "rtl" | "ltr" }) {
    const { t, language } = useLanguage();
    const hash = language === "ar" ? "#ar" : "";
    const link = (href: string, label: string) => (
        <a key={href} href={`${href}${hash}`} target="_blank" rel="noopener" className="font-semibold text-[#1E1E1E] underline underline-offset-4">
            {label}
        </a>
    );
    return (
        <p dir={dir} data-testid="signup-terms" className="mt-3.5 text-center text-[13px] leading-relaxed text-[#1E1E1E]">
            {t("signup.terms.line").split(/(\{terms\}|\{privacy\})/).map((part) =>
                part === "{terms}" ? link("/legal/terms", t("signup.terms.terms")) : part === "{privacy}" ? link("/legal/privacy", t("signup.terms.privacy")) : part,
            )}
        </p>
    );
}

/** What is wrong with a field, right under it. */
function FieldError({ id, message, dir }: { id: string; message: string | null; dir: "rtl" | "ltr" }) {
    if (!message) return null;
    return (
        <p id={id} role="alert" className="mt-2 flex items-start gap-1.5 text-[13px] font-medium text-[#C81E33]" data-testid={id}>
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span dir={dir} className="text-left">{message}</span>
        </p>
    );
}

/**
 * The sign-up form. It opens filled in with what usefermi.com's sign-up sheet
 * already asked, or with its own answers on the way back from Google
 * (`handover`, read by the page on the server), so the server HTML carries the
 * whole form, ready before the page's code has loaded.
 */
export function SignupForm({ handover, startId, googleAtSignup, draft, onShopReady }: {
    handover: SignupHandover;
    /** The unfinished visit a come-back link opened. */
    startId: string | null;
    googleAtSignup: GoogleAtSignup;
    /** The shop as answered so far; the page draws it beside the form. */
    draft: SignupDraft;
    /** The shop exists: the page shows it beside the form. */
    onShopReady: (shop: NewShop) => void;
}) {
    const isDesktop = !useIsMobile(1024);
    const [shop, setShop] = useState<NewShop | null>(null);
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();

    const google = useSignupGoogle(googleAtSignup);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [contactPhone, setContactPhone] = useState(handover.phone);
    /** The governorate's Arabic name, the way shops' cities are stored and matched. */
    const [city, setCity] = useState(handover.city);
    const { step, goTo, sells, name: businessName, setName: setBusinessName, address: storeAddress } = draft;
    /** The address is offered from the name; its field opens when the owner wants another, or it cannot be used. */
    const [addressOpen, setAddressOpen] = useState(false);
    /** The question on screen came by a press, so it moves in; the page's first one is simply there. */
    const [moved, setMoved] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    /** A problem with no field of its own (security check, network), shown by the button. */
    const [error, setError] = useState<string | null>(null);
    /** The field that stops the form; `message` is null where the field shows its own reason. */
    const [fieldError, setFieldError] = useState<{ field: SignupField; message: string | null } | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    /** The new shop's name once its owner is signed in: the film plays over this page, and then their shop opens. */
    const [opening, setOpening] = useState<string | null>(null);
    /** The address the confirm link went to, when the owner has to press it first; the form is replaced by "check your email". */
    const [sentTo, setSentTo] = useState<string | null>(null);
    /**
     * Lets this page ask whether the new account's email is confirmed yet: the
     * link is mostly opened on the owner's phone, and this page then carries
     * on here by itself (lib/signup-wait.ts).
     */
    const [waitTicket, setWaitTicket] = useState<{ userId: string; ticket: string } | null>(null);
    /** The email was confirmed on another device: this page signs in and opens the app. */
    const [confirmedElsewhere, setConfirmedElsewhere] = useState(false);
    /** What the new account holds now; its owner may fix the email and phone until the email is confirmed. */
    const [savedDetails, setSavedDetails] = useState<SignupDetails | null>(null);
    /** Back on the form to fix the email or phone: everything else is already the store's, and locked. */
    const [fixing, setFixing] = useState(false);
    /** When the next confirm link can go out, and the seconds left until then. */
    const [resendAt, setResendAt] = useState(0);
    const resendIn = useSecondsUntil(resendAt);
    const captcha = useAuthCaptcha();
    // While the console's switch is on, the owner proves their WhatsApp number with a code (B11).
    const phoneCode = useSignupPhoneCodeSwitch();
    const [phoneProof, setPhoneProof] = useState<string | null>(null);

    // The form arrives in the page's HTML, so on a slow phone the owner can type
    // (or the browser can autofill) seconds before the page's code runs. React's
    // next render would write the state back over those fields and wipe them, so
    // take what the fields hold into state first. Looked up by id: the fields
    // carry no name, so a submit before the code runs sends nothing anywhere.
    const formRef = useRef<HTMLFormElement>(null);
    useEffect(() => {
        const fields = formRef.current?.elements;
        if (!fields) return;
        const typed = (id: string): string | null => {
            const field = fields.namedItem(id);
            return field instanceof HTMLInputElement || field instanceof HTMLSelectElement ? field.value : null;
        };
        const early = {
            businessName: typed("signup-business-name"),
            email: typed("signup-email"),
            password: typed("signup-password"),
            phone: typed("signup-phone"),
            city: typed("signup-governorate"),
        };
        if (early.businessName !== null) setBusinessName(early.businessName);
        if (early.email !== null) setEmail(early.email);
        if (early.password !== null) setPassword(early.password);
        if (early.phone !== null) setContactPhone(toLatinDigits(early.phone));
        if (early.city !== null) setCity(early.city);
    }, [setBusinessName]);

    // Opened past the number, because usefermi.com or a come-back link had it: kept from here, as after pressing Next on it.
    const [openedWith] = useState({ handover, startId, step });
    useEffect(() => {
        if (openedWith.startId) resumeSignupVisit(openedWith.startId);
        if (openedWith.step === "account" && openedWith.handover.phone !== "") saveSignupVisit(openedWith.handover);
    }, [openedWith]);

    // Refreshed while the new shop was opening: its owner is signed in already.
    useEffect(() => {
        if (takeShopOpening()) router.replace(FIRST_PAGE);
    }, [router]);

    // A refresh brings "check your email" back. Read after the first render: the server HTML carries the form.
    useEffect(() => {
        const waiting = readWaitingSignup();
        if (!waiting) return;
        setSentTo(waiting.email);
        setEmail(waiting.email);
        setContactPhone(waiting.phone ?? "");
        setSavedDetails({ email: waiting.email, phone: waiting.phone });
        setWaitTicket(waiting.ticket);
        if (waiting.shop) {
            setBusinessName(waiting.shop.name);
            setShop(waiting.shop);
            onShopReady(waiting.shop);
        }
    }, [setBusinessName, onShopReady]);

    // Every new mistake brings its field into view and puts the cursor in it,
    // so one far up the form is never missed below the button.
    useEffect(() => {
        if (!fieldError) return;
        countSignupStep({ event: "Sign-up mistake", field: fieldError.field });
        const target = document.getElementById(FIELD_IDS[fieldError.field]);
        if (!target) return;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
        const focusable = target.matches("input, select, button") ? target : target.querySelector<HTMLElement>("input, select, button");
        focusable?.focus({ preventScroll: true });
    }, [fieldError]);

    /** Every way to a mistake goes through here: its question opens, then the effect above brings the field up. */
    const pointAt = (mistake: { field: SignupField; message: string | null } | null) => {
        if (mistake) openStep(FIELD_STEP[mistake.field]);
        if (mistake?.field === "storeAddress") setAddressOpen(true);
        setFieldError(mistake);
    };
    const openStep = (next: SignupStep) => {
        if (next === step) return;
        setMoved(true);
        goTo(next);
    };

    const errorFor = (field: SignupField) => (fieldError?.field === field ? fieldError.message : null);
    /** Editing the field the mistake is in takes the message away. */
    const clearError = (field: SignupField) => setFieldError((current) => (current?.field === field ? null : current));
    const borderFor = (field: SignupField) =>
        errorFor(field)
            ? "border-[#E5243B] hover:border-[#E5243B] focus:border-[#E5243B]"
            : "border-[#E2DCCF] hover:border-[#CFC8B9] focus:border-[#1E1E1E]";

    const longEnough = passwordLongEnough(password);
    // A password in the leaked lists is refused by Supabase whatever its
    // strength: known while typing, or from the server's answer to this very
    // password. It gets the leak note, never the "we accept it" one.
    const leakedWhileTyping = useLeakedPassword(password);
    const [refusedAsLeaked, setRefusedAsLeaked] = useState<string | null>(null);
    const leaked = longEnough && (leakedWhileTyping || refusedAsLeaked === password);
    // One random strong password per visit, offered whenever the typed one is leaked.
    const [strongSuggestion] = useState(strongPasswordSuggestion);
    const leakFix = leaked ? strongSuggestion : null;
    const takeLeakFix = (fixed: string) => {
        clearError("password");
        setPassword(fixed);
        // Shown, so the owner sees (and remembers) what it became.
        setShowPassword(true);
    };
    // Accepted all the same (Ali): said so kindly, and asked again in a week.
    const weak = longEnough && !leaked && passwordIsWeak(password);
    const tips = passwordTips(password);

    /**
     * The account is created unconfirmed, so it cannot sign in until its owner
     * opens the link Supabase mails. The sign-up call spent the first CAPTCHA
     * token; Supabase checks its own.
     */
    const sendConfirmMail = async (address: string): Promise<boolean> => {
        const captchaToken = await captcha.fresh();
        const resendError = await sendSignupConfirmMail(address, captchaToken);
        captcha.reset();
        if (!resendError) setResendAt(Date.now() + RESEND_AFTER_MS);
        return !resendError;
    };

    const handleResend = async () => {
        if (!sentTo) return;
        setError(null);
        setSuccess(null);
        setIsLoading(true);
        const sent = await sendConfirmMail(sentTo);
        setIsLoading(false);
        if (sent) setSuccess(t("signup.confirmResent"));
        else setError(t("signup.confirmSendFailed"));
    };

    /**
     * The email is confirmed (on the phone, most often): sign in here with the
     * email and password just typed, through Supabase like any sign-in, and open
     * the app where the confirm link would have.
     */
    const continueHere = useCallback(async () => {
        if (!sentTo) return;
        // After a refresh the password is not here any more: the login page asks for it.
        if (password === "") {
            forgetWaitingSignup();
            router.push("/login");
            return;
        }
        setError(null);
        setIsLoading(true);
        const captchaToken = await captcha.fresh();
        if (captcha.enabled && !captchaToken) {
            setError(t("signup.wait.captcha"));
            setIsLoading(false);
            return;
        }
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: sentTo, password, options: { captchaToken } });
        captcha.reset();
        if (signInError) {
            setError(t("signup.wait.signInFailed"));
            setIsLoading(false);
            return;
        }
        forgetWaitingSignup();
        // Where the confirm link would have opened the app (sendConfirmMail).
        router.push(FIRST_PAGE);
    }, [sentTo, password, captcha, t, router]);

    // While "check your email" is up, ask every few seconds (and as soon as the
    // owner comes back to this tab) whether the link was opened elsewhere.
    useEffect(() => {
        if (!waitTicket || confirmedElsewhere) return;
        let stopped = false;
        let asking = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const started = Date.now();
        const ask = async () => {
            if (stopped || asking) return;
            asking = true;
            clearTimeout(timer);
            const res = await fetch("/api/auth/signup/wait", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ user_id: waitTicket.userId, ticket: waitTicket.ticket }),
                // Offline for a moment (the owner is on their phone): the next round asks again.
            }).catch(() => null);
            asking = false;
            if (stopped) return;
            if (res?.ok) {
                const body: unknown = await res.json().catch(() => null);
                if (isConfirmedAnswer(body)) {
                    stopped = true;
                    setConfirmedElsewhere(true);
                    void continueHere();
                    return;
                }
            } else if (res && res.status !== 429) {
                // The ticket is not known or has run out: the owner signs in from the link or the login page.
                stopped = true;
                forgetWaitingSignup();
                return;
            }
            const waited = Date.now() - started;
            if (waited > WAIT_GIVE_UP_MS) return;
            timer = setTimeout(ask, waited < WAIT_FAST_MS ? WAIT_FAST_EVERY_MS : WAIT_SLOW_EVERY_MS);
        };
        timer = setTimeout(ask, WAIT_FAST_EVERY_MS);
        const onBack = () => {
            if (document.visibilityState === "visible") void ask();
        };
        document.addEventListener("visibilitychange", onBack);
        window.addEventListener("focus", onBack);
        return () => {
            stopped = true;
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", onBack);
            window.removeEventListener("focus", onBack);
        };
    }, [waitTicket, confirmedElsewhere, continueHere]);

    const signupFix = useSignupFix({ ticket: waitTicket, captcha, details: savedDetails });

    /** A fix was saved: the page shows what the account holds now, and where the new link went. */
    const onFixed = (details: SignupDetails, field: SignupFixField) => {
        setSavedDetails(details);
        keepWaitingSignup({ email: details.email, phone: details.phone, ticket: waitTicket, shop });
        if (field === "email") setResendAt(Date.now() + RESEND_AFTER_MS);
        setSentTo(details.email);
        setEmail(details.email);
        setContactPhone(details.phone ?? "");
        setError(null);
        setSuccess(field === "email" ? t("signup.fix.emailSaved", { email: details.email }) : t("signup.fix.phoneSaved"));
    };

    // A question that came by a press takes the cursor, so its answer can be typed at once.
    // Not the email on a phone while Google is offered: the keyboard would push that button off the screen.
    const firstOfAccount = google.email !== null || (google.offered && !isDesktop) ? null : FIELD_IDS.email;
    useEffect(() => {
        const field = { sells: null, shop: FIELD_IDS.businessName, phone: FIELD_IDS.phone, account: firstOfAccount }[step];
        if (moved && field) document.getElementById(field)?.focus();
    }, [moved, step, firstOfAccount]);

    // Back on the form, the cursor goes to the email, the field most often mistyped.
    useEffect(() => {
        if (!fixing) return;
        const field = document.getElementById(FIELD_IDS.email);
        if (!field) return;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        field.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
        field.focus({ preventScroll: true });
    }, [fixing]);

    const startFixing = () => {
        setError(null);
        setSuccess(null);
        setFieldError(null);
        setFixing(true);
    };

    /** Leaves the form as it was saved. */
    const stopFixing = () => {
        if (savedDetails) {
            setEmail(savedDetails.email);
            setContactPhone(savedDetails.phone ?? "");
        }
        setError(null);
        setFieldError(null);
        setFixing(false);
    };

    /** The form's button while fixing: only what changed is sent. */
    const handleFixSubmit = async () => {
        if (!savedDetails) return;
        setError(null);
        setSuccess(null);
        const change: SignupFixChange = {};
        if (email.trim().toLowerCase() !== savedDetails.email.toLowerCase()) change.email = email;
        const typedPhone = contactPhone.trim();
        if (typedPhone.length === 0) {
            // A number the store already has can be fixed, not taken away here.
            if (savedDetails.phone) {
                setFieldError({ field: "phone", message: t("signup.err.phoneInvalid") });
                return;
            }
        } else if (normalizeIraqiMobile(typedPhone) !== savedDetails.phone) {
            change.phone = typedPhone;
            change.phoneProof = phoneCode.on === true ? phoneProof : undefined;
            if (phoneCode.on === true && phoneProof === null) {
                setFieldError({ field: "phone", message: t("signup.fix.phoneUnverified") });
                return;
            }
        }
        if (change.email === undefined && change.phone === undefined) {
            setFixing(false);
            return;
        }
        const outcome = await signupFix.save(change);
        if (outcome.ok) {
            onFixed(outcome.details, change.email !== undefined ? "email" : "phone");
            setFixing(false);
            return;
        }
        // The email may have moved even though the phone was refused.
        if (outcome.details) {
            setSavedDetails(outcome.details);
            setSentTo(outcome.details.email);
        }
        if (outcome.field) setFieldError({ field: outcome.field, message: t(outcome.messageKey) });
        else setError(t(outcome.messageKey));
    };

    const toggleSells = (id: BusinessTypeId) => {
        clearError("sells");
        draft.toggleSells(id);
    };

    /** The first field, top to bottom, that stops the form, and what to tell the owner. */
    const firstMistake = (): { field: SignupField; message: string | null } | null => {
        if (sells.length === 0) return { field: "sells", message: t("signup.err.sells") };
        if (businessName.trim().length === 0) return { field: "businessName", message: t("signup.err.businessName") };
        // The address field says itself why it cannot be used yet.
        if (!storeAddressSendable(storeAddress.state)) return { field: "storeAddress", message: null };
        // Can be skipped, but a number that is there must be an Iraqi mobile: it is the store's WhatsApp.
        if (contactPhone.trim().length > 0 && !isValidIraqiMobile(contactPhone)) {
            return { field: "phone", message: t("signup.err.phoneInvalid") };
        }
        if (phoneCode.on === true && phoneProof === null) return { field: "phone", message: t("signup.code.again") };
        // Google has answered for the email, and needs no password.
        if (google.email === null) {
            const typedEmail = email.trim();
            if (typedEmail.length === 0) return { field: "email", message: t("signup.err.emailMissing") };
            if (!EMAIL_SHAPE.test(typedEmail)) return { field: "email", message: t("signup.err.emailInvalid") };
            if (!longEnough) return { field: "password", message: t("signup.err.passwordShort", { n: PASSWORD_MIN_LENGTH }) };
            // The leak note under the field says why, and how to fix it.
            if (leaked) return { field: "password", message: null };
        }
        return null;
    };

    /** The questions one after the other: the next one opens once this one is answered. */
    const nextStep = () => {
        setError(null);
        const mistake = firstMistake();
        if (mistake && SIGNUP_STEPS.indexOf(FIELD_STEP[mistake.field]) <= SIGNUP_STEPS.indexOf(step)) {
            pointAt(mistake);
            return;
        }
        // Next without a number is most often a miss: the button under it goes on without one.
        if (step === "phone" && contactPhone.trim() === "") {
            pointAt({ field: "phone", message: t("signup.err.phoneMissing") });
            return;
        }
        setFieldError(null);
        if (step === "phone") saveSignupVisit(answers());
        openStep(neighbour(1));
    };

    /** The question before this one, or after it. */
    const neighbour = (by: 1 | -1): SignupStep => SIGNUP_STEPS[SIGNUP_STEPS.indexOf(step) + by] ?? step;

    const skipPhone = () => {
        setContactPhone("");
        clearError("phone");
        setError(null);
        openStep("account");
    };

    /** Everything answered so far. */
    const answers = (): SignupHandover => ({ name: businessName, phone: contactPhone, slug: storeAddress.slug, sells, city });

    /** The server's refusals that belong to one field: the password, or an email already used. */
    const serverFieldError = (data: { code?: unknown; reasons?: unknown; field?: unknown }) => {
        if (data.code === "weak_password") {
            const reason = weakPasswordReason(data.reasons);
            // The leak note under the field says why, and how to fix it.
            if (reason === "leaked") return { field: "password" as const, message: null };
            return { field: "password" as const, message: t(WEAK_PASSWORD_MESSAGE_KEYS[reason], { n: PASSWORD_MIN_LENGTH }) };
        }
        if (data.code === "email_taken") return { field: "email" as const, message: t("signup.err.emailTaken") };
        if (data.code === "invalid") {
            if (data.field === "email") return { field: "email" as const, message: t("signup.err.emailInvalid") };
            if (data.field === "password") {
                return { field: "password" as const, message: t("signup.err.passwordShort", { n: PASSWORD_MIN_LENGTH }) };
            }
            if (data.field === "business_name") return { field: "businessName" as const, message: t("signup.err.businessName") };
            if (data.field === "contact_phone") return { field: "phone" as const, message: t("signup.err.phoneInvalid") };
        }
        return null;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (fixing) {
            await handleFixSubmit();
            return;
        }
        if (step !== "account") {
            nextStep();
            return;
        }
        setError(null);
        setSuccess(null);
        const mistake = firstMistake();
        pointAt(mistake);
        if (mistake) return;
        setIsLoading(true);

        try {
            const res = await fetch(google.email === null ? "/api/auth/signup" : "/api/auth/signup/google", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...(google.email === null && { email: email.trim(), password }),
                    business_name: businessName.trim(),
                    business_types: sells,
                    slug: storeAddress.slug,
                    contact_phone: contactPhone.trim() || undefined,
                    city: city.trim() || undefined,
                    captcha_token: captcha.token,
                    phone_proof: phoneCode.on === true ? (phoneProof ?? undefined) : undefined,
                    terms_version: TERMS_VERSION,
                    start_id: signupVisitId() ?? undefined,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                // The server spent this token whatever the outcome.
                captcha.reset();
                setIsLoading(false);
                if (data.code === "google_gone") {
                    google.lost();
                    return;
                }
                if (data.code === "has_shop") {
                    // Made a moment ago, by a second press or in another tab.
                    router.push(FIRST_PAGE);
                    return;
                }
                if (data.code === "slug_taken") {
                    // Shown at the address field, with a free one to take.
                    storeAddress.markTaken(storeAddress.slug, typeof data.suggestion === "string" ? data.suggestion : null);
                    pointAt({ field: "storeAddress", message: null });
                    return;
                }
                if (data.code === "phone_unverified") {
                    // The proof ran out or the switch was turned on while the page was open.
                    setPhoneProof(null);
                    phoneCode.markOn();
                    pointAt({ field: "phone", message: t("signup.code.again") });
                    return;
                }
                const onField = serverFieldError(data);
                if (onField) {
                    if (data.code === "weak_password" && weakPasswordReason(data.reasons) === "leaked") setRefusedAsLeaked(password);
                    pointAt(onField);
                    return;
                }
                countSignupStep({ event: "Sign-up failed", reason: typeof data.code === "string" ? data.code : String(res.status) });
                setError(
                    data.code === "captcha_failed"
                        ? t("signup.captchaRejected")
                        : data.code === "captcha_unavailable"
                          ? t("signup.err.captchaUnavailable")
                          : data.code === "slug_invalid"
                            ? t("signup.addressInvalid")
                            : res.status === 429
                              ? t("signup.err.tooMany")
                              : t("signup.err.failed"),
                );
                return;
            }

            forgetAnswers();
            forgetSignupVisit();
            countSignupStep({ event: "Shop made" });
            // An image request to Meta, no script on this page (lib/fermi-pixel.ts).
            trackSignupComplete({ email: google.email ?? email.trim(), phone: contactPhone, sells }).catch((pixelError: unknown) =>
                reportError(pixelError, { tags: { feature: "fermi-pixel" } }),
            );

            // The answer signed the new owner in: into the shop, and the email is confirmed from there.
            if (data.signed_in === true) {
                rememberMethod(google.email === null ? "email" : "google");
                setOpening(businessName.trim());
                return;
            }

            // The shop is made but its door did not open: the owner presses the mailed link first.
            // UX2-18: if this browser still holds a session for a DIFFERENT
            // account, it must be cleared before signing in as the new one.
            // supabase-js reports a missing session as success, so an error
            // here means an old session really is still attached: stop and
            // say so rather than signing in on top of another tenant.
            const { error: signOutError } = await supabase.auth.signOut();
            if (signOutError) {
                setError(t("signup.signOutFailed"));
                setIsLoading(false);
                return;
            }
            const address = email.trim();
            // The server mailed the link already, unless it says that it could not.
            const mailed = data.mail_sent === true;
            if (mailed) setResendAt(Date.now() + RESEND_AFTER_MS);
            const sent = mailed || (await sendConfirmMail(address));
            setSentTo(address);
            // As the server saved them: the email in small letters, the mobile as 07XXXXXXXXX.
            const details = { email: address.toLowerCase(), phone: normalizeIraqiMobile(contactPhone) };
            setSavedDetails(details);
            // Live at its address from this moment, email confirmed or not.
            const ready = typeof data.tenant_slug === "string" && !data.partial_failure
                ? { name: businessName.trim(), slug: data.tenant_slug }
                : null;
            if (ready) {
                setShop(ready);
                onShopReady(ready);
            }
            const ticket = typeof data.user_id === "string" && typeof data.wait_ticket === "string"
                ? { userId: data.user_id, ticket: data.wait_ticket }
                : null;
            if (ticket) setWaitTicket(ticket);
            keepWaitingSignup({ ...details, ticket, shop: ready });
            if (!sent) setError(t("signup.confirmSendFailed"));
            setIsLoading(false);
        } catch {
            setError(t("signup.err.network"));
            setIsLoading(false);
        }
    };

    // A pick list, not a text box: every shop names its governorate the same way.
    // A native select opens the phone's own picker and works before the page's code loads.
    const cityField = (
        <div>
            <label htmlFor="signup-governorate" className="block text-[13px] font-semibold text-[#1E1E1E] mb-2">{t("signup.city")}</label>
            <div className="relative group">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                    <MapPin className="w-4 h-4 text-[#A8A196] group-focus-within:text-[#1E1E1E] transition-colors" />
                </div>
                <select
                    id="signup-governorate"
                    data-testid="signup-governorate"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    disabled={fixing}
                    className={`w-full h-[52px] disabled:cursor-not-allowed disabled:opacity-55 appearance-none pl-10 pr-9 rounded-2xl bg-white border border-[#E2DCCF] text-[15.5px] ${city === "" ? "text-[#C2BCB0]" : "text-[#1E1E1E]"} shadow-[0_1px_2px_rgba(30,30,30,0.04)] hover:border-[#CFC8B9] focus:border-[#1E1E1E] focus:outline-none focus:ring-4 focus:ring-[#E5243B]/50 transition cursor-pointer`}
                >
                    <option value="" disabled>
                        {t("signup.cityPlaceholder")}
                    </option>
                    {IRAQ_GOVERNORATES.map((g) => (
                        <option key={g.code} value={g.name} className="text-[#1E1E1E]">
                            {governorateLabel(g.name, language)}
                        </option>
                    ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                    <ChevronDown className="w-4 h-4 text-[#A8A196] group-focus-within:text-[#1E1E1E] transition-colors" aria-hidden />
                </div>
            </div>
        </div>
    );

    /** Everything answered so far goes along, so that the way back from Google ends on the last question. */
    const goToGoogle = () => void google.go(answers());

    /** The questions are on screen: not "check your email", and not the way back to fix one answer. */
    const asking = !sentTo && !fixing;
    /** Each question is a whole answer on screen; the others wait in the page, so what a browser fills in early is kept. */
    const stepClass = (moved ? "animate-pop-in " : "") + "space-y-5";

    return (
        // On a wide screen the questions share one height, so the bar over them does not jump from one to the next.
        <div className={asking ? "lg:min-h-[min(720px,calc(100vh-6rem))]" : undefined}>
            {opening !== null && <EnterNewShop shopName={opening} />}
            {asking && <StepBar step={step} onBack={() => openStep(neighbour(-1))} />}
            <h1 dir={dir} className={`${asking ? "mt-5 " : ""}text-left font-[family-name:var(--font-fermi-display),var(--font-geist-sans)] text-[34px] sm:text-[40px] font-bold leading-[1.15] tracking-tight text-[#1E1E1E]`}>
                {t(asking ? `signup.step.${step}` : "signup.title")}
            </h1>
            <p dir={dir} className="mt-2 text-left text-[15px] text-[#8A847A]">
                {asking && step !== "account" ? t(`signup.step.${step}.hint`) : t("signup.subtitle", { count: TRIAL_DAYS })}
            </p>

                {sentTo && !fixing ? (
                    <div className="mt-8 space-y-4">
                        <div className="flex items-start gap-3 px-4 py-4 rounded-2xl bg-white border border-[#E2DCCF]">
                            <Mail className="w-5 h-5 mt-0.5 text-[#1E1E1E] flex-shrink-0" />
                            <div dir={dir} className="text-left">
                                <p className="text-sm font-semibold text-[#1E1E1E]">{t("signup.checkEmailTitle")}</p>
                                <p className="mt-1 text-sm text-[#5F5A52]">
                                    {t("signup.checkEmailBody")} <span dir="ltr" className="font-medium text-[#1E1E1E]">{sentTo}</span>
                                </p>
                            </div>
                        </div>
                        {/* A mistyped email or phone is fixed here, or back on the form, until the email is confirmed. */}
                        {waitTicket && savedDetails && !confirmedElsewhere && (
                            <div className="space-y-2.5">
                                <SignupDetailsFix
                                    ticket={waitTicket}
                                    details={savedDetails}
                                    onFixed={onFixed}
                                    captcha={captcha}
                                    phoneCodeOn={phoneCode.on === true}
                                    t={t}
                                    dir={dir}
                                />
                                <p dir={dir} className="text-center text-[13px] text-[#8A847A]">
                                    {t("signup.fix.backLead")}{" "}
                                    <button
                                        type="button"
                                        onClick={startFixing}
                                        data-testid="signup-fix-back-to-form"
                                        className="font-semibold text-[#1E1E1E] underline decoration-[#E5243B] decoration-2 underline-offset-4 hover:decoration-[#1E1E1E]"
                                    >
                                        {t("signup.fix.backToForm")}
                                    </button>
                                </p>
                            </div>
                        )}
                        {waitTicket &&
                            (confirmedElsewhere ? (
                                <div role="status" data-testid="signup-confirmed-elsewhere" className="flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-[#E8F8E0]">
                                    {isLoading ? (
                                        <Loader2 className="w-5 h-5 text-green-700 animate-spin flex-shrink-0" />
                                    ) : (
                                        <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                                    )}
                                    <p dir={dir} className="text-left text-sm font-medium text-[#1E1E1E]">{t("signup.wait.confirmed")}</p>
                                </div>
                            ) : (
                                <div role="status" data-testid="signup-waiting" className="flex items-start gap-3 px-4 py-4 rounded-2xl bg-[#FAF8F3] border border-[#ECE8DD]">
                                    <Smartphone className="w-5 h-5 mt-0.5 text-[#1E1E1E] flex-shrink-0" aria-hidden />
                                    <div dir={dir} className="text-left">
                                        <p className="text-sm font-semibold text-[#1E1E1E]">{t("signup.wait.phoneTitle")}</p>
                                        <p className="mt-1 text-sm text-[#5F5A52]">{t("signup.wait.phoneBody")}</p>
                                        <p className="mt-2.5 flex items-center gap-2 text-xs text-[#8A847A]">
                                            <span className="relative flex h-2 w-2" aria-hidden>
                                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22C55E] opacity-60 motion-reduce:animate-none" />
                                                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#22C55E]" />
                                            </span>
                                            {t("signup.wait.watching")}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        {error && (
                            <div className="flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-[#FCEEF1]">
                                <AlertCircle className="w-[18px] h-[18px] text-[#E5243B] flex-shrink-0" />
                                <p dir={dir} className="text-left text-sm text-[#1E1E1E]">{error}</p>
                            </div>
                        )}
                        {success && (
                            <div className="flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-[#E8F8E0]">
                                <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                                <p dir={dir} className="text-left text-sm text-[#1E1E1E]">{success}</p>
                            </div>
                        )}
                        <AuthCaptcha captcha={captcha} />
                        {confirmedElsewhere ? (
                            // Shown only when signing in here did not go through: try again, or use the login page.
                            error && !isLoading && (
                                <div className="space-y-3">
                                    <button
                                        type="button"
                                        onClick={() => void continueHere()}
                                        className="w-full h-[54px] rounded-2xl font-semibold text-[15px] text-white bg-[#1E1E1E] hover:bg-black transition-colors"
                                    >
                                        {t("signup.wait.continue")}
                                    </button>
                                    <Link href="/login" className="block text-center text-[14px] font-semibold text-[#1E1E1E] underline decoration-[#E5243B] decoration-[3px] underline-offset-4">
                                        {t("signup.signIn")}
                                    </Link>
                                </div>
                            )
                        ) : (
                        <button
                            type="button"
                            onClick={handleResend}
                            disabled={isLoading || resendIn > 0}
                            className="w-full h-[54px] rounded-2xl font-semibold text-[15px] text-[#1E1E1E] bg-white border border-[#E2DCCF] hover:border-[#1E1E1E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                            {isLoading ? (
                                <span className="flex items-center justify-center gap-2">
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    {t("signup.confirmSending")}
                                </span>
                            ) : (
                                resendIn > 0 ? t("signup.confirmResendIn", { seconds: resendIn }) : t("signup.confirmResend")
                            )}
                        </button>
                        )}
                        {shop && !isDesktop && <WaitingShopCard {...shop} />}
                    </div>
                ) : (
                <form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
                    {fixing && (
                        <div className="flex items-start gap-3 rounded-2xl border border-[#E2DCCF] bg-white px-4 py-3.5" data-testid="signup-fixing-note">
                            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#8A847A]" aria-hidden />
                            <div dir={dir} className="text-left">
                                <p className="text-sm font-semibold text-[#1E1E1E]">{t("signup.fix.formTitle")}</p>
                                <p className="mt-1 text-[13px] text-[#5F5A52]">{t("signup.fix.formBody")}</p>
                            </div>
                        </div>
                    )}
                    <div hidden={step !== "sells"} className={stepClass}>
                        {/* What do you sell (B10) */}
                        <fieldset id="signup-sells" aria-describedby={errorFor("sells") ? "signup-sells-error" : undefined}>
                            <legend className="sr-only">{t("signup.sells")}</legend>
                            <div className="grid grid-cols-2 gap-2">
                                {BUSINESS_TYPES.map((type) => {
                                    const Icon = BUSINESS_TYPE_ICONS[type.icon] ?? Package;
                                    const picked = sells.includes(type.id);
                                    return (
                                        <button
                                            key={type.id}
                                            type="button"
                                            aria-pressed={picked}
                                            data-testid={`signup-sells-${type.id}`}
                                            onClick={() => toggleSells(type.id)}
                                            className={`flex min-h-12 items-center gap-2.5 rounded-2xl border px-3.5 py-2 text-left text-[13.5px] font-medium transition active:scale-[0.98] ${
                                                picked
                                                    ? "border-[#1E1E1E] bg-[#1E1E1E] text-white shadow-[0_8px_20px_-12px_rgba(30,30,30,0.55)]"
                                                    : "border-[#E2DCCF] bg-white text-[#1E1E1E] shadow-[0_1px_2px_rgba(30,30,30,0.04)] hover:-translate-y-px hover:border-[#1E1E1E]"
                                            }`}
                                        >
                                            <Icon className={`h-4 w-4 flex-shrink-0 ${picked ? "text-[#E5243B]" : "text-[#A8A196]"}`} />
                                            <span dir={dir}>{resolveI18n(type.label_i18n, language)}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            <FieldError id="signup-sells-error" message={errorFor("sells")} dir={dir} />
                        </fieldset>
                    </div>

                    <div hidden={step !== "shop"} className={stepClass}>

                        {/* Business Name */}
                        <div>
                            <label htmlFor="signup-business-name" className="sr-only">{t("signup.businessName")}</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none">
                                    <Building2 className="w-[18px] h-[18px] text-[#A8A196] group-focus-within:text-[#1E1E1E] transition-colors" />
                                </div>
                                <input
                                    id="signup-business-name"
                                    type="text"
                                    value={businessName}
                                    onChange={(e) => {
                                        clearError("businessName");
                                        setBusinessName(e.target.value);
                                    }}
                                    placeholder={t("signup.businessNamePlaceholder")}
                                    required
                                    aria-invalid={errorFor("businessName") ? true : undefined}
                                    aria-describedby={errorFor("businessName") ? "signup-business-name-error" : undefined}
                                    className={`w-full h-[52px] pl-11 pr-4 rounded-2xl bg-white border ${borderFor("businessName")} text-[15.5px] text-[#1E1E1E] placeholder:text-[#C2BCB0] shadow-[0_1px_2px_rgba(30,30,30,0.04)] focus:outline-none focus:ring-4 focus:ring-[#E5243B]/50 transition`}
                                />
                            </div>
                            <FieldError id="signup-business-name-error" message={errorFor("businessName")} dir={dir} />
                        </div>

                        {/* Store address (B11) */}
                        {addressOpen ? (
                            <StoreAddressField address={storeAddress} wrong={fieldError?.field === "storeAddress"} t={t} dir={dir} />
                        ) : (
                            <StoreAddressLine address={storeAddress} onChange={() => setAddressOpen(true)} t={t} dir={dir} />
                        )}
                    </div>

                    {/* The owner's WhatsApp; back here to fix it, it stands over the email. */}
                    <div hidden={step !== "phone" && !fixing} className={stepClass}>
                        {phoneCode.on === true ? (
                            <div>
                                <SignupPhoneCheck
                                    phone={contactPhone}
                                    onPhoneChange={setContactPhone}
                                    proof={phoneProof}
                                    onProof={setPhoneProof}
                                    captcha={captcha}
                                    t={t}
                                    dir={dir}
                                />
                                <FieldError id="signup-phone-error" message={errorFor("phone")} dir={dir} />
                            </div>
                        ) : (
                            <div>
                                <label htmlFor="signup-phone" className={fixing ? "block text-[13px] font-semibold text-[#1E1E1E] mb-2" : "sr-only"}>{t("signup.phone")}</label>
                                <div className="relative group">
                                    <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none">
                                        <Phone className="w-[18px] h-[18px] text-[#A8A196] group-focus-within:text-[#1E1E1E] transition-colors" />
                                    </div>
                                    <input
                                        id="signup-phone"
                                        type="tel"
                                        dir="ltr"
                                        inputMode="tel"
                                        autoComplete="tel"
                                        value={contactPhone}
                                        onChange={(e) => {
                                            clearError("phone");
                                            setContactPhone(latinDigitsValue(e));
                                        }}
                                        placeholder="07XXXXXXXXX"
                                        aria-invalid={errorFor("phone") ? true : undefined}
                                        aria-describedby={errorFor("phone") ? "signup-phone-error" : undefined}
                                        className={`w-full h-[52px] pl-11 pr-4 rounded-2xl bg-white border ${borderFor("phone")} text-[15.5px] tabular-nums text-[#1E1E1E] placeholder:text-[#C2BCB0] shadow-[0_1px_2px_rgba(30,30,30,0.04)] focus:outline-none focus:ring-4 focus:ring-[#E5243B]/50 transition`}
                                    />
                                </div>
                                <FieldError id="signup-phone-error" message={errorFor("phone")} dir={dir} />
                            </div>
                        )}
                    </div>

                    <div hidden={step !== "account"} className={stepClass}>
                    {google.offered && !fixing && <SignupGoogleDoor google={google} onPress={goToGoogle} />}
                    {google.email === null ? (
                        <>
                            {/* Email */}
                            <div>
                                <label htmlFor="signup-email" className="block text-[13px] font-semibold text-[#1E1E1E] mb-2">{t("signup.email")}</label>
                                <div className="relative group">
                                    <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none">
                                        <Mail className="w-[18px] h-[18px] text-[#A8A196] group-focus-within:text-[#1E1E1E] transition-colors" />
                                    </div>
                                    <input
                                        id="signup-email"
                                        type="email"
                                        value={email}
                                        onChange={(e) => {
                                            clearError("email");
                                            setEmail(e.target.value);
                                        }}
                                        placeholder="you@example.com"
                                        autoComplete="email"
                                        required
                                        aria-invalid={errorFor("email") ? true : undefined}
                                        aria-describedby={errorFor("email") ? "signup-email-error" : undefined}
                                        className={`w-full h-[52px] pl-11 pr-4 rounded-2xl bg-white border ${borderFor("email")} text-[15.5px] text-[#1E1E1E] placeholder:text-[#C2BCB0] shadow-[0_1px_2px_rgba(30,30,30,0.04)] focus:outline-none focus:ring-4 focus:ring-[#E5243B]/50 transition`}
                                    />
                                </div>
                                <FieldError id="signup-email-error" message={errorFor("email")} dir={dir} />
                            </div>

                            {/* Password */}
                            <fieldset disabled={fixing} className={`min-w-0 ${fixing ? LOCKED : ""}`}>
                                <div>
                                    <label htmlFor="signup-password" className="block text-[13px] font-semibold text-[#1E1E1E] mb-2">{t("signup.password")}</label>
                                    <div className="relative group">
                                        <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none">
                                            <Lock className="w-[18px] h-[18px] text-[#A8A196] group-focus-within:text-[#1E1E1E] transition-colors" />
                                        </div>
                                        <input
                                            id="signup-password"
                                            type={showPassword ? "text" : "password"}
                                            value={password}
                                            onChange={(e) => {
                                                clearError("password");
                                                setPassword(e.target.value);
                                            }}
                                            placeholder={t("signup.passwordPlaceholder")}
                                            // The hint reads in the page's language («8 أحرف على الأقل», not «أحرف على الأقل 8»); a typed password reads left to right.
                                            dir={password ? "ltr" : dir}
                                            autoComplete="new-password"
                                            required
                                            minLength={PASSWORD_MIN_LENGTH}
                                            maxLength={PASSWORD_MAX_LENGTH}
                                            aria-invalid={errorFor("password") ? true : undefined}
                                            aria-describedby={errorFor("password") ? "signup-password-error signup-password-help" : "signup-password-help"}
                                            className={`w-full h-[52px] pl-11 pr-12 rounded-2xl bg-white border ${borderFor("password")} text-left text-[15.5px] text-[#1E1E1E] placeholder:text-[#C2BCB0] shadow-[0_1px_2px_rgba(30,30,30,0.04)] focus:outline-none focus:ring-4 focus:ring-[#E5243B]/50 transition`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
                                            className="absolute inset-y-0 right-0 flex items-center pr-4 text-[#9A9A9A] hover:text-[#1E1E1E] transition-colors"
                                        >
                                            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                        </button>
                                    </div>
                                    <FieldError id="signup-password-error" message={errorFor("password")} dir={dir} />
                                    {/* The one rule (length), ticked once met; a weak password is accepted and said so; then what would make it stronger. */}
                                    <div id="signup-password-help" className="mt-3 space-y-2">
                                        <PasswordStrengthMeter password={password} />
                                        <ul className="space-y-1.5">
                                            <PasswordRule ok={longEnough}>{t("pwreset.new.ruleLength", { n: PASSWORD_MIN_LENGTH })}</PasswordRule>
                                        </ul>
                                        {leaked && <LeakedPasswordNote fix={leakFix} onUseFix={takeLeakFix} />}
                                        {weak && <WeakPasswordNote />}
                                        {password.length > 0 && tips.length > 0 && (
                                            <p className="flex items-start gap-2 text-[12.5px] text-[#8A847A]" data-testid="signup-password-tips">
                                                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A8A196]" aria-hidden />
                                                <span dir={dir} className="text-left">
                                                    {t("signup.password.tipsLead")}{" "}
                                                    {tips
                                                        .map((tip) => t(`signup.password.tip.${tip}`, { n: PASSWORD_LONG_LENGTH }))
                                                        .join(language === "ar" ? "، " : ", ")}
                                                </span>
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </fieldset>
                        </>
                    ) : (
                        <SignupGoogleAccount email={google.email} onLetGo={() => void google.letGo()} />
                    )}

                    {cityField}
                    </div>

                    {/* Under the question that needs it: the last one, or the number while its owner proves it with a code. */}
                    <div hidden={step !== "account" && !(step === "phone" && phoneCode.on === true)}>
                        <AuthCaptcha captcha={captcha} />
                    </div>

                    {/* A problem no field owns, where the owner is looking: by the button they pressed. */}
                    <AnimatePresence>
                        {error && (
                            <motion.div
                                initial={{ opacity: 0, y: -6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0 }}
                                role="alert"
                                className="flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-[#FCEEF1]"
                                data-testid="signup-error"
                            >
                                <AlertCircle className="w-[18px] h-[18px] text-[#E5243B] flex-shrink-0" />
                                <p dir={dir} className="text-left text-sm text-[#1E1E1E]">{error}</p>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Submit: always pressable, so a mistake is pointed out instead of the button just staying grey. */}
                    <div>
                        <button
                            type="submit"
                            disabled={fixing ? signupFix.saving : step === "account" && (isLoading || !captcha.ready)}
                            className="group relative w-full h-[54px] overflow-hidden rounded-2xl font-semibold text-[15.5px] text-white bg-[#1E1E1E] shadow-[0_1px_0_rgba(255,255,255,0.12)_inset,0_10px_24px_-12px_rgba(30,30,30,0.55)] hover:bg-black active:scale-[0.99] disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed transition"
                        >
                            {fixing ? (
                                signupFix.saving ? (
                                    <span className="flex items-center justify-center gap-2">
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                        <span dir={dir}>{signupFixSavingLabel(t, signupFix.waitLeft)}</span>
                                    </span>
                                ) : (
                                    t("signup.fix.formSave")
                                )
                            ) : isLoading ? (
                                <span className="flex items-center justify-center gap-2">
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    {t("signup.submitting")}
                                </span>
                            ) : (
                                <span className="flex items-center justify-center gap-2">
                                    {t(step === "account" ? "signup.submit" : step === "shop" ? "signup.step.keep" : "signup.step.next")}
                                    {/* Points the way the text reads. */}
                                    <ArrowRight className={`h-[18px] w-[18px] text-[#E5243B] transition-transform ${dir === "rtl" ? "rotate-180 group-hover:-translate-x-0.5" : "group-hover:translate-x-0.5"}`} aria-hidden />
                                </span>
                            )}
                        </button>
                        {step === "phone" && phoneCode.on !== true && (
                            <button
                                type="button"
                                onClick={skipPhone}
                                data-testid="signup-phone-skip"
                                className="mt-2 h-11 w-full rounded-2xl text-[14px] font-semibold text-[#6B665C] transition-colors hover:text-[#1E1E1E]"
                            >
                                {t("signup.phone.skip")}
                            </button>
                        )}
                        {step === "account" && !fixing && <TermsLine dir={dir} />}
                        {fixing && (
                            <button
                                type="button"
                                onClick={stopFixing}
                                disabled={signupFix.saving}
                                data-testid="signup-fix-form-back"
                                className="mt-3 w-full h-[50px] rounded-2xl font-semibold text-[15px] text-[#1E1E1E] bg-white border border-[#E2DCCF] hover:border-[#1E1E1E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                                {t("signup.fix.formBack")}
                            </button>
                        )}
                    </div>
                </form>
                )}

            <p dir={dir} className="mt-8 text-center text-[14px] text-[#8A847A]">
                {t("signup.haveAccount")}{" "}
                <Link href="/login" className="font-semibold text-[#1E1E1E] underline decoration-[#E5243B] decoration-[3px] underline-offset-4 hover:decoration-[#1E1E1E]">
                    {t("signup.signIn")}
                </Link>
            </p>

            {google.email === null && (
                <p dir={dir} className="mt-10 flex items-center justify-center gap-1.5 text-[12px] text-[#746E64]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("pwreset.brandFooter")}
                </p>
            )}
        </div>
    );
}
