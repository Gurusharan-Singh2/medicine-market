import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { isDatabaseUnreachable } from "../../packages/database/src";

const coded = (code: string) => Object.assign(new Error("x"), { code });

describe("database that can't be reached", () => {
  it("is told apart from a wrong query, also inside the error of the query builder", () => {
    expect(isDatabaseUnreachable(new DrizzleQueryError("select 1", [], coded("ER_USER_LIMIT_REACHED")))).toBe(true);
    expect(isDatabaseUnreachable(coded("ECONNREFUSED"))).toBe(true);
    expect(isDatabaseUnreachable(new DrizzleQueryError("select 1", [], coded("ER_BAD_FIELD_ERROR")))).toBe(false);
    expect(isDatabaseUnreachable("x")).toBe(false);
  });
});
