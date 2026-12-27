/** The forms the shop knows; the first word that fits the name decides. "Tablet" is also what an upload without a form gets. */
export const FORMS: [form: string, words: RegExp][] = [
  ["Condom", /\bcondoms?\b/i],
  ["Test Kit", /\b(test|testing) (kit|strips?|cards?)|glucose strips?|pregnancy test|ovulation/i],
  ["Diaper", /\bdiapers?\b|diaper pants|adult pants/i],
  ["Device", /thermometer|glucometer|oximeter|nebuli[sz]er|monitor\b|weighing|\bdevice\b|vapori[sz]er|\bmachine\b|\blancets?\b|stethoscope|walking stick|\bbelt\b|\bbrace\b|knee cap/i],
  ["Bandage", /bandages?|plaster|gauze|\bcotton\b|dressing/i],
  ["Drops", /\bdrops?\b/i],
  ["Syrup", /\bsyrup\b|suspension|\btonic\b|\bliquid\b|\belixir\b|\bjuice\b|\bkadha\b|\basava|arishta/i],
  ["Powder", /\bpowder\b|\bchurna?\b|\bprotein\b|sachets?|granules/i],
  ["Paste", /chyawan?prash|tooth ?paste|\bpaste\b|\blehyam?\b|\bavaleha?\b/i],
  ["Capsule", /capsules?|soft ?gels?|\bcaps?\b/i],
  ["Tablet", /tablets?|\btabs?\b|\bvati\b|\bguggulu\b|gummies|lozenges?/i],
  ["Gel", /\bgel\b|lubricant/i],
  ["Cream", /\bcream\b|moisturi[sz]er|ointment|\bbalm\b/i],
  ["Lotion", /lotion|sunscreen|serum|shampoo|conditioner|face ?wash|body ?wash|cleanser|hand ?wash|saniti[sz]er|mouth ?wash|\boil\b/i],
  ["Soap", /\bsoap\b/i],
  ["Spray", /spray|inhaler|\bmist\b/i],
  ["Wipes", /\bwipes?\b/i],
  ["Pads", /\bpads?\b|\bnapkins?\b/i],
];

export const guessForm = (name: string): string | null => FORMS.find(([, words]) => words.test(name))?.[0] ?? null;

/** "60 tablets", "100 ml": only what the name itself says, never an assumption. */
export function guessPack(name: string): string | null {
  const count = /\b(\d{1,4})\s*(tablets?|capsules?|sachets?|strips?|wipes|pads|pieces|pcs|units|condoms|diapers|lancets|gummies)\b/i.exec(name) ?? /\b(?:pack|box|strip|bottle) of (\d{1,4})()\b/i.exec(name);
  if (count) return `${count[1]} ${count[2] ? count[2].toLowerCase().replace(/^pcs$/, "pieces") : "units"}`;
  const amount = /\b(\d{1,4}(?:\.\d+)?)\s*(ml|gm|gms|g|kg|l|litres?)\b/i.exec(name);
  return amount ? `${amount[1]} ${amount[2]!.toLowerCase().replace(/^gms?$/, "g").replace(/^(l|litres?)$/, "litre")}` : null;
}

interface Item { name: string; form: string; packSize: string; composition: string | null; brand: string | null; verified: boolean }

/** Suggestions and open questions for one line of the correction file. */
export function suggest(p: Item) {
  const form = p.form === "Tablet" ? guessForm(p.name) : null;
  const pack = !p.packSize || p.packSize === "1 unit" ? guessPack(p.name) : null;
  const check: string[] = [];
  if (form && form !== p.form) check.push("form suggested from the name");
  else if (!form && p.form === "Tablet") check.push("is it a tablet?");
  if (pack) check.push("pack size suggested from the name");
  else if (!p.packSize || p.packSize === "1 unit") check.push("pack size?");
  if (!p.composition) check.push("composition missing");
  if (!p.brand) check.push("brand missing");
  if (!p.verified) check.push("prescription needed? (pharmacist)");
  if (/1\s?mg\b/i.test(p.name) && /tata|by 1\s?mg/i.test(p.name)) check.push("name of another company");
  return { form: form ?? p.form, packSize: pack ?? p.packSize, check: check.join("; ") };
}
