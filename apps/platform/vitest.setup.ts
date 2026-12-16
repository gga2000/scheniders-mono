import { vi } from "vitest";

// next/font/local only runs inside a Next build. In tests a face is a class
// and a CSS variable with no font behind them (app/root-document.test.tsx
// mocks it again to read the calls).
vi.mock("next/font/local", () => ({
    default: () => ({ className: "", variable: "", style: { fontFamily: "" } }),
}));

// The app loads the English dictionary on demand (language-provider.tsx).
// Tests read it at once, as an English user does once the chunk is cached.
import { loadEnglish } from "@/components/providers/language-provider";

await loadEnglish();
