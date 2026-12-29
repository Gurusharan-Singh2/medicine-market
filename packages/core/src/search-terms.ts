/** What customers type → what the shop calls it. Hindi, Hindi in English letters, and common spellings. Longer phrases win. */
const PHRASES: Record<string, string> = {
  // fever, cold, cough
  "बुखार": "fever", "ज्वर": "fever", bukhar: "fever", bukhaar: "fever", "खांसी": "cough", "खाँसी": "cough", khansi: "cough", khaansi: "cough", khasi: "cough", "जुकाम": "cold", "सर्दी": "cold", "सर्दी जुकाम": "cold", jukam: "cold", jukaam: "cold", zukam: "cold", sardi: "cold", "sardi jukam": "cold", "sardi khansi": "cold cough", "सर्दी खांसी": "cold cough", "गला": "throat", "gale me kharash": "sore throat", "band naak": "nasal",
  // pain
  "सिर दर्द": "headache", "सिरदर्द": "headache", "सर दर्द": "headache", "sir dard": "headache", "sar dard": "headache", "head pain": "headache", "head ache": "headache", "दर्द": "pain", dard: "pain", "जोड़ों का दर्द": "joint pain", "jodo ka dard": "joint pain", "jodon ka dard": "joint pain", "ghutne ka dard": "knee pain", "घुटने का दर्द": "knee pain", "kamar dard": "back pain", "कमर दर्द": "back pain", "pain killer": "pain relief", painkiller: "pain relief", "body pain": "pain relief",
  // stomach
  "गैस": "gas", "पेट": "stomach", "pet dard": "stomach", "पेट दर्द": "stomach", "कब्ज": "constipation", "क़ब्ज़": "constipation", kabz: "constipation", kabj: "constipation", "दस्त": "diarrhoea", dast: "diarrhoea", "loose motion": "diarrhoea", "loose motions": "diarrhoea", diarrhea: "diarrhoea", diarrhoae: "diarrhoea", "एसिडिटी": "acidity", "बवासीर": "piles", bawasir: "piles", bavasir: "piles",
  // long-term care
  "शुगर": "diabetes", madhumeh: "diabetes", "मधुमेह": "diabetes", diabetis: "diabetes", "sugar test": "glucometer", "sugar machine": "glucometer", "sugar check": "glucometer", "बीपी": "bp", "bp machine": "bp monitor",
  // skin, hair, women, baby
  "खुजली": "itching", khujli: "itching", "त्वचा": "skin", "बाल": "hair", "बाल झड़ना": "hair fall", "bal jhadna": "hair fall", "baal jhadna": "hair fall", "hair loss": "hair fall", rusi: "dandruff", "रूसी": "dandruff", "बच्चा": "baby", bachcha: "baby", nappy: "diaper", nappies: "diaper", "माहवारी": "period", "sanitary pad": "sanitary", "आंख": "eye", "आँख": "eye", aankh: "eye", "दांत": "teeth", "नींद": "sleep", neend: "sleep", kamzori: "weakness", "कमजोरी": "weakness", "विटामिन": "vitamin", "कंडोम": "condom", "थर्मामीटर": "thermometer", "पट्टी": "bandage", patti: "bandage", "band aid": "bandage", bandaid: "bandage",
  // medicine names
  "पैरासिटामोल": "paracetamol", "पेरासिटामोल": "paracetamol", parasitamol: "paracetamol", paracitamol: "paracetamol", paracetmol: "paracetamol", pcm: "paracetamol", acetaminophen: "paracetamol", "क्रोसिन": "crocin", "डोलो": "dolo",
};

/** Other names that also answer a word. The shop has no ingredients on file, so brands of one plain ingredient are listed here. */
const PARACETAMOL = ["crocin", "calpol", "dolo", "pacimol", "paracip", "pyrigesic"];
const RELATED: Record<string, string[]> = {
  paracetamol: PARACETAMOL,
  fever: ["paracetamol", ...PARACETAMOL, "thermometer"],
  headache: ["disprin", "saridon"],
  diarrhoea: ["ors", "electral"],
  bandage: ["band aid", "hansaplast"],
  bp: ["blood pressure"],
  itching: ["itch", "calamine"],
  constipation: ["laxative"],
};

/** Words that say nothing about the product. Dropped unless nothing else is left. */
const STOP = new Set(["for", "the", "of", "and", "with", "in", "to", "me", "my", "ki", "ka", "ke", "liye", "wala", "wali", "medicine", "medicines", "dawa", "dawai", "davai", "goli", "की", "का", "के", "लिए", "दवा", "दवाई", "गोली"]);

const byLength = Object.entries(PHRASES)
  .map(([from, to]) => [from.normalize("NFC"), to] as const)
  .sort((a, b) => b[0].length - a[0].length);

/**
 * The words of a search (max 5), each with the other names that also answer it: every word must match, by any of its names.
 * Empty when nothing can be searched for.
 */
export function searchGroups(q: string): string[][] {
  let s = ` ${q.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}.+-]+/gu, " ").trim()} `;
  // The translation goes in with a mark, so that it is not translated again.
  const done: string[] = [];
  for (const [from, to] of byLength)
    while (s.includes(` ${from} `)) {
      done.push(to);
      s = s.replace(` ${from} `, ` \u0000${done.length - 1} `);
    }
  s = s.replace(/\u0000(\d+)/g, (_, i) => done[Number(i)]!);
  const words = s.split(" ").filter((w) => w.replace(/[.+-]/g, "").length >= 2);
  const telling = words.filter((w) => !STOP.has(w));
  return [...new Set((telling.length ? telling : words).map((w) => (/^[a-z]+s$/.test(w) && w.length > 4 && !w.endsWith("ss") ? w.slice(0, -1) : w)))]
    .slice(0, 5)
    .map((w) => [w, ...(RELATED[w] ?? [])]);
}

/** Normalised search words, without their other names. */
export const searchWords = (q: string): string[] => searchGroups(q).map((g) => g[0]!);
