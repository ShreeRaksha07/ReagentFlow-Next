export function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function diffDays(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIso);
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatDisplayDate(
  isoDate: string | undefined,
  format: "YYYY-MM-DD" | "DD MMM YYYY" | "MM/DD/YYYY" = "DD MMM YYYY"
): string {
  if (!isoDate) return "—";
  const clean = isoDate.slice(0, 10);
  const [y, m, d] = clean.split("-");
  if (!y || !m || !d) return isoDate;

  if (format === "YYYY-MM-DD") return clean;
  if (format === "MM/DD/YYYY") return `${m}/${d}/${y}`;

  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const monthLabel = months[Number(m) - 1] ?? m;
  return `${d} ${monthLabel} ${y}`;
}

export function formatDateTime(isoTimestamp: string | undefined): string {
  if (!isoTimestamp) return "—";
  if (isoTimestamp.length <= 10) return formatDisplayDate(isoTimestamp);
  const datePart = formatDisplayDate(isoTimestamp.slice(0, 10));
  const timePart = isoTimestamp.slice(11, 16);
  return `${datePart}, ${timePart}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getYearStartIso(): string {
  return `${new Date().getFullYear()}-01-01`;
}

export function getMonthsAgoIso(months: number): string {
  const now = new Date();
  now.setMonth(now.getMonth() - months);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-");
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const label = months[Number(m) - 1] ?? m;
  return `${label} ${y?.slice(2) ?? ""}`;
}
