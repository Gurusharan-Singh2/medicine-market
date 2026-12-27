export type CsvRow = Record<string, string>;

/** RFC-4180 CSV parser supporting quoted fields, escaped quotes (""), multi-line values, and UTF-8 BOM. */
export function parseCsv(text: string): CsvRow[] {
  const input = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  if (rows.length < 2) return [];

  const headers = rows[0]!.map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((cols) => {
    const obj: CsvRow = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = (cols[idx] ?? "").trim();
    });
    return obj;
  });
}

/** Text of a CSV file. Cells that a spreadsheet would read as a formula stay text. */
export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map((c) => `"${(/^[=+\-@\t]/.test(c) ? `'${c}` : c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

/** Offers text as a file to download. */
export function downloadText(name: string, text: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
