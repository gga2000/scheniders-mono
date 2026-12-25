import { cn } from "@/lib/utils";

const TONES = {
    info: { box: "bg-blue-50 border-blue-200", text: "text-blue-800", button: "text-blue-700 border-blue-200 hover:bg-blue-100" },
    warning: { box: "bg-amber-50 border-amber-200", text: "text-amber-900", button: "text-amber-800 border-amber-200 hover:bg-amber-100" },
} as const;

/** One line over an order form that says where what it holds came from, with one way out. */
export function DraftNote({ icon, text, action, onAction, tone = "info", className }: {
    icon: React.ReactNode;
    text: React.ReactNode;
    action: string;
    onAction: () => void;
    tone?: keyof typeof TONES;
    className?: string;
}) {
    const look = TONES[tone];
    return (
        <div role="status" className={cn("flex items-center justify-between gap-3 p-3 rounded-xl border", look.box, className)}>
            <div className="flex items-center gap-2.5 min-w-0">
                {icon}
                {/* A warning must be read to its end; a note may be cut on a narrow screen. */}
                <p className={cn("text-xs", look.text, tone === "info" && "truncate")}>
                    <bdi>{text}</bdi>
                </p>
            </div>
            <button
                type="button"
                onClick={onAction}
                className={cn("shrink-0 px-2.5 py-1 text-[11px] font-medium bg-white dark:bg-transparent border rounded-md transition-colors", look.button)}
            >
                {action}
            </button>
        </div>
    );
}
