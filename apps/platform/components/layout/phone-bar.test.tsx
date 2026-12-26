/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { act } from "@testing-library/react";
import { createContext, lazy, useContext, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { SentToPhoneProvider } from "@/hooks/use-mobile";
import { PhoneBar } from "./phone-bar";

const Who = createContext("nobody");

function Bar() {
    return <nav>bar for {useContext(Who)}</nav>;
}

afterEach(() => {
    document.body.innerHTML = "";
});

/** A page that learns who is signed in as soon as it is awake. */
function Page({ children }: { children: ReactNode }) {
    const [who, setWho] = useState("nobody");
    useEffect(() => setWho("Ali"), []);
    return (
        <Who.Provider value={who}>
            <main>page</main>
            <PhoneBar meanwhile={<i>its place</i>}>{children}</PhoneBar>
        </Who.Provider>
    );
}

describe("a phone's bar", () => {
    it("stays on screen while the page wakes up around it, whatever is learned meanwhile", async () => {
        const page = (bar: ReactNode) => <SentToPhoneProvider value={true}><Page>{bar}</Page></SentToPhoneProvider>;
        const box = document.createElement("div");
        document.body.append(box);
        box.innerHTML = renderToString(page(<Bar />));
        // In the browser its code is still on the way.
        let arrive = () => {};
        const LateBar = lazy(() => new Promise<{ default: ComponentType }>((resolve) => { arrive = () => resolve({ default: Bar }); }));
        const root = hydrateRoot(box, page(<LateBar />));
        await act(async () => {});
        expect(box.textContent).toContain("bar for nobody");
        expect(box.textContent).not.toContain("its place");
        await act(async () => arrive());
        expect(box.textContent).toContain("bar for Ali");
        await act(async () => root.unmount());
    });

    it("has its place kept in a page that was drawn for a computer", async () => {
        const box = document.createElement("div");
        const Never = lazy(() => new Promise<{ default: ComponentType }>(() => {}));
        const root = createRoot(box);
        await act(async () => root.render(<PhoneBar meanwhile={<i>its place</i>}><Never /></PhoneBar>));
        expect(box.textContent).toBe("its place");
        await act(async () => root.unmount());
    });
});
