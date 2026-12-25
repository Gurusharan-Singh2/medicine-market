import { randomInt } from "node:crypto";
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function humanCode(prefix: string, len = 8) {
  let s = prefix;
  for (let i = 0; i < len; i++) s += ALPH[randomInt(0, ALPH.length)];
  return s;
}
