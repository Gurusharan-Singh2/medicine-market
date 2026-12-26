import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { cities, closeDb, db, servicePincodes, vendors } from "../../packages/database/src";

afterAll(() => closeDb());

const find = async (pincode: string) => (await core.pincodeCoverage()).find((p) => p.pincode === pincode)!;

describe("PIN code coverage for the delivery areas page", () => {
  it("counts the pharmacies that reach a place, and says what is missing", async () => {
    const [city] = await db.select().from(cities).where(eq(cities.active, true)).limit(1);
    const base = { cityId: city!.id, areaName: "Coverage test", active: true };
    const [near] = (await db.select().from(vendors)).filter((v) => v.kycStatus === "approved" && v.acceptingOrders);
    await db.insert(servicePincodes).values([
      { ...base, pincode: "990001", lat: near!.lat, lng: near!.lng },
      { ...base, pincode: "990002", lat: String(Number(city!.lat) + 0.2), lng: city!.lng }, // about 22 km out: in the city, no pharmacy
      { ...base, pincode: "990003", lat: "8.5000000", lng: "77.0000000" }, // far from every city
      { ...base, pincode: "990004", lat: "8.5000000", lng: "77.0000000", active: false },
    ]);
    const [far] = await db.insert(cities).values({ name: "Faraway", slug: "faraway-test", state: "Test", lat: "9.9000000", lng: "78.1000000" });
    await db.insert(servicePincodes).values({ ...base, cityId: far.insertId, pincode: "990005", lat: near!.lat, lng: near!.lng });
    expect(await find("990005")).toMatchObject({ problem: "place", mapCity: city!.name }); // the pin was put in the wrong city
    const ok = await find("990001");
    expect(ok.pharmacies).toBeGreaterThan(0);
    expect(ok).toMatchObject({ problem: null, city: city!.name });
    expect(await find("990002")).toMatchObject({ pharmacies: 0, problem: "pharmacy" });
    expect(await find("990003")).toMatchObject({ pharmacies: 0, problem: "city" });
    expect((await find("990004")).problem).toBeNull(); // switched off on purpose is not a problem
  });
});
