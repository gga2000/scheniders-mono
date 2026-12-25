import Link from "next/link";

export interface LegalSection {
    heading: string;
    /** Paragraphs; a paragraph that is a list holds its items. */
    body: (string | string[])[];
}

export interface LegalCopy {
    title: string;
    updated: string;
    sections: LegalSection[];
}

interface LegalPageProps {
    en: LegalCopy;
    ar: LegalCopy;
}

/**
 * A public page for Fermi's terms and policies (Meta's app review asks for a privacy
 * policy and data-deletion instructions at public addresses). Signed-out
 * friendly: no app chrome, no data reads. English first for reviewers, then
 * the same text in Arabic, set right to left on its own block.
 */
export function LegalPage({ en, ar }: LegalPageProps) {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="mx-auto max-w-3xl px-6 py-14">
                <div className="flex items-center justify-between gap-4">
                    <span className="text-[15px] font-semibold tracking-tight">Fermi</span>
                    <nav className="flex gap-4 text-[13px] text-muted">
                        <a href="#en" className="hover:text-foreground">English</a>
                        <a href="#ar" className="hover:text-foreground" lang="ar">العربية</a>
                    </nav>
                </div>
                <Copy copy={en} id="en" lang="en" />
                <hr className="my-14 border-[var(--card-border)]" />
                <Copy copy={ar} id="ar" lang="ar" />
                <footer className="mt-16 flex flex-wrap gap-5 border-t border-[var(--card-border)] pt-6 text-[13px] text-muted">
                    <Link href="/legal/terms" className="hover:text-foreground">Terms of use</Link>
                    <Link href="/legal/refunds" className="hover:text-foreground">Refund policy</Link>
                    <Link href="/legal/privacy" className="hover:text-foreground">Privacy policy</Link>
                    <Link href="/legal/data-deletion" className="hover:text-foreground">Delete your data</Link>
                </footer>
            </div>
        </main>
    );
}

function Copy({ copy, id, lang }: { copy: LegalCopy; id: string; lang: "en" | "ar" }) {
    const dir = lang === "ar" ? "rtl" : "ltr";
    return (
        <article id={id} lang={lang} dir={dir} className="mt-10 scroll-mt-10">
            <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em]">{copy.title}</h1>
            <p className="mt-2 text-[13px] text-muted">{copy.updated}</p>
            {copy.sections.map((section) => (
                <section key={section.heading} className="mt-9">
                    <h2 className="text-[17px] font-semibold">{section.heading}</h2>
                    {section.body.map((part, i) =>
                        Array.isArray(part) ? (
                            <ul key={i} className="mt-3 list-disc space-y-1.5 ps-5 text-[15px] leading-relaxed">
                                {part.map((item) => (
                                    <li key={item}>{item}</li>
                                ))}
                            </ul>
                        ) : (
                            <p key={i} className="mt-3 text-[15px] leading-relaxed">
                                {part}
                            </p>
                        ),
                    )}
                </section>
            ))}
        </article>
    );
}
