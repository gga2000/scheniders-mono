// Where the phone and the computer stand on the stage a look is opened on.
// Both are drawn at one real size and placed by a transform alone, so going
// from one to the other never lays a shop out again.

export type Device = "phone" | "computer";

export interface Size {
    width: number;
    height: number;
}

/** Where a device's top left corner is, and how large it is drawn. */
export interface Place {
    x: number;
    y: number;
    scale: number;
}

/** With its body, in pixels: the phone's screen is 390 × 800. */
export const PHONE: Size = { width: 410, height: 820 };
/** Its screen shows a page laid out 1280 wide and 800 high. */
export const COMPUTER: Size = { width: 1000, height: 633 };
export const COMPUTER_PAGE: Size = { width: 1280, height: 800 };
/** The computer's body around its screen. */
export const COMPUTER_BEZEL = 10;

/** What the buttons over and under the devices take, and the stage's sides. */
const TOP = 88;
const BOTTOM = 96;
const SIDE = 28;
/** How far the computer reaches behind the phone. */
const BEHIND = 76;

/** The largest a device is drawn: the computer's page at its real size. */
const LARGEST = COMPUTER_PAGE.width / (COMPUTER.width - 2 * COMPUTER_BEZEL);

const fit = (device: Size, room: Size, largest: number) => Math.max(0.2, Math.min(room.width / device.width, room.height / device.height, largest));

/**
 * The two on a stage of this size, with `device` in front. The phone in front
 * has the computer behind it, or stands alone in the middle; the computer in
 * front has the stage to itself and the phone waits out of sight.
 */
export function placeDevices(stage: Size, device: Device, alone: boolean): Record<Device, Place> {
    const room: Size = { width: stage.width - 2 * SIDE, height: stage.height - TOP - BOTTOM };
    const middle = TOP + room.height / 2;
    const phoneScale = fit(PHONE, room, 1);
    const phoneWidth = PHONE.width * phoneScale;
    const phoneY = middle - (PHONE.height * phoneScale) / 2;

    if (device === "computer") {
        const scale = fit(COMPUTER, room, LARGEST);
        return {
            computer: { x: (stage.width - COMPUTER.width * scale) / 2, y: middle - (COMPUTER.height * scale) / 2, scale },
            phone: { x: stage.width + SIDE, y: phoneY, scale: phoneScale },
        };
    }

    const behind = fit(COMPUTER, { width: room.width - phoneWidth + BEHIND, height: room.height * 0.82 }, 1);
    const computerWidth = COMPUTER.width * behind;
    const together = alone ? phoneWidth : computerWidth + phoneWidth - BEHIND;
    const left = (stage.width - together) / 2;
    return {
        computer: { x: left, y: middle - (COMPUTER.height * behind) / 2, scale: behind },
        phone: { x: alone ? left : left + computerWidth - BEHIND, y: phoneY, scale: phoneScale },
    };
}
