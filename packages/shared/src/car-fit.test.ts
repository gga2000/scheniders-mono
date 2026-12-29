import { describe, expect, it } from "vitest";
import { askCarFits, carLabel, commonCars, readCarFits, suggestCars, writeCarFits, type CarFits } from "./car-fit";

const is = (line: string, name: string, year?: string) => askCarFits(readCarFits(line) as CarFits, { name, year }).is;

describe("a product's list of cars", () => {
  it("reads the ways people write years", () => {
    expect(readCarFits("كيا سبورتج 2016 لحد 2022، هيونداي توسان من 2018، تويوتا كورولا, Ford Fusion (2013-2016)، نيسان صني لحد ٢٠١٥، دودج جارجر 2020")).toEqual([
      { car: "كيا سبورتج", from: 2016, to: 2022 },
      { car: "هيونداي توسان", from: 2018 },
      { car: "تويوتا كورولا" },
      { car: "Ford Fusion", from: 2013, to: 2016 },
      { car: "نيسان صني", to: 2015 },
      { car: "دودج جارجر", from: 2020, to: 2020 },
    ]);
  });

  it("keeps a car whose name looks like a year", () => {
    expect(readCarFits("بيجو 2008، بيجو 3008 من 2017")).toEqual([{ car: "بيجو 2008" }, { car: "بيجو 3008", from: 2017 }]);
  });

  it("knows every car, and nothing at all", () => {
    expect(readCarFits(" كل السيارات ")).toBe("all");
    expect(readCarFits("Universal")).toBe("all");
    expect(readCarFits("  ")).toBeNull();
    expect(readCarFits(undefined)).toBeNull();
  });

  it("writes the same list back, in either language", () => {
    const line = "كيا سبورتج 2016 لحد 2022، هيونداي توسان من 2018، تويوتا كورولا، نيسان صني لحد 2015، دودج جارجر 2020، ونيت محلي";
    const fits = readCarFits(line) as CarFits;
    expect(writeCarFits(fits, "ar")).toBe(line);
    const en = writeCarFits(fits, "en");
    expect(en).toBe("Kia Sportage 2016 to 2022, Hyundai Tucson from 2018, Toyota Corolla, Nissan Sunny until 2015, Dodge Charger 2020, ونيت محلي");
    expect(writeCarFits(readCarFits(en) as CarFits, "ar")).toBe(line);
    expect(writeCarFits("all", "ar")).toBe("كل السيارات");
  });

  it("reads to a Kurdish shopper in their words, and the car by its Arabic name", () => {
    const fits = readCarFits("كيا سبورتج 2016 لحد 2022، هيونداي توسان من 2018، نيسان صني لحد 2015") as CarFits;
    expect(writeCarFits(fits, "ku")).toBe("كيا سبورتج 2016 تا 2022، هيونداي توسان 2018 بەرەو سەر، نيسان صني تا 2015");
    expect(writeCarFits("all", "ku")).toBe("هەموو ئۆتۆمبێلێک");
  });
});

describe("the shopper's car", () => {
  const LINE = "كيا سبورتج 2016 لحد 2022، هيونداي توسان من 2018، تويوتا كورولا";

  it("fits however the name is spelled, in either language", () => {
    for (const name of ["كيا سبورتج", "سبورتاج", "Kia Sportage", "kia sportage lx", "الكيا سبورتج"]) expect(is(LINE, name, "2020"), name).toBe("fits");
    expect(is(LINE, "توكسون", "٢٠٢١")).toBe("fits");
    expect(is(LINE, "كرولا")).toBe("fits");
    expect(is("تويوتا لاندكروزر", "لاند كروزر")).toBe("fits");
    expect(is("هوندا CR-V", "هوندا سي ار في")).toBe("fits");
  });

  it("asks for what is missing before it answers", () => {
    expect(is(LINE, "كيا سبورتج")).toBe("needs_year");
    expect(is(LINE, "كيا سبورتج 2019")).toBe("fits");
    expect(askCarFits(readCarFits(LINE) as CarFits, { name: "كيا" })).toEqual({ is: "needs_model", fits: [{ car: "كيا سبورتج", from: 2016, to: 2022 }] });
  });

  it("says other years, or not on the list, and never fits by a near name", () => {
    expect(is(LINE, "كيا سبورتج", "2010")).toBe("other_years");
    expect(is(LINE, "كيا سورينتو", "2020")).toBe("not_listed");
    expect(is("بي إم دبليو X5", "بايك X55")).toBe("not_listed");
    expect(is("تويوتا لاندكروزر", "تويوتا لاندكروزر برادو")).toBe("not_listed");
    expect(is("مازدا 3", "مازدا 6 2013")).toBe("not_listed");
    expect(is("إم جي 5", "بي ام دبليو الفئة 5")).toBe("not_listed");
  });

  it("takes a whole make, a car nobody listed, and every car", () => {
    expect(is("كيا", "كيا سورينتو")).toBe("fits");
    expect(is("كيا", "هيونداي توسان")).toBe("not_listed");
    expect(is("تاتا زينون", "زينون تاتا")).toBe("not_listed");
    expect(is("تاتا زينون من 2012", "تاتا زينون", "2014")).toBe("fits");
    expect(is("كل السيارات", "أي سيارة")).toBe("fits");
  });
});

describe("cars offered while typing", () => {
  it("starts with one of each best-known make, then follows the letters", () => {
    expect(suggestCars("", "ar", 3)).toEqual(["كيا سبورتج", "هيونداي توسان", "تويوتا كورولا"]);
    expect(suggestCars("سبور", "ar", 5)).toEqual(["كيا سبورتج"]);
    expect(suggestCars("كيا س", "ar", 2)).toEqual(["كيا سبورتج", "كيا سورينتو"]);
    expect(suggestCars("toyota", "en", 2)).toEqual(["Toyota Corolla", "Toyota Camry"]);
    expect(suggestCars("ونيت", "ar", 5)).toEqual([]);
  });

  it("offers the shop's own cars first, however they are spelled, and one it alone sells for", () => {
    const own = ["Hyundai Elantra", "تاتا زينون"];
    expect(suggestCars("", "ar", 3, own)).toEqual(["هيونداي إلنترا", "تاتا زينون", "كيا سبورتج"]);
    expect(suggestCars("هيو", "ar", 2, own)).toEqual(["هيونداي إلنترا", "هيونداي توسان"]);
    expect(suggestCars("زين", "ar", 5, own)).toEqual(["تاتا زينون"]);
  });

  it("names every common car once, and reads each name back as itself", () => {
    for (const lang of ["ar", "en"] as const) {
      const cars = commonCars(lang);
      expect(new Set(cars).size).toBe(cars.length);
      for (const car of cars) {
        expect(carLabel(car, lang), car).toBe(car);
        expect(askCarFits([{ car }], { name: car }).is, car).toBe("fits");
      }
    }
  });
});
