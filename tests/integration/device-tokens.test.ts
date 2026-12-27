import { eq, sql } from "drizzle-orm";
import { afterAll, expect, it } from "vitest";
import { removeDeviceToken, saveDeviceToken } from "../../packages/core/src";
import { closeDb, db, devicePushTokens } from "../../packages/database/src";
import { makeCustomer } from "./helpers";

afterAll(() => closeDb());

it("keeps the notification token of a phone once, also before login", async () => {
  const token = `test-token-${Date.now()}-abcdefghijkl`;
  const rows = () => db.select({ userId: devicePushTokens.userId, platform: devicePushTokens.platform }).from(devicePushTokens).where(eq(devicePushTokens.token, token));
  await saveDeviceToken(null, token, "android");
  expect(await rows()).toEqual([{ userId: null, platform: "android" }]);
  const { userId } = await makeCustomer();
  await saveDeviceToken(userId, token, "android");
  expect(await rows()).toEqual([{ userId, platform: "android" }]);
  await removeDeviceToken(userId, token);
  expect((await rows()).filter((r) => r.userId === userId)).toEqual([]);
  await db.execute(sql`DELETE FROM device_push_tokens WHERE token = ${token}`);
});
