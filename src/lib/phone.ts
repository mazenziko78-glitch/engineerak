/**
 * Egyptian mobile numbers (010, 011, 012, 015). Accepts Arabic-Indic digits, spaces, dashes, and the +20 / 0020 prefix.
 * Returns the number in the form 01XXXXXXXXX, or null when it isn't a valid number.
 */
export function normalizePhone(raw: string): string | null {
  const arabic = "٠١٢٣٤٥٦٧٨٩";
  const s = raw.replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d))).replace(/[\s\-().]/g, "");
  const m = s.match(/^(?:\+?20|0020)?(0?1[0125]\d{8})$/);
  if (!m) return null;
  return m[1].startsWith("0") ? m[1] : `0${m[1]}`;
}
