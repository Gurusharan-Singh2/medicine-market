import { describe, expect, it } from "vitest";
import { searchGroups, searchWords } from "../../packages/core/src/search-terms";

describe("search words", () => {
  it("understands Hindi and Hindi in English letters", () => {
    expect(searchWords("बुखार")).toEqual(["fever"]);
    expect(searchWords("khansi ki dawa")).toEqual(["cough"]);
    expect(searchWords("sir dard")).toEqual(["headache"]);
    expect(searchWords("सर्दी खांसी")).toEqual(["cold", "cough"]);
    expect(searchWords("जोड़ों का दर्द")).toEqual(["joint", "pain"]);
  });
  it("finds the brands of a plain ingredient", () => {
    expect(searchGroups("Paracetamol 650")).toEqual([["paracetamol", "crocin", "calpol", "dolo", "pacimol", "paracip", "pyrigesic"], ["650"]]);
    expect(searchGroups("parasitamol")[0]![0]).toBe("paracetamol");
  });
  it("leaves other searches as typed", () => {
    expect(searchWords("Vitamin D3 tablets")).toEqual(["vitamin", "d3", "tablet"]);
    expect(searchWords("sugar free")).toEqual(["sugar", "free"]);
    expect(searchWords("gas-o-fast")).toEqual(["gas-o-fast"]);
    expect(searchWords("syrup for cough")).toEqual(["syrup", "cough"]);
    expect(searchWords("medicine")).toEqual(["medicine"]);
    expect(searchWords("glass")).toEqual(["glass"]);
    expect(searchWords("bpl")).toEqual(["bpl"]);
  });
  it("has no words for nothing", () => {
    for (const q of ["", " ", "%_", "?", "a", "--"]) expect(searchGroups(q)).toEqual([]);
    // A word in another script that the shop does not know is still a word: no results, not the whole shop.
    expect(searchWords("ওষুধ")).toEqual(["ওষুধ"]);
  });
});
