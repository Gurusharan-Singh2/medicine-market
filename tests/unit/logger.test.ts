import { describe, expect, it } from "vitest";
import { clearRecentLogs, describeError, getRecentLogs, recordLog } from "../../packages/core/src/logger";

describe("logs hold no customer details", () => {
  it("drops the values that database errors repeat", () => {
    const cause = Object.assign(new Error("Duplicate entry 'ravi@example.com' for key 'users.email'"), { code: "ER_DUP_ENTRY" });
    const e = new Error("Failed query: insert into `users` (`phone`) values (?)\nparams: 9876501234,Ravi Kumar", { cause });
    const text = JSON.stringify(describeError(e));
    for (const secret of ["9876501234", "Ravi", "ravi@example.com"]) expect(text).not.toContain(secret);
    expect(text).toContain("Failed query: insert into");
    expect(text).toContain("ER_DUP_ENTRY");
  });
  it("cleans errors that are passed to recordLog", () => {
    clearRecentLogs();
    recordLog("error", "POST /x 500", { err: new Error("Failed query: select 1\nparams: 9876501234") });
    expect(JSON.stringify(getRecentLogs())).not.toContain("9876501234");
  });
});
