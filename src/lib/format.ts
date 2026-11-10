import {
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  isValid,
  parseISO,
} from "date-fns";
import { cs } from "date-fns/locale";

const czk = new Intl.NumberFormat("cs-CZ", {
  style: "currency",
  currency: "CZK",
  maximumFractionDigits: 0,
});

const czkCompact = new Intl.NumberFormat("cs-CZ", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatCurrency(value: number | undefined | null): string {
  return czk.format(Number(value) || 0);
}

/** 1 250 000 -> "1,3 mil. Kč" */
export function formatCurrencyCompact(value: number | undefined | null): string {
  const n = Number(value) || 0;
  if (Math.abs(n) < 10000) return formatCurrency(n);
  return `${czkCompact.format(n)} Kč`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("cs-CZ").format(value);
}

export function formatPercent(value: number): string {
  return `${Math.round(value * 100)} %`;
}

/** Bezpečně převede ISO / YYYY-MM-DD řetězec na Date. Nevalidní -> null. */
export function toDate(value?: string | null): Date | null {
  if (!value) return null;
  const d = parseISO(value);
  return isValid(d) ? d : null;
}

export function formatDate(value?: string | null, pattern = "d. M. yyyy"): string {
  const d = toDate(value);
  return d ? format(d, pattern, { locale: cs }) : value ?? "";
}

export function formatRelative(value?: string | null): string {
  const d = toDate(value);
  if (!d) return value ?? "";
  const days = differenceInCalendarDays(new Date(), d);
  if (days === 0) return "dnes";
  if (days === 1) return "včera";
  if (days === -1) return "zítra";
  if (days > 1 && days < 7) return `před ${days} dny`;
  return formatDistanceToNowStrict(d, { locale: cs, addSuffix: true });
}

export function daysSince(value?: string | null): number | null {
  const d = toDate(value);
  return d ? differenceInCalendarDays(new Date(), d) : null;
}

export function todayISODate(): string {
  return format(new Date(), "yyyy-MM-dd");
}

/** "https://www.firma.cz/kontakt" -> "firma.cz" */
export function displayDomain(url?: string): string {
  if (!url) return "";
  return url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");
}

export function toHref(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** "úterý 10. listopadu" -> "Úterý 10. listopadu" (CSS capitalize by zvětšil každé slovo). */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** České tvary: plural(1, "úkol", "úkoly", "úkolů") -> "úkol". */
export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n);
  if (abs === 1) return one;
  if (abs >= 2 && abs <= 4) return few;
  return many;
}
