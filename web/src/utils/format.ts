export function fmtInt(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return Math.round(val).toLocaleString("en-NG");
}

export function fmtDec(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return val.toLocaleString("en-NG", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtPct(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return `${val.toFixed(digits)}%`;
}

export function fmtNairaCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  const abs = Math.abs(val);
  if (abs >= 1e12) return `₦${(val / 1e12).toFixed(2)}tn`;
  if (abs >= 1e9) return `₦${(val / 1e9).toFixed(2)}bn`;
  if (abs >= 1e6) return `₦${(val / 1e6).toFixed(2)}m`;
  return `₦${Math.round(val).toLocaleString("en-NG")}`;
}

export function fmtNairaPerPerson(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return `₦${Math.round(val).toLocaleString("en-NG")}`;
}

export function fmtPopCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return String(val);
}
