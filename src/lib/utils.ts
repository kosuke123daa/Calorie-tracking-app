import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatKcal(value: number): string {
  return `${new Intl.NumberFormat("ja-JP").format(value)} kcal`;
}

/** Local-time date as YYYY-MM-DD (not UTC, so "today" matches the user's day). */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, days: number): string {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

export function formatDateLabel(key: string): string {
  const date = parseDateKey(key);
  const weekday = ["日", "月", "火", "水", "木", "金", "土"][date.getDay()];
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 (${weekday})`;
}

/** Daily energy baseline used to estimate fat gain/loss (kcal). */
export const BASELINE_KCAL = 2500;
/** Rough energy content of 1 kg of body fat (kcal). */
export const KCAL_PER_KG_FAT = 7200;

/** Estimated body fat change (g) for a day's intake against the baseline. */
export function fatChangeGrams(intakeKcal: number): number {
  return ((intakeKcal - BASELINE_KCAL) / KCAL_PER_KG_FAT) * 1000;
}

const signed = (v: number, digits: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(digits)}`;

export function formatFatGrams(g: number): string {
  return `${signed(Math.round(g), 0)} g`;
}

export function formatFatKg(g: number): string {
  return `${signed(g / 1000, 2)} kg`;
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDateKey(to).getTime() - parseDateKey(from).getTime()) / 86_400_000);
}
