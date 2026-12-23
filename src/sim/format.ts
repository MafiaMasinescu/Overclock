let rate = "FLOPS";
/** What a machine of this era is measured in; the last one counts quantum operations. */
export function setRateUnit(unit: string) { rate = unit; }

export function fmtFlops(v: number, digits = 2, unit = rate): string {
  if (!Number.isFinite(v)) return "—";
  const units = ["", "k", "M", "G", "T"];
  let i = 0;
  let x = Math.abs(v);
  while (x >= 1000 && i < units.length - 1) { x /= 1000; i++; }
  const d = x >= 100 ? 0 : x >= 10 ? 1 : digits;
  return (v < 0 ? "-" : "") + x.toFixed(i === 0 ? 0 : d) + " " + units[i] + unit;
}

/** An amount of work: 90k, 7M, 120M, 30G, 16T. */
export const fmtOps = (v: number): string => (v >= 1e12 ? +(v / 1e12).toFixed(1) + "T" : v >= 1e9 ? +(v / 1e9).toFixed(1) + "G" : v >= 1e6 ? (v / 1e6).toFixed(v < 1e7 && v % 1e6 ? 1 : 0) + "M" : (v / 1000).toFixed(0) + "k") + " ops";

export function fmtNum(v: number, digits = 0, lang = "en"): string {
  return v.toLocaleString(lang === "ro" ? "ro-RO" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtCash(v: number, lang = "en", digits = 0): string {
  const s = fmtNum(Math.abs(v), digits, lang);
  return (v < 0 ? "−$" : "$") + s;
}

export function fmtCompactCash(v: number): string {
  const a = Math.abs(v);
  const s = a >= 1e6 ? (a / 1e6).toFixed(2) + "M" : a >= 1e4 ? (a / 1e3).toFixed(1) + "k" : Math.round(a).toString();
  return (v < 0 ? "−$" : "$") + s;
}

export function fmtW(v: number): string {
  if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(2) + " MW";
  if (Math.abs(v) >= 1000) return (v / 1000).toFixed(Math.abs(v) >= 10000 ? 1 : 2) + " kW";
  return Math.round(v) + " W";
}

export function fmtBytes(v: number): string {
  for (const [unit, size] of [["TiB", 1024 ** 4], ["GiB", 1024 ** 3], ["MiB", 1024 ** 2]] as const) if (v >= size) return +(v / size).toFixed(1) + " " + unit;
  if (v >= 1024) return (v / 1024).toFixed(1) + " KiB";
  return Math.round(v) + " B";
}

export function fmtTemp(v: number): string { return v.toFixed(1) + "°C"; }

export function fmtPct(v: number, d = 0): string { return (v * 100).toFixed(d) + "%"; }

export function fmtDuration(sec: number): string {
  if (!Number.isFinite(sec)) return "—";
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  if (m >= 60) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** A calendar date from a year and how much of it has passed. */
export function fmtDate(year: number, ofYear: number, lang = "en"): string {
  const month = Math.min(11, Math.floor(ofYear * 12)), day = Math.min(28, 1 + Math.floor((ofYear * 12 - month) * 28));
  const months = lang === "ro"
    ? ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "noi", "dec"]
    : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${day} ${months[month]} ${year}`;
}
