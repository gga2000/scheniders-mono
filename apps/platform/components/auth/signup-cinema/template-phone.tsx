import type { CSSProperties } from "react";
import Image from "next/image";
import type { SignupTemplate } from "@/lib/signup-draft";
import { cn } from "@/lib/utils";

/**
 * A ready template on a phone, `width` of the panel wide (in cqw, so the whole
 * scene grows with it). With `walk` its page goes down once, as a shopper's
 * thumb would take it, and back to its top.
 */
export function TemplatePhone({ template, width, walk = false, className, style }: {
    template: SignupTemplate;
    width: number;
    walk?: boolean;
    className?: string;
    style?: CSSProperties;
}) {
    const size = (share: number) => `${width * share}cqw`;
    return (
        <div
            className={cn("shrink-0 bg-[#0d0b0a] shadow-[0_40px_80px_-24px_rgba(0,0,0,0.85),inset_0_0_0_1.5px_rgba(255,255,255,0.22)]", className)}
            style={{ width: size(1), padding: size(0.03), borderRadius: size(0.14), ...style }}
            data-template={template.id}
        >
            <div className="relative overflow-hidden" style={{ height: size(1.74), borderRadius: size(0.11), background: template.ground }}>
                <Image
                    src={walk ? template.long_picture : template.picture}
                    alt=""
                    width={560}
                    height={942}
                    unoptimized
                    loading="eager"
                    className={cn("absolute inset-x-0 top-0 h-auto w-full max-w-none", walk && "signup-walk")}
                />
            </div>
        </div>
    );
}
