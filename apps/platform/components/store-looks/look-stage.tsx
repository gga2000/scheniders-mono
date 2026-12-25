"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { PhoneFrame } from "@/components/shared/phone-frame";
import { COMPUTER, COMPUTER_BEZEL, COMPUTER_PAGE, PHONE, placeDevices, type Device, type Place } from "./stage-places";
import { useLiftOffWall } from "./use-lift-off-wall";

/** Narrower than this the merchant is on a phone: the shop takes the screen itself, with no phone drawn around it. */
const ROOM_FOR_DEVICES = 640;

const PAGE_SCALE = (COMPUTER.width - 2 * COMPUTER_BEZEL) / COMPUTER_PAGE.width;

const at = ({ x, y, scale }: Place): CSSProperties => ({ transform: `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${scale})` });

/** The phone and the computer a shop is looked at on. What is on a screen
 *  fills it, and is told whether its device is the one in front. */
export function LookStage({ look, device, phone, computer, beside, scene, top, bottom }: {
    /** The look it is about: opened from the wall, its picture there becomes the phone. */
    look: string;
    device: Device;
    phone: (front: boolean) => ReactNode;
    /** Null when the phone stands alone. */
    computer: ((front: boolean) => ReactNode) | null;
    /** Next to the phone, on its scale. */
    beside?: ReactNode;
    /** Behind the devices, in place of the look's own colour. */
    scene?: ReactNode;
    /** The row of buttons over the devices, and the one under them. */
    top: ReactNode;
    bottom: ReactNode;
}) {
    const [room, size] = useElementSize<HTMLDivElement>();
    const places = placeDevices(size, device, computer === null);
    const roomy = size.width >= ROOM_FOR_DEVICES;
    const phoneRef = useRef<HTMLDivElement>(null);
    useLiftOffWall(phoneRef, look, roomy);

    return (
        <div className="looks-stage">
            {scene}
            <div className="looks-bar" data-at="top">{top}</div>
            <div ref={room} className="looks-room">
                {roomy ? (
                    <>
                        {computer !== null && (
                            <div className="looks-device" style={at(places.computer)}>
                                <div className="looks-computer" style={{ width: COMPUTER.width }}>
                                    <div className="looks-computer-screen" style={{ height: COMPUTER_PAGE.height * PAGE_SCALE }}>
                                        <div className="absolute left-0 top-0 origin-top-left" style={{ ...COMPUTER_PAGE, transform: `scale(${PAGE_SCALE})` }}>
                                            {computer(device === "computer")}
                                        </div>
                                    </div>
                                    <span className="looks-rim" />
                                </div>
                            </div>
                        )}
                        <div ref={phoneRef} className="looks-device" style={at(places.phone)} inert={device !== "phone"}>
                            <PhoneFrame width={PHONE.width} height={800} screenClassName="overflow-hidden">
                                {phone(device === "phone")}
                            </PhoneFrame>
                            <span className="looks-rim" />
                            {beside}
                        </div>
                    </>
                ) : (
                    size.width > 0 && phone(true)
                )}
            </div>
            <div className="looks-bar" data-at="bottom">{bottom}</div>
        </div>
    );
}
