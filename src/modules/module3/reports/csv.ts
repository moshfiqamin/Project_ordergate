// CSV with quoting, and protection against spreadsheet formula injection.
export function toCsv(rows: (string | number)[][]) {
  return rows.map((r) => r.map((c) => {
    let s = String(c);
    if (typeof c === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\r\n");
}
