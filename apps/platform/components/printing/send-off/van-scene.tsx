import { useId, type Ref } from "react";
import { FERMI_MARK_PATH, FERMI_NAME_PATH } from "@/components/layout/fermi-logo";

/** The cargo door shows two rows of three. */
export const MOST_BOXES = 6;
export const BOX = { width: 48, height: 34 } as const;
/** Where a box stands in the van, in loading order: the floor first, from the cab backwards. */
export const IN_VAN = [[130, -86], [77, -86], [24, -86], [130, -120], [77, -120], [24, -120]] as const;

const RED = "#E5243B";
const DEEP_RED = "#C4182D";
const WHEELS = [62, 238] as const;

/**
 * The van, the road and Baghdad behind it. As drawn here it is the end of the
 * story: the van has left and is a small red shape on the bridge. What happens
 * before that is played over it (play-send-off.ts), so with no motion, or once
 * it has played, the picture is simply this one.
 */
export function VanScene({ boxes, ref }: { boxes: number; ref?: Ref<SVGSVGElement> }) {
    const id = useId();
    const [edges, door, shell] = [`${id}edges`, `${id}door`, `${id}shell`];
    return (
        <svg ref={ref} viewBox="0 0 760 226" fill="none" aria-hidden="true" focusable="false" className="mx-auto block w-full max-w-[760px] overflow-hidden">
            <defs>
                <linearGradient id={`${edges}-fade`} x1="0" x2="760" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#000" />
                    <stop offset=".07" stopColor="#fff" />
                    <stop offset=".88" stopColor="#fff" />
                    <stop offset="1" stopColor="#000" />
                </linearGradient>
                <mask id={edges} maskUnits="userSpaceOnUse" x="0" y="0" width="760" height="226">
                    <rect width="760" height="226" fill={`url(#${edges}-fade)`} />
                </mask>
                <clipPath id={door}><rect x="18" y="-130" width="168" height="80" rx="6" /></clipPath>
                <clipPath id={shell}><path d={SHELL} /></clipPath>
            </defs>

            <g mask={`url(#${edges})`}>
                <g data-part="far">
                    <City />
                    <g transform="translate(574 150)">
                        <g data-part="far-van">
                            <path d="M0-3v-15q0-3 3-3h20q4 0 6 3l4 6 3 1q3 1 3 4v4Z" fill={RED} />
                            <path d="M25-18q3 0 4 2l3 5h-7Z" fill="#22262B" />
                            <circle cx="9" cy="-3" r="3" fill="#1f1f1f" />
                            <circle cx="30" cy="-3" r="3" fill="#1f1f1f" />
                        </g>
                    </g>
                </g>
                <path d="M0 207H760" stroke="var(--foreground)" strokeOpacity=".85" strokeWidth="2.5" />
                <path d="M0 218H760" stroke="var(--foreground)" strokeOpacity=".16" strokeWidth="2.5" strokeDasharray="26 22" />

                {/* The van's own ground line is y = 0; it is out of sight unless the scene is playing. */}
                <g transform="translate(262 206)">
                    <g data-part="van" style={{ opacity: 0 }}>
                        <g data-part="puffs" fill="var(--foreground)" fillOpacity=".14">
                            {[0, 1, 2].map((i) => <circle key={i} data-part="puff" cx={-8 - i * 7} cy={-9 - i * 3} r={7 - i} style={{ opacity: 0 }} />)}
                        </g>
                        <g data-part="tilt">
                            <g data-part="shell">
                                <path d={SHELL} fill={RED} />
                                <g clipPath={`url(#${shell})`}>
                                    <rect x="-4" y="-42" width="310" height="26" fill={DEEP_RED} />
                                    {WHEELS.map((x) => <circle key={x} cx={x} cy="-20" r="27" fill="#2A0A10" />)}
                                </g>
                                <path d="M14-137H196" stroke="#fff" strokeOpacity=".28" strokeWidth="3" strokeLinecap="round" />
                                <path d={WINDOW} fill="#22262B" />
                                <path d="M212-88 224-108M222-88 231-103" stroke="#fff" strokeOpacity=".2" strokeWidth="3" strokeLinecap="round" />
                                <path d="M194-134V-44" stroke={DEEP_RED} strokeWidth="2" />
                                <rect x="203" y="-72" width="17" height="4" rx="2" fill="#8A0F20" />
                                <rect x="-1" y="-78" width="7" height="22" rx="3" fill="#8A0F20" />
                                <rect data-part="light" x="287" y="-68" width="13" height="15" rx="5" fill="#FFE8A3" />
                                <rect x="-5" y="-33" width="20" height="12" rx="4" fill="#2B2B2B" />
                                <rect x="283" y="-33" width="24" height="12" rx="4" fill="#2B2B2B" />
                                <rect x="18" y="-130" width="168" height="80" rx="6" fill="#3B0A13" />
                                <path d="M22-51H182" stroke="#6B1524" strokeWidth="3" />
                            </g>
                            {Array.from({ length: boxes }, (_, i) => (
                                <g key={i} transform={`translate(${IN_VAN[i][0]} ${IN_VAN[i][1]})`}>
                                    <g data-part="box"><g data-part="box-across"><g data-part="box-up"><Box /></g></g></g>
                                </g>
                            ))}
                            <g data-part="door">
                                <g clipPath={`url(#${door})`}>
                                    <g data-part="shutter">
                                        <rect x="18" y="-130" width="168" height="80" fill={RED} />
                                        <path d="M18-120H186M18-110H186M18-100H186M18-90H186M18-80H186M18-70H186M18-60H186" stroke={DEEP_RED} strokeWidth="1.5" />
                                        <rect x="18" y="-56" width="168" height="6" fill={DEEP_RED} />
                                        <g transform="translate(39 -111) scale(.385)" fill="#fff"><path d={FERMI_MARK_PATH} /><path d={FERMI_NAME_PATH} /></g>
                                    </g>
                                </g>
                            </g>
                        </g>
                        {WHEELS.map((x) => (
                            <g key={x} transform={`translate(${x} -20)`}>
                                <circle r="20" fill="#1F1F1F" />
                                <g data-part="wheel">
                                    <circle r="11.5" fill="#DAD5CD" />
                                    <path d="M0-11.5V0M10.9-3.6 0 0M6.8 9.3 0 0M-6.8 9.3 0 0M-10.9-3.6 0 0" stroke="#8E887F" strokeWidth="2.5" />
                                    <circle r="3.5" fill="#1F1F1F" />
                                </g>
                            </g>
                        ))}
                    </g>
                </g>
            </g>
        </svg>
    );
}

const SHELL = "M12-142H196C212-142 221-137 229-125L254-86 284-76C296-72 302-64 302-50V-26C302-21 299-18 294-18H8C3-18 0-21 0-26V-130C0-137 5-142 12-142Z";
const WINDOW = "M205-130C212-130 216-127 221-119L242-86C243-84 242-82 240-82H206C203-82 201-84 201-87V-126C201-128.5 202-130 205-130Z";

function Box() {
    return (
        <>
            <rect width={BOX.width} height={BOX.height} rx="3" fill="#DDAF6E" />
            <path d={`M3 0H${BOX.width - 3}a3 3 0 0 1 3 3V8H0V3A3 3 0 0 1 3 0Z`} fill="#EBC994" />
            <rect x="20" width="8" height={BOX.height} fill={RED} />
            <rect x="32" y="19" width="12" height="10" rx="1.5" fill="#fff" />
            <path d="M34 22.5H42M34 25.5H39" stroke="#1f1f1f" strokeOpacity=".5" strokeWidth="1.4" />
        </>
    );
}

/** Baghdad in one tone: date palms, flat roofs, the communications tower and the hanging bridge over the Tigris. */
function City() {
    return (
        <g stroke="var(--foreground)" fill="var(--foreground)">
            <g stroke="none" fillOpacity=".07">
                <path d="M44 207V132H92V108H140V207ZM150 207V146H196V207ZM300 207V120H336V98H372V207ZM382 207V150H424V207Z" />
                <path d="M252 207 257 92H263L268 207ZM246 92Q246 80 260 80T274 92Q274 98 260 98T246 92ZM258.6 80V50H261.4V80Z" />
            </g>
            <g stroke="none" fill="var(--card-bg)" fillOpacity=".8">
                {[54, 72, 102, 120, 160, 178, 310, 346, 358, 392, 408].map((x) => <path key={x} d={`M${x} ${x < 90 || x > 380 ? 172 : 150}v-12q0-5 4-5t4 5v12Z`} />)}
            </g>
            <g strokeOpacity=".16" strokeWidth="2.5" strokeLinecap="round" fill="none">
                {[[24, 1], [214, 0.86], [448, 0.72], [724, 0.95]].map(([x, size]) => (
                    <path key={x} transform={`translate(${x} 207) scale(${size})`} d="M0 0Q3-34 0-68M0-68Q-14-80-28-68M0-68Q-16-70-24-54M0-68Q14-80 28-68M0-68Q16-70 24-54M0-68Q-6-84-18-86M0-68Q6-84 18-86" />
                ))}
            </g>
            <g strokeOpacity=".2" fill="none">
                <path d="M462 150H760" strokeWidth="4" />
                <path d="M528 96V207M676 96V207" strokeWidth="5" />
                <path d="M462 146Q500 104 528 98Q602 186 676 98Q704 104 760 146" strokeWidth="2" />
                <path d="M498 118V150M552 122V150M577 138V150M602 142V150M627 138V150M652 122V150M706 112V150M734 128V150" strokeWidth="1.2" />
                <path d="M486 188H514M546 194H590M612 186H648M690 193H716" strokeWidth="2" strokeLinecap="round" />
            </g>
        </g>
    );
}
