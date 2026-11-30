import { formatInTimeZone } from "date-fns-tz";

/** The viewer's IANA time zone (AD-24: store UTC, show local). */
export function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** UTC ISO string -> local date and time, e.g. "28 Nov 2026 14:05". */
export function formatLocal(iso: string, timeZone: string = localTimeZone()): string {
  return formatInTimeZone(iso, timeZone, "dd MMM yyyy HH:mm");
}

/** UTC ISO string -> local date and time with the zone abbreviation, e.g. "… 14:05 IST". */
export function formatLocalWithZone(iso: string, timeZone: string = localTimeZone()): string {
  return formatInTimeZone(iso, timeZone, "dd MMM yyyy HH:mm zzz");
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(value);
}
