import { ThumbImg } from "@scheniders/ui/thumb-img";

interface GoldLineProps {
    testId?: string;
    pictures: readonly { key: string; url: string }[];
    text: string;
    action: string;
    onOpen: () => void;
}

/** Something finished that waits for the merchant: its pictures, what it is, and the way to it. */
export function GoldLine({ testId, pictures, text, action, onOpen }: GoldLineProps) {
    return (
        <button type="button" data-testid={testId} onClick={onOpen} className="flex w-full items-center gap-3 rounded-[24px] bg-[#ffd29a] p-2.5 text-start text-[#1d1715]">
            <span className="flex shrink-0">
                {pictures.map(({ key, url }) => (
                    <ThumbImg key={key} src={url} size={56} alt="" className="-ms-7 h-14 w-14 rounded-2xl object-cover ring-[3px] ring-[#ffd29a] first:ms-0" />
                ))}
            </span>
            <b className="min-w-0 flex-1 text-[17px] leading-snug">{text}</b>
            <span className="flex h-11 shrink-0 items-center rounded-2xl bg-[#1d1715] px-5 text-base font-bold text-white">{action}</span>
        </button>
    );
}
