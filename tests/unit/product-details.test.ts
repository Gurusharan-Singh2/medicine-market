import { describe, expect, it } from "vitest";
import { guessForm, guessPack, suggest } from "../../apps/web/src/lib/product-details";

describe("details taken from item names", () => {
  it("finds the form", () => {
    for (const [name, form] of [
      ["Dabur Chyawanprakash Sugar-Free (Chyawanprash)", "Paste"], ["Crocin 240 DS Suspension Mixed Fruit", "Syrup"], ["Omron MC-246 Thermometer", "Device"], ["Comfrey Adult Diaper Medium", "Diaper"],
      ["Himalaya Shilajit Capsule", "Capsule"], ["Similia Insulin Trituration Tablet 3X", "Tablet"], ["Panch Tulsi Drops for Respiratory Relief", "Drops"], ["Lakme Sunscreen SPF 50", "Lotion"], ["Mystery Product", null],
    ] as const) expect(guessForm(name), name).toBe(form);
  });
  it("finds the pack size only when the name says it", () => {
    expect(guessPack("Shelcal 60 Tablets")).toBe("60 tablets");
    expect(guessPack("Oil 100ml Bottle")).toBe("100 ml");
    expect(guessPack("Honey 250 gm")).toBe("250 g");
    expect(guessPack("Pack of 4 Vitamin")).toBe("4 units");
    expect(guessPack("Dolo 650 mg Tablet")).toBeNull(); // a strength, not a pack
  });
  it("never guesses about prescriptions, and names what is missing", () => {
    const s = suggest({ name: "Panch Tulsi Drops | by Tata 1mg", form: "Tablet", packSize: "1 unit", composition: null, brand: "Tata 1mg", verified: false });
    expect(s.form).toBe("Drops");
    expect(s.check).toContain("pharmacist");
    expect(s.check).toContain("another company");
    expect(s.check).toContain("composition missing");
  });
});
