import { SIGNUP_STEPS, type SignupStep } from "@/lib/signup-draft";

export type SceneId = "books" | "roses" | "desk" | "tray" | "oranges" | "opened" | "bottle" | "shop" | "car" | "gold";

/** The scenes of each question, in order. The last one stays: nothing loops (Ali, 16 Dec). */
export const REELS: Readonly<Record<SignupStep, readonly SceneId[]>> = {
    sells: ["books", "roses", "desk", "tray", "oranges", "opened"],
    shop: ["bottle"],
    account: ["shop", "car", "gold"],
};

/** How long a scene that is not the last stands still on the screen, in ms: as long as in the film Ali approved (26 Dec). */
export const HOLD_MS: Readonly<Partial<Record<SceneId, number>>> = {
    books: 4300,
    roses: 5350,
    desk: 3150,
    tray: 3150,
    oranges: 4050,
    shop: 4650,
    car: 2950,
};

/** The scene to have ready behind this one: the next of the question, or the next question's first. */
export function sceneAfter(id: SceneId, step: SignupStep): SceneId | null {
    const reel = REELS[step];
    const place = reel.indexOf(id);
    // -1: the question has changed, and its own first scene is wanted.
    const next = reel[place + 1];
    if (next) return next;
    const following = SIGNUP_STEPS[SIGNUP_STEPS.indexOf(step) + 1];
    return following ? REELS[following][0] : null;
}
