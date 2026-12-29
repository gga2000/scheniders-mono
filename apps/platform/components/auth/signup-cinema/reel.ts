/**
 * The shops beside the sign-up questions: Ali's own twelve, in his own order
 * (27 Dec). One film for the whole sign-up: a new question does not cut it,
 * and the last scene stays, because nothing loops (Ali, 16 Dec).
 */
export const REEL = [
    { id: "camp", ms: 5400, ink: "#fff1df", shade: null, mark: "black" },
    { id: "shave", ms: 6000, ink: "#ffffff", shade: "#02243a", mark: "white" },
    { id: "bar", ms: 4800, ink: "#fff4ea", shade: "#1b0f0b", mark: "white" },
    { id: "lipstick", ms: 5800, ink: "#fff1ea", shade: "#5d0412", mark: "white" },
    { id: "ride", ms: 5500, ink: "#11140a", shade: null, mark: "black" },
    { id: "phones", ms: 5000, ink: "#111315", shade: null, mark: "black" },
    { id: "dawn", ms: 5000, ink: "#fdf0e6", shade: "#5a2a18", mark: "white" },
    { id: "tools", ms: 4400, ink: "#17140e", shade: null, mark: "black" },
    { id: "car", ms: 4400, ink: "#ffffff", shade: "#1d2a33", mark: "black" },
    { id: "dress", ms: 5200, ink: "#fff0e2", shade: "#4d0204", mark: "white" },
    { id: "cat", ms: 5000, ink: "#ffffff", shade: "#2b1266", mark: "white" },
    { id: "plant", ms: 10_000, ink: "#fff4ea", shade: "#5a0f33", mark: "white" },
] as const satisfies readonly {
    id: string;
    /** How long it stays, its rise from under the scene before it included. */
    ms: number;
    /** The merchant's own name at its foot, and what the photo runs out into behind it. */
    ink: string;
    shade: string | null;
    /** Fermi's name over it, as the scene ends. */
    mark: "white" | "black";
}[];

export type SceneId = (typeof REEL)[number]["id"];
