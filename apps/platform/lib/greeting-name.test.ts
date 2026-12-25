import { describe, expect, it } from "vitest";
import { fillName, greetingName, helloByName, isNoName, savedName } from "./greeting-name";

describe("the name a message greets by", () => {
    it.each([
        ["زينب علي", "زينب"],
        ["طه", "طه"],
        ["Ahmed Ali", "Ahmed"],
        ["N-Ali", "N-Ali"],
        // Parts that mean nothing alone keep the next one, as far as it takes.
        ["أبو علي حسن", "أبو علي"],
        ["عبد الله محمد", "عبد الله"],
        ["ابو عبد الله الربيعي", "ابو عبد الله"],
        ["ذو الفقار حيدر", "ذو الفقار"],
        ["ام", ""],
        // Titles and businesses.
        ["د. أحمد سالم", "د. أحمد"],
        ["د.عبد الله", "د. عبد الله"],
        ["م/ علي", "م. علي"],
        ["د.", ""],
        ["دكتور", "دكتور"],
        ["السيد حيدر الموسوي", "السيد حيدر"],
        ["شركة النور", "شركة النور"],
        ["مكتب", ""],
        // Pasted from elsewhere: direction marks, emoji, ornaments, brackets.
        ["\u200fعكاب حسين", "عكاب"],
        ["🌹زينب🌹", "زينب"],
        ["مصـ≛ـطفئ| كريم", "مصــطفئ"],
        ["أحمد(أبو علي)", "أحمد"],
        ["  نور\n حسن ", "نور"],
    ])("greets «%s» by «%s»", (saved, name) => expect(greetingName(saved)).toBe(name));

    it.each(["bro_ah0", "m0.hw", "Karar_alhameed", "s.h.air", "07701234567", "x@y.com", "م", "J"])(
        "does not greet by «%s»",
        (saved) => expect(greetingName(saved)).toBe(""),
    );

    // The abandoned cart cards save «بدون اسم»; staff type the others where an order needs a name.
    it.each(["بدون اسم", "بدون", " بدون  اسم ", "زبون", "زبون الكرادة", "مجهول", "Unknown", "no name", "—", "-", ".", "", "   ", null, undefined])(
        "knows that %j is no name",
        (saved) => {
            expect(isNoName(saved)).toBe(true);
            expect(greetingName(saved)).toBe("");
        },
    );

    it.each(["زينب", "بدور علي", "نور", "Noor", "bro_ah0"])("takes «%s» for what was saved", (saved) => expect(isNoName(saved)).toBe(false));
});

describe("savedName", () => {
    it("keeps the whole name as it was saved", () => {
        expect(savedName("  علي حسن محمد ")).toBe("علي حسن محمد");
        expect(savedName("أبو علي")).toBe("أبو علي");
    });

    it("is empty for a stand-in or nothing", () => {
        for (const saved of ["بدون اسم", "زبون", "Unknown", "—", "", null, undefined]) expect(savedName(saved)).toBe("");
    });
});

describe("helloByName", () => {
    it("greets by the whole saved name", () => {
        expect(helloByName("علي حسن")).toBe("مرحباً علي حسن");
    });

    it("says hello alone when nobody gave a name", () => {
        for (const saved of ["بدون اسم", "", null]) expect(helloByName(saved)).toBe("مرحباً");
    });
});

describe("fillName", () => {
    it("puts the name where the message asks for it", () => {
        expect(fillName("هلا {name}، طلبك جاهز", "علي")).toBe("هلا علي، طلبك جاهز");
        expect(fillName("{name}، وصل طلبك يا {name}", "نور")).toBe("نور، وصل طلبك يا نور");
    });

    it("closes the gap when there is no name", () => {
        expect(fillName("هلا {name}، طلبك جاهز", "")).toBe("هلا، طلبك جاهز");
        expect(fillName("{name} طلبك جاهز", "")).toBe("طلبك جاهز");
    });

    it("writes a name with a dollar sign as it is", () => {
        expect(fillName("هلا {name}", "$&")).toBe("هلا $&");
    });
});
